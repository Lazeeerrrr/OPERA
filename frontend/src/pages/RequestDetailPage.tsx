import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, FormControl, Grid, InputLabel, List, ListItem, ListItemText,
  MenuItem, OutlinedInput, Select, Stack, TextField, Typography,
} from '@mui/material';
import dayjs from 'dayjs';

import { requestsApi } from '@/api/requests';
import { brigadesApi, usersApi } from '@/api/misc';
import { useAuthStore } from '@/stores/authStore';
import { useRequestSubscription } from '@/hooks/useNotifications';
import { stateLabel, stateColor, priorityLabel, eventLabel } from '@/utils/stateLabels';

const REASSIGN_ROLES = ['SYSTEM_ADMIN', 'TENANT_ADMIN', 'DISPATCHER', 'BRIGADIER'];

export default function RequestDetailPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { user: me } = useAuthStore();
  const canReassign = (me?.roles ?? []).some((r) => REASSIGN_ROLES.includes(r));

  // Live-обновления: подписываемся на комнату конкретной заявки.
  // Любой комментарий, переход, переназначение приходят без F5.
  useRequestSubscription(id);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignBrigadeId, setAssignBrigadeId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [assignReason, setAssignReason] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');
  const [deadlineAt, setDeadlineAt] = useState('');
  const [scheduleReason, setScheduleReason] = useState('');

  const { data: allBrigades } = useQuery({ queryKey: ['brigades'], queryFn: () => brigadesApi.list() });
  const { data: allUsers } = useQuery({ queryKey: ['users'], queryFn: () => usersApi.list() });

  const { data: req, isLoading } = useQuery({
    queryKey: ['request', id],
    queryFn: () => requestsApi.get(id),
    enabled: !!id,
  });

  const { data: transitions } = useQuery({
    queryKey: ['request', id, 'transitions'],
    queryFn: () => requestsApi.availableTransitions(id),
    enabled: !!id,
  });

  const transitionMut = useMutation({
    mutationFn: (event: string) => requestsApi.transition(id, event),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['request', id] });
      qc.invalidateQueries({ queryKey: ['request', id, 'transitions'] });
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка перехода'),
  });

  const assignMut = useMutation({
    mutationFn: () => requestsApi.assign(id, assignBrigadeId, assigneeIds, assignReason || undefined),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['request', id] });
      setAssignOpen(false);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка назначения'),
  });

  const commentMut = useMutation({
    mutationFn: (body: string) => requestsApi.comment(id, body),
    onSuccess: () => {
      setComment('');
      qc.invalidateQueries({ queryKey: ['request', id] });
    },
  });

  const scheduleMut = useMutation({
    mutationFn: () =>
      requestsApi.schedule(id, {
        scheduledAt: scheduleAt ? dayjs(scheduleAt).toISOString() : null,
        ...(canReassign ? { deadlineAt: deadlineAt ? dayjs(deadlineAt).toISOString() : null } : {}),
        reason: scheduleReason || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['request', id] });
      qc.invalidateQueries({ queryKey: ['calendar'] });
      setScheduleOpen(false);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка изменения дат'),
  });

  const toLocalInput = (iso?: string | null) => (iso ? dayjs(iso).format('YYYY-MM-DDTHH:mm') : '');

  if (isLoading || !req) return <Typography>Загрузка...</Typography>;

  const clientName = req.clientName ?? (req.customData as any)?.clientName;
  const clientPhone = req.clientPhone ?? (req.customData as any)?.clientPhone;
  const clientObject = req.clientObject ?? (req.customData as any)?.clientObject;

  return (
    <Stack spacing={3}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Box>
          <Typography variant="overline" color="text.secondary">{req.number}</Typography>
          <Typography variant="h4">{req.title}</Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <Chip label={priorityLabel(req.priority)} color="warning" />
        <Chip label={stateLabel(req.currentStateCode)}
          sx={{ bgcolor: stateColor(req.currentStateCode), color: '#fff' }} />
      </Stack>

      <Grid container spacing={2}>
        {/* --- Основное --- */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6">Описание</Typography>
              <Typography sx={{ whiteSpace: 'pre-line' }}>{req.description ?? '—'}</Typography>

              {/* --- Клиент --- */}
              {(clientName || clientPhone || clientObject) && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="h6">Клиент</Typography>
                  {clientName && <Field label="ФИО" value={clientName as string} />}
                  {clientPhone && <Field label="Телефон" value={clientPhone as string} />}
                  {clientObject && <Field label="Объект" value={clientObject as string} />}
                </>
              )}

              <Divider sx={{ my: 2 }} />
              <Typography variant="h6">История переходов</Typography>
              <List dense>
                {req.history.map((h) => (
                  <ListItem key={h.id} disableGutters>
                    <ListItemText
                      primary={
                        <>
                          <b>{stateLabel(h.fromState ?? '')}</b> &rarr; <b>{stateLabel(h.toState)}</b>
                          {h.eventCode ? <> &middot; {eventLabel(h.eventCode)}</> : null}
                        </>
                      }
                      secondary={`${dayjs(h.occurredAt).format('DD.MM.YYYY HH:mm:ss')} · ${h.actor?.fullName ?? 'система'}${h.reason ? ' · ' + h.reason : ''}`}
                    />
                  </ListItem>
                ))}
              </List>

              <Divider sx={{ my: 2 }} />
              <Typography variant="h6">Комментарии</Typography>
              <List>
                {req.comments.map((c) => (
                  <ListItem key={c.id} alignItems="flex-start" disableGutters>
                    <ListItemText
                      primary={c.body}
                      secondary={`${c.author.fullName} · ${dayjs(c.createdAt).format('DD.MM.YYYY HH:mm')}${c.isInternal ? ' · внутренний' : ''}`}
                    />
                  </ListItem>
                ))}
              </List>
              <Stack direction="row" spacing={1}>
                <TextField fullWidth multiline rows={2} value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Новый комментарий..." size="small" />
                <Button variant="contained"
                  disabled={!comment.trim() || commentMut.isPending}
                  onClick={() => commentMut.mutate(comment)}>
                  Отправить
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* --- Боковая панель --- */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6">Реквизиты</Typography>
              <Field label="Тип" value={req.type?.name} />
              <Field label="Адрес" value={req.addressText} />
              <Field label="Геозона" value={(req as any).geoZone?.name} />
              <Field label="Подразделение / бригада" value={(req as any).brigade?.name} />
              <Field label="Выезд (запланирован)"
                value={req.scheduledAt ? dayjs(req.scheduledAt).format('DD.MM.YYYY HH:mm') : '—'} />
              <Field label="Крайний срок"
                value={req.deadlineAt ? dayjs(req.deadlineAt).format('DD.MM.YYYY HH:mm') : '—'} />
              <Field label="Создана" value={dayjs(req.createdAt).format('DD.MM.YYYY HH:mm')} />
              <Field label="SLA — решение до"
                value={req.slaResolveDue ? dayjs(req.slaResolveDue).format('DD.MM.YYYY HH:mm') : '—'} />
            </CardContent>
          </Card>

          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" mb={1}>Исполнители</Typography>
              {(req.assignees ?? []).length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  Не назначены
                </Typography>
              ) : (
                <Stack direction="row" spacing={0.5} flexWrap="wrap" sx={{ mb: 1 }}>
                  {(req.assignees ?? []).map((a) => (
                    <Chip key={a.user.id} label={a.user.fullName} size="small" />
                  ))}
                </Stack>
              )}
              {canReassign && (
                <Button variant="outlined" fullWidth size="small" sx={{ mt: 1 }}
                  onClick={() => {
                    setAssignBrigadeId(req.brigadeId ?? '');
                    setAssigneeIds((req.assignees ?? []).map((a) => a.user.id));
                    setAssignReason('');
                    setAssignOpen(true);
                  }}>
                  Изменить подразделение / исполнителей
                </Button>
              )}
              {!canReassign && (
                <Typography variant="caption" color="text.secondary">
                  Менять может только руководитель, менеджер или администратор
                </Typography>
              )}
            </CardContent>
          </Card>

          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" mb={1}>Планирование выезда</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {req.scheduledAt
                  ? `Запланировано: ${dayjs(req.scheduledAt).format('DD.MM.YYYY HH:mm')}`
                  : 'Дата выезда не назначена'}
              </Typography>
              {req.deadlineAt && (
                <Typography variant="body2" color="warning.main" sx={{ mb: 1 }}>
                  Крайний срок: {dayjs(req.deadlineAt).format('DD.MM.YYYY HH:mm')}
                </Typography>
              )}
              {!['CLOSED', 'CANCELLED'].includes(req.currentStateCode) && (
                <Button variant="outlined" fullWidth size="small"
                  onClick={() => {
                    setScheduleAt(toLocalInput(req.scheduledAt));
                    setDeadlineAt(toLocalInput(req.deadlineAt));
                    setScheduleReason('');
                    setScheduleOpen(true);
                  }}>
                  {req.scheduledAt ? 'Перенести / изменить даты' : 'Назначить дату выезда'}
                </Button>
              )}
            </CardContent>
          </Card>

          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Typography variant="h6" mb={1}>Действия</Typography>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Stack spacing={1}>
                {(transitions ?? [])
                  .filter((t) => {
                    // REASSIGN управляется отдельным диалогом «Изменить подразделение / исполнителей»
                    if (t.eventCode === 'REASSIGN' || t.eventCode === 'ASSIGN') return false;
                    const managerOnly = ['CANCEL', 'APPROVE_CLOSE', 'REJECT_RESULT', 'REOPEN'];
                    if (managerOnly.includes(t.eventCode) && !canReassign) return false;
                    return true;
                  })
                  .map((t) => {
                    const isCancel = t.eventCode === 'CANCEL';
                    const isApprove = t.eventCode === 'APPROVE_CLOSE';
                    const isReject  = t.eventCode === 'REJECT_RESULT' || t.eventCode === 'REOPEN';
                    return (
                      <Button key={t.eventCode} variant={isApprove ? 'contained' : 'outlined'}
                        color={isCancel ? 'error' : isApprove ? 'success' : isReject ? 'warning' : 'primary'}
                        disabled={transitionMut.isPending}
                        onClick={() => transitionMut.mutate(t.eventCode)}>
                        {eventLabel(t.eventCode)} → {stateLabel(t.toState.code)}
                      </Button>
                    );
                  })}
                {(transitions ?? []).length === 0 && (
                  <Typography variant="body2" color="text.secondary">
                    Нет доступных переходов из текущего состояния.
                  </Typography>
                )}
              </Stack>
            </CardContent>
          </Card>

          {/* Подзадачи */}
          {req.children && req.children.length > 0 && (
            <Card sx={{ mt: 2 }}>
              <CardContent>
                <Typography variant="h6">Подзадачи</Typography>
                {req.children.map((c) => (
                  <Typography key={c.id} variant="body2">
                    {c.number}: {c.title} ({stateLabel(c.currentStateCode)})
                  </Typography>
                ))}
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>

      {/* Assign dialog */}
      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Назначить подразделение / исполнителей</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
          <TextField select label="Подразделение" value={assignBrigadeId}
            onChange={(e) => { setAssignBrigadeId(e.target.value); setAssigneeIds([]); }}>
            <MenuItem value="">Не назначено</MenuItem>
            {(allBrigades ?? []).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
          </TextField>
          <FormControl>
            <InputLabel>Исполнители (можно несколько)</InputLabel>
            <Select multiple value={assigneeIds}
              input={<OutlinedInput label="Исполнители (можно несколько)" />}
              renderValue={(sel) => (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                  {(sel as string[]).map((uid) => {
                    const u = (allUsers?.items ?? []).find((x) => x.id === uid);
                    return <Chip key={uid} label={u?.fullName ?? uid} size="small" />;
                  })}
                </Box>
              )}
              onChange={(e) => setAssigneeIds(e.target.value as string[])}>
              {(() => {
                const brig = (allBrigades ?? []).find((b) => b.id === assignBrigadeId);
                const list = brig ? brig.members.map((m) => m.user) : (allUsers?.items ?? []);
                return list.map((u) => <MenuItem key={u.id} value={u.id}>{u.fullName}</MenuItem>);
              })()}
            </Select>
          </FormControl>
          <TextField label="Причина / комментарий (опционально)" multiline rows={2}
            value={assignReason}
            onChange={(e) => setAssignReason(e.target.value)}
            placeholder="Коллеги, передаём вашему подразделению, у нас все инженеры заняты..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={assignMut.isPending || !assignBrigadeId}
            onClick={() => assignMut.mutate()}>Назначить</Button>
        </DialogActions>
      </Dialog>

      {/* Schedule dialog */}
      <Dialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{req.scheduledAt ? 'Перенос выезда' : 'Назначение даты выезда'}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
          <TextField
            label="Дата и время выезда"
            type="datetime-local"
            value={scheduleAt}
            onChange={(e) => setScheduleAt(e.target.value)}
            InputLabelProps={{ shrink: true }}
            helperText="Оставьте пустым, чтобы снять назначение"
          />
          {canReassign && (
            <TextField
              label="Крайний срок (опционально)"
              type="datetime-local"
              value={deadlineAt}
              onChange={(e) => setDeadlineAt(e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText="Необязательно. Оставьте пустым, чтобы снять"
            />
          )}
          <TextField label="Причина / комментарий" multiline rows={2}
            value={scheduleReason}
            onChange={(e) => setScheduleReason(e.target.value)}
            placeholder="Клиент просил перенести на утро..." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setScheduleOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={scheduleMut.isPending}
            onClick={() => scheduleMut.mutate()}>
            Сохранить
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="body2">{value ?? '—'}</Typography>
    </Box>
  );
}
