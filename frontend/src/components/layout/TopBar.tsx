import { useState } from 'react';
import {
  AppBar, Avatar, Badge, Box, Divider, IconButton, List, ListItemButton,
  ListItemText, Popover, Toolbar, Tooltip, Typography, Button,
} from '@mui/material';
import { Logout, NotificationsActive, DarkMode, LightMode, DoneAll, SwapHoriz } from '@mui/icons-material';
import { Chip } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';

import { useAuthStore } from '@/stores/authStore';
import { useThemeStore } from '@/stores/themeStore';
import { authApi } from '@/api/auth';
import { notificationsApi } from '@/api/misc';
import { useTenantConfig } from '@/hooks/useTenantConfig';

export function TopBar() {
  const { user, logout } = useAuthStore();
  const { mode, toggle } = useThemeStore();
  const { config } = useTenantConfig();
  const nav = useNavigate();
  const qc = useQueryClient();

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const { data: unread } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.unreadCount(),
    refetchInterval: 30_000,
    enabled: !!user,
  });

  const { data: list } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list(20),
    enabled: open,
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const markAllMut = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const onLogout = async () => {
    try { await authApi.logout(); } finally {
      logout();
      nav('/login', { replace: true });
    }
  };

  return (
    <AppBar position="sticky" elevation={0}>
      <Toolbar sx={{ gap: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {config.industryCode
            ? `Оперативное управление: ${config.terminology.request.plural.toLowerCase()}`
            : 'Оперативное управление выездными работами'}
        </Typography>
        <Box sx={{ flex: 1 }} />

        {config.industryCode && (
          <Tooltip title="Сменить отрасль (настройки)">
            <Chip
              icon={<SwapHoriz />}
              label={`Отрасль: ${config.terminology.request.singular}`}
              onClick={() => nav('/settings')}
              clickable
              size="small"
              sx={{
                bgcolor: config.accentColor + '22',
                color: config.accentColor,
                fontWeight: 600,
                borderColor: config.accentColor,
                border: '1px solid',
                '& .MuiChip-icon': { color: config.accentColor },
              }}
            />
          </Tooltip>
        )}

        <Tooltip title={mode === 'dark' ? 'Светлая тема' : 'Тёмная тема'}>
          <IconButton onClick={toggle} color="inherit">
            {mode === 'dark' ? <LightMode /> : <DarkMode />}
          </IconButton>
        </Tooltip>

        <Tooltip title="Уведомления">
          <IconButton color="inherit" onClick={(e) => setAnchorEl(e.currentTarget)}>
            <Badge badgeContent={unread?.count ?? 0} color="error" max={99}>
              <NotificationsActive />
            </Badge>
          </IconButton>
        </Tooltip>

        <Popover open={open} anchorEl={anchorEl} onClose={() => setAnchorEl(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { width: 400, maxHeight: 500 } } }}>
          <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="subtitle1" sx={{ flex: 1, fontWeight: 600 }}>
              Уведомления
            </Typography>
            <Tooltip title="Отметить все прочитанными">
              <span>
                <IconButton size="small" onClick={() => markAllMut.mutate()}
                  disabled={markAllMut.isPending || (unread?.count ?? 0) === 0}>
                  <DoneAll fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
          <Divider />
          {(list ?? []).length === 0 ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" color="text.secondary">Нет уведомлений</Typography>
            </Box>
          ) : (
            <List dense sx={{ maxHeight: 400, overflow: 'auto' }}>
              {(list ?? []).map((n) => (
                <ListItemButton key={n.id}
                  onClick={() => {
                    markReadMut.mutate(n.id);
                    if (n.requestId) {
                      nav(`/requests/${n.requestId}`);
                      setAnchorEl(null);
                    }
                  }}
                  sx={{
                    bgcolor: n.status !== 'READ' ? 'action.selected' : 'transparent',
                    alignItems: 'flex-start',
                  }}>
                  <ListItemText
                    primary={<Typography variant="body2" fontWeight={n.status !== 'READ' ? 700 : 400}>
                      {n.subject}
                    </Typography>}
                    secondary={<>
                      <Typography variant="caption" component="span" display="block">{n.body}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {dayjs(n.createdAt).format('DD.MM HH:mm')}
                      </Typography>
                    </>}
                  />
                </ListItemButton>
              ))}
            </List>
          )}
        </Popover>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
          onClick={() => nav('/profile')}>
          <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main' }}>
            {user?.fullName?.charAt(0) ?? 'U'}
          </Avatar>
          <Box>
            <Typography variant="body2" sx={{ lineHeight: 1.1, fontWeight: 600 }}>
              {user?.fullName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {user?.roles?.join(', ')}
            </Typography>
          </Box>
        </Box>

        <Tooltip title="Выход">
          <IconButton onClick={onLogout} color="inherit">
            <Logout />
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
}
