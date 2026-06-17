import { useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, IconButton, InputLabel, MenuItem, OutlinedInput, Select, Stack, TextField,
  Tooltip, Typography,
} from '@mui/material';
import { Add, Delete, Edit, QrCode2, MailOutline, Shield, ShieldOutlined } from '@mui/icons-material';
import { DataGrid, GridColDef } from '@mui/x-data-grid';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';

import { usersApi, type UserItem } from '@/api/misc';
import { authApi } from '@/api/auth';
import { useAuthStore } from '@/stores/authStore';

const ALL_ROLES: Array<{ code: string; label: string }> = [
  { code: 'SYSTEM_ADMIN', label: 'Администратор' },
  { code: 'TENANT_ADMIN', label: 'Менеджер (старший)' },
  { code: 'DISPATCHER', label: 'Менеджер' },
  { code: 'BRIGADIER', label: 'Руководитель' },
  { code: 'FIELD', label: 'Исполнитель' },
  { code: 'OBSERVER', label: 'Наблюдатель' },
];

const ROLE_LABELS: Record<string, string> = Object.fromEntries(ALL_ROLES.map((r) => [r.code, r.label]));
const ALL_STATUSES = ['ACTIVE', 'SUSPENDED', 'DISMISSED', 'PENDING_VERIFICATION'];

interface FormState {
  email: string; fullName: string; phone: string; position: string;
  roleCodes: string[]; password: string; status: string;
}

const EMPTY: FormState = {
  email: '', fullName: '', phone: '', position: '',
  roleCodes: ['FIELD'], password: '', status: 'ACTIVE',
};

