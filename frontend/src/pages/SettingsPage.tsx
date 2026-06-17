import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, FormControlLabel, Grid, IconButton, MenuItem, Stack, Switch,
  TextField, Tooltip, Typography,
} from '@mui/material';
import { Add, Delete, Tune } from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient, unwrap } from '@/api/client';
import { useNotificationSettings, playNotificationSound } from '@/stores/notificationSettingsStore';
import { industryApi } from '@/api/industry';
import { useTenantConfig } from '@/hooks/useTenantConfig';
import { useAuthStore } from '@/stores/authStore';

interface RequestType {
  id: string;
  code: string;
  name: string;
  color: string | null;
  slaResponseMin: number | null;
  slaResolveMin: number | null;
}

function nameToCode(name: string): string {
  return name
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[а-яё]/gi, (c) => {
      const map: Record<string, string> = {
        а:'A',б:'B',в:'V',г:'G',д:'D',е:'E',ё:'E',ж:'ZH',з:'Z',и:'I',й:'Y',к:'K',
        л:'L',м:'M',н:'N',о:'O',п:'P',р:'R',с:'S',т:'T',у:'U',ф:'F',х:'H',ц:'TS',
        ч:'CH',ш:'SH',щ:'SCH',ъ:'',ы:'Y',ь:'',э:'E',ю:'YU',я:'YA',
      };
      return map[c.toLowerCase()] ?? c;
    })
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
}

const typesApi = {
  list: () => unwrap<RequestType[]>(apiClient.get('/v1/tenants/me/request-types')),
  create: (data: { code: string; name: string; color?: string; slaResponseMin?: number; slaResolveMin?: number }) =>
    unwrap<RequestType>(apiClient.post('/v1/tenants/me/request-types', data)),
  delete: (id: string) => apiClient.delete(`/v1/tenants/me/request-types/${id}`),
};

