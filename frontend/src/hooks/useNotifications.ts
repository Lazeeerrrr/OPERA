import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationSettings, playNotificationSound } from '@/stores/notificationSettingsStore';

const WS_URL = import.meta.env.VITE_WS_URL || window.location.origin;

/**
 * Дебаунс-инвалидатор: накапливает уникальные ключи, прилетающие шквалом
 * из websocket-событий, и сбрасывает их одним пачкой раз в 250 мс. Без него
 * 10 событий за секунду превращаются в 50+ HTTP-запросов и упираются в 429.
 */
function makeDebouncedInvalidator(qc: QueryClient, delayMs = 250) {
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    for (const serialized of pending) {
      qc.invalidateQueries({ queryKey: JSON.parse(serialized) });
    }
    pending.clear();
  };
  return (key: unknown[]) => {
    pending.add(JSON.stringify(key));
    if (timer === null) timer = setTimeout(flush, delayMs);
  };
}

export function useNotificationsSocket() {
  const qc = useQueryClient();
  const { accessToken, user } = useAuthStore();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken || !user) return;

    const socket = io(`${WS_URL}/ws`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    const queueInvalidate = makeDebouncedInvalidator(qc, 250);

    const invalidateNotifications = () => {
      queueInvalidate(['notifications']);
      queueInvalidate(['notifications', 'unread-count']);
    };

    const onNewNotification = () => {
      invalidateNotifications();
      const { soundEnabled } = useNotificationSettings.getState();
      if (soundEnabled) playNotificationSound();
    };

    socket.on('notification:new', onNewNotification);

    const invalidateAllRequestRelated = (aggregateId?: string) => {
      queueInvalidate(['requests']);
      queueInvalidate(['calendar']);
      queueInvalidate(['analytics']);
      queueInvalidate(['dashboard']);
      queueInvalidate(['request']);
      if (aggregateId) {
        queueInvalidate(['request', aggregateId]);
        queueInvalidate(['request', aggregateId, 'transitions']);
      }
    };

    socket.on('request:created', (payload: any) => {
      invalidateAllRequestRelated(payload?.aggregateId);
      onNewNotification();
    });

    socket.on('request:assigned', (payload: any) => {
      invalidateAllRequestRelated(payload?.aggregateId);
      onNewNotification();
    });

    socket.on('request:state_changed', (payload: any) => {
      invalidateAllRequestRelated(payload?.aggregateId);
      onNewNotification();
    });

    socket.on('request:comment_added', (payload: any) => {
      invalidateAllRequestRelated(payload?.aggregateId);
      // Звук комментариев не нужен (если автор не я — пусть тихо)
      qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    });

    socket.on('request:schedule_changed', (payload: any) => {
      invalidateAllRequestRelated(payload?.aggregateId);
      onNewNotification();
    });

    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, user, qc]);

  return socketRef.current;
}

/**
 * Подписаться на лайв-обновления конкретной заявки.
 * Используется в RequestDetailPage чтобы любое изменение карточки
 * (комментарий, переход, переназначение) сразу приходило без F5.
 */
export function useRequestSubscription(requestId: string | undefined) {
  const socket = useNotificationsSocket();
  const qc = useQueryClient();
  useEffect(() => {
    if (!socket || !requestId) return;
    socket.emit('subscribe:request', requestId);

    const refresh = () => {
      qc.invalidateQueries({ queryKey: ['request', requestId] });
      qc.invalidateQueries({ queryKey: ['request', requestId, 'transitions'] });
    };
    socket.on('request:state_changed', refresh);
    socket.on('request:comment_added', refresh);
    socket.on('request:assigned', refresh);
    socket.on('request:schedule_changed', refresh);

    return () => {
      socket.off('request:state_changed', refresh);
      socket.off('request:comment_added', refresh);
      socket.off('request:assigned', refresh);
      socket.off('request:schedule_changed', refresh);
    };
  }, [socket, requestId, qc]);
}