export default function UsersPage() {
  const qc = useQueryClient();
  const auth = useAuthStore();
  const isAdmin =
    auth.user?.roles?.some((r) => r === 'SYSTEM_ADMIN' || r === 'TENANT_ADMIN') ?? false;
  const [mode, setMode] = useState<'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmQr, setConfirmQr] = useState<UserItem | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['users'], queryFn: () => usersApi.list() });

  const createMut = useMutation({
    mutationFn: () => usersApi.create({
      email: form.email, fullName: form.fullName,
      phone: form.phone || undefined,
      position: form.position || undefined,
      roleCodes: form.roleCodes,
      initialPassword: form.password,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); close(); },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка создания'),
  });

  const updateMut = useMutation({
    mutationFn: () => {
      if (!editingId) throw new Error('no id');
      const payload: any = {
        email: form.email, fullName: form.fullName,
        phone: form.phone || undefined,
        position: form.position || undefined,
        status: form.status,
        roleCodes: form.roleCodes,
      };
      if (form.password) payload.newPassword = form.password;
      return usersApi.update(editingId, payload);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); close(); },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка сохранения'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => usersApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  const issueQrMut = useMutation({
    mutationFn: (id: string) => authApi.issueQr(id),
    onSuccess: (r, _id) => {
      setNotice(`QR-код 2FA отправлен на ${r.sentTo}. Пользователь должен отсканировать его в Aladdin 2FA и ввести первый код в своём профиле.`);
      qc.invalidateQueries({ queryKey: ['users'] });
      setConfirmQr(null);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Не удалось отправить QR-код'),
  });

  const disable2faMut = useMutation({
    mutationFn: (id: string) => authApi.disable2fa(id),
    onSuccess: () => {
      setNotice('2FA отключена.');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Не удалось отключить 2FA'),
  });

  const open = (m: 'create' | 'edit', u?: UserItem) => {
    setError(null);
    setMode(m);
    if (m === 'create') {
      setEditingId(null);
      setForm(EMPTY);
    } else if (u) {
      setEditingId(u.id);
      setForm({
        email: u.email,
        fullName: u.fullName,
        phone: u.phone ?? '',
        position: u.position ?? '',
        roleCodes: u.roles.length ? u.roles : ['FIELD'],
        password: '',
        status: u.status,
      });
    }
  };
  const close = () => { setMode(null); setEditingId(null); setError(null); };

  const cols: GridColDef[] = [
    { field: 'fullName', headerName: 'ФИО', flex: 1, minWidth: 200 },
    { field: 'email', headerName: 'Email', flex: 1, minWidth: 220 },
    { field: 'position', headerName: 'Должность', width: 160 },
    {
      field: 'status', headerName: 'Статус', width: 140,
      renderCell: (p) => <Chip size="small" label={p.value as string}
        color={p.value === 'ACTIVE' ? 'success' : p.value === 'SUSPENDED' ? 'warning' : 'default'} />,
    },
    {
      field: 'roles', headerName: 'Роли', flex: 1, minWidth: 200,
      renderCell: (p) => (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          {(p.value as string[]).map((r) => <Chip key={r} size="small" label={ROLE_LABELS[r] ?? r} variant="outlined" />)}
        </Box>
      ),
    },
    {
      field: 'emailVerified', headerName: 'Email', width: 100, sortable: false,
      renderCell: (p) => (
        <Tooltip title={p.value ? 'Email подтверждён' : 'Email не подтверждён'}>
          <Chip size="small" icon={<MailOutline fontSize="small" />}
            label={p.value ? 'Подтв.' : 'Нет'}
            color={p.value ? 'success' : 'warning'}
            variant={p.value ? 'filled' : 'outlined'} />
        </Tooltip>
      ),
    },
    {
      field: 'twoFactorEnabled', headerName: '2FA', width: 110, sortable: false,
      renderCell: (p) => {
        const enabled = Boolean(p.value);
        return (
          <Tooltip title={enabled ? '2FA активна — при входе требуется код' : '2FA не настроена'}>
            <Chip size="small" icon={enabled ? <Shield fontSize="small" /> : <ShieldOutlined fontSize="small" />}
              label={enabled ? 'Включена' : 'Нет'}
              color={enabled ? 'success' : 'default'}
              variant={enabled ? 'filled' : 'outlined'} />
          </Tooltip>
        );
      },
    },
    {
      field: 'lastLoginAt', headerName: 'Последний вход', width: 160,
      valueGetter: (v) => v ? dayjs(v as string).format('DD.MM.YYYY HH:mm') : '—',
    },
    {
      field: 'actions', headerName: '', width: 170, sortable: false, filterable: false,
      renderCell: (p) => {
        const u = p.row as UserItem;
        return (
          <Stack direction="row" spacing={0.5}>
            <Tooltip title="Редактировать">
              <IconButton size="small" onClick={(e) => { e.stopPropagation(); open('edit', u); }}>
                <Edit fontSize="small" />
              </IconButton>
            </Tooltip>
            {isAdmin && (
              <Tooltip title={u.twoFactorEnabled ? 'Сгенерировать новый QR (текущий 2FA будет сброшен)' : 'Выдать QR для настройки 2FA'}>
                <span>
                  <IconButton size="small" color="primary"
                    disabled={!u.emailVerified || issueQrMut.isPending}
                    onClick={(e) => { e.stopPropagation(); setConfirmQr(u); }}>
                    <QrCode2 fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            {isAdmin && u.twoFactorEnabled && (
              <Tooltip title="Отключить 2FA пользователя">
                <IconButton size="small" color="warning"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm(`Отключить 2FA для ${u.fullName}?`)) disable2faMut.mutate(u.id);
                  }}>
                  <ShieldOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Удалить">
              <IconButton size="small" color="error"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Удалить пользователя ${u.fullName}?`)) deleteMut.mutate(u.id);
                }}>
                <Delete fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        );
      },
    },
  ];

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Typography variant="h4" sx={{ flex: 1 }}>Пользователи</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={() => open('create')}>
          Создать пользователя
        </Button>
      </Stack>
      {notice && <Alert severity="success" onClose={() => setNotice(null)}>{notice}</Alert>}
      {error && !mode && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      <Card sx={{ height: 'calc(100vh - 200px)' }}>
        <DataGrid
          rows={data?.items ?? []}
          getRowId={(r) => r.id}
          columns={cols}
          loading={isLoading}
          pageSizeOptions={[25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
        />
      </Card>

      <Dialog open={mode !== null} onClose={close} maxWidth="sm" fullWidth>
        <DialogTitle>{mode === 'create' ? 'Новый пользователь' : 'Редактирование пользователя'}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField label="ФИО" required value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <TextField label="Email (логин)" type="email" required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <TextField label="Телефон" value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <TextField label="Должность" value={form.position}
            onChange={(e) => setForm({ ...form, position: e.target.value })} />

          <FormControl>
            <InputLabel>Роли</InputLabel>
            <Select multiple value={form.roleCodes} input={<OutlinedInput label="Роли" />}
              renderValue={(s) => (s as string[]).join(', ')}
              onChange={(e) => setForm({ ...form, roleCodes: e.target.value as string[] })}>
              {ALL_ROLES.map((r) => <MenuItem key={r.code} value={r.code}>{r.label}</MenuItem>)}
            </Select>
          </FormControl>

          {mode === 'edit' && (
            <TextField select label="Статус" value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {ALL_STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
            </TextField>
          )}

          <TextField
            label={mode === 'create' ? 'Начальный пароль' : 'Новый пароль (опционально)'}
            type="password"
            required={mode === 'create'}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            helperText="Минимум 12 символов: заглавная, строчная, цифра, спецсимвол. При редактировании оставьте пустым, чтобы не менять"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Отмена</Button>
          <Button variant="contained"
            disabled={createMut.isPending || updateMut.isPending || !form.email || !form.fullName ||
              (mode === 'create' && !form.password)}
            onClick={() => mode === 'create' ? createMut.mutate() : updateMut.mutate()}>
            {mode === 'create' ? 'Создать' : 'Сохранить'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(confirmQr)} onClose={() => setConfirmQr(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Выдать QR-код 2FA</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2">
              На email <b>{confirmQr?.email}</b> будет отправлено письмо с QR-кодом.
              Пользователь должен отсканировать его в приложении <b>Aladdin 2FA</b>
              (или Google/Microsoft Authenticator).
            </Typography>
            <Alert severity="info">
              После отправки 2FA сразу включится. При следующем входе пользователь
              <b> обязан</b> ввести 6-значный код из приложения.
            </Alert>
            {confirmQr?.twoFactorEnabled && (
              <Alert severity="warning">
                У пользователя уже включена 2FA. Текущий секрет будет аннулирован и заменён новым.
                Старое приложение перестанет работать.
              </Alert>
            )}
            {!confirmQr?.emailVerified && (
              <Alert severity="error">
                Email пользователя не подтверждён. QR-код выдать нельзя.
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmQr(null)}>Отмена</Button>
          <Button variant="contained" startIcon={<QrCode2 />}
            disabled={!confirmQr?.emailVerified || issueQrMut.isPending}
            onClick={() => confirmQr && issueQrMut.mutate(confirmQr.id)}>
            {issueQrMut.isPending ? 'Отправка...' : 'Отправить QR'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