export default function SettingsPage() {
  const qc = useQueryClient();
  const [typeOpen, setTypeOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState({ name: '', color: '#1E3A8A', slaResponseMin: '', slaResolveMin: '' });

  const { data: types } = useQuery({ queryKey: ['requestTypes'], queryFn: () => typesApi.list() });

  const createTypeMut = useMutation({
    mutationFn: () => typesApi.create({
      code: nameToCode(typeForm.name),
      name: typeForm.name,
      color: typeForm.color,
      slaResponseMin: typeForm.slaResponseMin ? Number(typeForm.slaResponseMin) : undefined,
      slaResolveMin: typeForm.slaResolveMin ? Number(typeForm.slaResolveMin) : undefined,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['requestTypes'] }); setTypeOpen(false); setError(null); },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка'),
  });

  const deleteTypeMut = useMutation({
    mutationFn: (id: string) => typesApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['requestTypes'] }),
  });

  return (
    <Stack spacing={3}>
      <Typography variant="h4">Настройки</Typography>

      {/* === Отрасль и адаптация интерфейса === */}
      <IndustryConfigCard />

      {/* === Типы заявок === */}
      <Card>
        <CardContent>
          <Stack direction="row" alignItems="center" spacing={2} mb={2}>
            <Typography variant="h6" sx={{ flex: 1 }}>Типы заявок</Typography>
            <Button variant="contained" size="small" startIcon={<Add />}
              onClick={() => { setTypeForm({ name: '', color: '#1E3A8A', slaResponseMin: '', slaResolveMin: '' }); setError(null); setTypeOpen(true); }}>
              Добавить тип
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Каждый тип определяет категорию заявки и SLA-нормативы. При создании заявки менеджер выбирает тип из этого списка.
          </Typography>
          <Grid container spacing={1}>
            {(types ?? []).map((t) => (
              <Grid item xs={12} sm={6} md={4} key={t.id}>
                <Card variant="outlined">
                  <CardContent sx={{ py: 1.5 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: t.color ?? '#94A3B8', flexShrink: 0 }} />
                      <Typography variant="body1" fontWeight={600} sx={{ flex: 1 }}>{t.name}</Typography>
                      <Tooltip title="Удалить тип">
                        <IconButton size="small" color="error"
                          onClick={() => { if (window.confirm(`Удалить тип «${t.name}»?`)) deleteTypeMut.mutate(t.id); }}>
                          <Delete fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Реакция: {t.slaResponseMin ?? '—'} мин · Решение: {t.slaResolveMin ?? '—'} мин
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </CardContent>
      </Card>

      {/* === Приоритеты === */}
      <Card>
        <CardContent>
          <Typography variant="h6" mb={1}>Приоритеты заявок</Typography>
          <Typography variant="body2" color="text.secondary" mb={2}>
            Приоритет выбирается при создании заявки. Чем выше приоритет — тем строже SLA и тем быстрее нужно реагировать.
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Chip label="Низкий" sx={{ bgcolor: '#64748B', color: '#fff' }} />
            <Chip label="Обычный" sx={{ bgcolor: '#0EA5E9', color: '#fff' }} />
            <Chip label="Высокий" sx={{ bgcolor: '#F59E0B', color: '#fff' }} />
            <Chip label="Критичный" sx={{ bgcolor: '#DC2626', color: '#fff' }} />
            <Chip label="Экстренный" sx={{ bgcolor: '#B91C1C', color: '#fff' }} />
          </Stack>
        </CardContent>
      </Card>

      {/* === Уведомления === */}
      <NotificationSettingsCard />

      {/* Create type dialog */}
      <Dialog open={typeOpen} onClose={() => setTypeOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Новый тип заявки</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Название типа" required value={typeForm.name}
            onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
            placeholder="Ремонт маршрутизатора"
            helperText={typeForm.name ? `Код: ${nameToCode(typeForm.name)}` : 'Код сгенерируется автоматически из названия'} />
          <TextField label="Цвет" type="color" value={typeForm.color}
            onChange={(e) => setTypeForm({ ...typeForm, color: e.target.value })}
            sx={{ width: 120 }} />
          <Divider />
          <Typography variant="subtitle2" color="text.secondary">SLA-нормативы (опционально)</Typography>
          <Stack direction="row" spacing={2}>
            <TextField label="Время реакции (мин)" type="number" value={typeForm.slaResponseMin}
              onChange={(e) => setTypeForm({ ...typeForm, slaResponseMin: e.target.value })}
              helperText="Максимальное время до назначения" fullWidth />
            <TextField label="Время решения (мин)" type="number" value={typeForm.slaResolveMin}
              onChange={(e) => setTypeForm({ ...typeForm, slaResolveMin: e.target.value })}
              helperText="Максимальное время до закрытия" fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTypeOpen(false)}>Отмена</Button>
          <Button variant="contained" disabled={createTypeMut.isPending || !typeForm.name}
            onClick={() => createTypeMut.mutate()}>
            Создать
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function NotificationSettingsCard() {
  const { soundEnabled, toggleSound } = useNotificationSettings();
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" mb={2}>Уведомления</Typography>
        <Stack spacing={1}>
          <FormControlLabel
            control={<Switch checked={soundEnabled} onChange={toggleSound} />}
            label="Звук при новых уведомлениях"
          />
          <Button variant="outlined" size="small" sx={{ alignSelf: 'flex-start' }}
            onClick={playNotificationSound}>
            Проверить звук
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

function IndustryConfigCard() {
  const qc = useQueryClient();
  const { config, refetch } = useTenantConfig();
  const { user } = useAuthStore();
  const isAdmin = (user?.roles ?? []).some((r) => ['SYSTEM_ADMIN', 'TENANT_ADMIN'].includes(r));
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const { data: industries } = useQuery({
    queryKey: ['industries'],
    queryFn: () => industryApi.list(),
    staleTime: 60_000,
  });

  const current = (industries ?? []).find((t) => t.code === config.industryCode);

  const applyMut = useMutation({
    mutationFn: (code: string) => industryApi.apply(code),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['tenantConfig'] }),
        qc.invalidateQueries({ queryKey: ['requestTypes'] }),
        qc.invalidateQueries({ queryKey: ['requests'] }),
        qc.invalidateQueries({ queryKey: ['request'] }),
        qc.invalidateQueries({ queryKey: ['workflow'] }),
        qc.invalidateQueries({ queryKey: ['analytics'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
        qc.invalidateQueries({ queryKey: ['calendar'] }),
        refetch(),
      ]);
      setOpen(false);
      setError(null);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка применения'),
  });

  const isSwitch = !!config.industryCode && target && target !== config.industryCode;

  return (
    <Card>
      <CardContent>
        <Stack direction="row" alignItems="center" spacing={2} mb={1}>
          <Box sx={{
            width: 44, height: 44, borderRadius: 2,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            bgcolor: config.accentColor + '22', color: config.accentColor,
          }}>
            <Tune />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6">Отрасль и адаптация интерфейса</Typography>
            <Typography variant="body2" color="text.secondary">
              Текущая конфигурация определяет термины, цвета, набор полей и ролей.
            </Typography>
          </Box>
          {isAdmin && (
            <Button variant="outlined" onClick={() => { setTarget(config.industryCode ?? ''); setOpen(true); }}>
              Сменить отрасль
            </Button>
          )}
        </Stack>

        <Divider sx={{ my: 2 }} />

        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Typography variant="caption" color="text.secondary">Активная отрасль</Typography>
            <Typography variant="body1" fontWeight={600}>
              {current?.name ?? 'Не выбрана'}
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="caption" color="text.secondary">Термин для заявки</Typography>
            <Typography variant="body1" fontWeight={600}>
              {config.terminology.request.singular} / {config.terminology.request.plural}
            </Typography>
          </Grid>
          <Grid item xs={12} md={4}>
            <Typography variant="caption" color="text.secondary">Цветовая схема</Typography>
            <Stack direction="row" spacing={1} alignItems="center" mt={0.5}>
              <Box sx={{ width: 24, height: 24, borderRadius: 1, bgcolor: config.accentColor, border: '1px solid #ddd' }} />
              <Box sx={{ width: 24, height: 24, borderRadius: 1, bgcolor: config.secondaryColor, border: '1px solid #ddd' }} />
              <Typography variant="body2">{config.accentColor}</Typography>
            </Stack>
          </Grid>
        </Grid>

        {config.suggestedRoles.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="caption" color="text.secondary">Роли отрасли</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 0.5 }}>
              {config.suggestedRoles.map((r) => (
                <Chip key={r.code} label={r.name} size="small" variant="outlined" />
              ))}
            </Stack>
          </>
        )}

        {config.customFields.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="caption" color="text.secondary">Дополнительные поля заявок</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 0.5 }}>
              {config.customFields.map((f) => (
                <Chip key={f.code} label={`${f.label}${f.isRequired ? ' *' : ''}`} size="small" />
              ))}
            </Stack>
          </>
        )}
      </CardContent>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Сменить отрасль</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
          {isSwitch ? (
            <Alert severity="error">
              <b>Внимание!</b> При смене отрасли все заявки, типы заявок, состояния и переходы
              жизненного цикла предыдущей отрасли будут <b>безвозвратно удалены</b>.
              Учётные записи пользователей, подразделения и геозоны сохранятся.
              Действие необратимо.
            </Alert>
          ) : (
            <Alert severity="info">
              Выбран тот же шаблон, что уже активен. Применение обновит термины и цвета,
              но не удалит существующие данные.
            </Alert>
          )}
          <TextField select label="Отрасль" value={target}
            onChange={(e) => setTarget(e.target.value)}>
            {(industries ?? []).map((t) => (
              <MenuItem key={t.code} value={t.code}>
                {t.name} — {t.terminology.request.singular}
                {t.code === config.industryCode ? ' (текущая)' : ''}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Отмена</Button>
          <Button variant="contained" color={isSwitch ? 'error' : 'primary'}
            disabled={!target || applyMut.isPending}
            onClick={() => target && applyMut.mutate(target)}>
            {isSwitch ? 'Сменить и удалить старые данные' : 'Применить'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
