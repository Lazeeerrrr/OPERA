import { useEffect, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, Grid, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { Shield, ShieldOutlined, MailOutline, Verified } from '@mui/icons-material';
// 2FA активируется при первом логине после выдачи QR — отдельный «Enable» не нужен
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/stores/authStore';
import { usersApi } from '@/api/misc';
import { authApi } from '@/api/auth';

const PRESENCE_OPTIONS = [
  { value: 'online', label: 'В сети' },
  { value: 'on_field', label: 'На выезде' },
  { value: 'on_vacation', label: 'В отпуске' },
  { value: 'sick', label: 'На больничном' },
  { value: 'offline', label: 'Не в сети' },
];

export default function ProfilePage() {
  const { user: authUser } = useAuthStore();
  const qc = useQueryClient();
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: profile, refetch } = useQuery({
    queryKey: ['profile', authUser?.id],
    queryFn: () => usersApi.get(authUser!.id),
    enabled: !!authUser?.id,
  });

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState('');
  const [bio, setBio] = useState('');
  const [presence, setPresence] = useState('online');

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
      setPosition(profile.position || '');
      setBio((profile as any).bio || '');
      setPresence((profile as any).presenceStatus || 'online');
    }
  }, [profile]);

  const saveMut = useMutation({
    mutationFn: () => usersApi.updateMe({ fullName, phone, position, bio, presenceStatus: presence }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['employees'] });
      setSuccess('Профиль обновлён');
      setError(null);
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Ошибка сохранения'),
  });

  const presenceMut = useMutation({
    mutationFn: (value: string) => usersApi.updateMe({ presenceStatus: value }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (e: any) => setError(e?.response?.data?.error?.message ?? 'Не удалось изменить статус'),
  });

  const handlePresenceChange = (value: string) => {
    setPresence(value);
    presenceMut.mutate(value);
  };

  // ----- 2FA -----
  const [twoFaDialog, setTwoFaDialog] = useState<'disable' | null>(null);

  const disable2faMut = useMutation({
    mutationFn: () => authApi.disable2fa(authUser!.id),
    onSuccess: () => {
      setSuccess('2FA отключена');
      setTwoFaDialog(null);
      refetch();
      setTimeout(() => setSuccess(null), 3000);
    },
    onError: (e: any) =>
      setError(e?.response?.data?.error?.message ?? 'Не удалось отключить 2FA'),
  });

  if (!authUser) return null;

  const emailVerified: boolean = Boolean((profile as any)?.emailVerified);
  const twoFaEnabled: boolean = Boolean((profile as any)?.twoFactorEnabled);
  const twoFaIssued: string | null = (profile as any)?.twoFactorIssuedAt ?? null;

  return (
    <Stack spacing={3}>
      <Typography variant="h4">Мой профиль</Typography>

      {success && <Alert severity="success">{success}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ width: 96, height: 96, mx: 'auto', mb: 2, bgcolor: 'primary.main', fontSize: 40 }}>
                {(profile?.fullName ?? authUser.fullName).charAt(0)}
              </Avatar>
              <Typography variant="h6">{profile?.fullName ?? authUser.fullName}</Typography>
              <Typography variant="body2" color="text.secondary">{authUser.email}</Typography>
              <Stack direction="row" spacing={1} justifyContent="center" mt={1} flexWrap="wrap">
                {authUser.roles.map((r) => <Chip key={r} size="small" label={r} />)}
              </Stack>
              <Stack direction="row" spacing={1} justifyContent="center" mt={1} flexWrap="wrap">
                <Chip size="small" icon={<MailOutline fontSize="small" />}
                  label={emailVerified ? 'Email подтверждён' : 'Email не подтверждён'}
                  color={emailVerified ? 'success' : 'warning'} variant={emailVerified ? 'filled' : 'outlined'} />
                <Chip size="small" icon={twoFaEnabled ? <Shield fontSize="small" /> : <ShieldOutlined fontSize="small" />}
                  label={twoFaEnabled ? '2FA включена' : '2FA не настроена'}
                  color={twoFaEnabled ? 'success' : 'default'}
                  variant={twoFaEnabled ? 'filled' : 'outlined'} />
              </Stack>
              <Box mt={2}>
                <TextField select size="small" fullWidth label="Мой статус" value={presence}
                  disabled={presenceMut.isPending}
                  onChange={(e) => handlePresenceChange(e.target.value)}>
                  {PRESENCE_OPTIONS.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
                </TextField>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" mb={2}>Личная информация</Typography>
              <Stack spacing={2}>
                <TextField label="ФИО" value={fullName} onChange={(e) => setFullName(e.target.value)} fullWidth />
                <TextField label="Email (логин)" value={authUser.email} disabled fullWidth
                  helperText="Email меняется через администратора" />
                <TextField label="Телефон" value={phone} onChange={(e) => setPhone(e.target.value)} fullWidth
                  placeholder="+7 978 ..." />
                <TextField label="Должность" value={position} onChange={(e) => setPosition(e.target.value)} fullWidth
                  placeholder="Инженер, Диспетчер, Менеджер..." />
                <TextField label="О себе" value={bio} onChange={(e) => setBio(e.target.value)} fullWidth
                  multiline rows={3} placeholder="Дополнительная информация..." />
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button variant="contained" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
                    Сохранить
                  </Button>
                </Box>
              </Stack>
            </CardContent>
          </Card>

          <Card sx={{ mt: 3 }}>
            <CardContent>
              <Typography variant="h6" mb={1}>
                <Shield sx={{ verticalAlign: 'middle', mr: 1 }} fontSize="small" />
                Двухфакторная аутентификация (2FA)
              </Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Используется приложение Aladdin 2FA / Google Authenticator / Microsoft Authenticator (RFC 6238 TOTP).
                Коды обновляются каждые 30 секунд.
              </Typography>
              <Divider sx={{ mb: 2 }} />

              {twoFaEnabled ? (
                <Stack direction="row" spacing={2} alignItems="center">
                  <Verified color="success" />
                  <Box sx={{ flex: 1 }}>
                    <Typography>2FA активна. Для входа требуется код из приложения.</Typography>
                    {twoFaIssued && (
                      <Typography variant="caption" color="text.secondary">
                        QR-код выдан администратором {new Date(twoFaIssued).toLocaleString('ru-RU')}.
                      </Typography>
                    )}
                  </Box>
                  <Button color="warning" variant="outlined" onClick={() => setTwoFaDialog('disable')}>
                    Отключить
                  </Button>
                </Stack>
              ) : (
                <Alert severity="info">
                  2FA не настроена. Обратитесь к администратору — он выдаст QR-код, который придёт на вашу почту.
                  После этого при следующем входе нужно будет ввести 6-значный код из приложения.
                </Alert>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={twoFaDialog === 'disable'} onClose={() => setTwoFaDialog(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Отключить 2FA?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            После отключения вход будет возможен только по логину и паролю. Это снижает уровень безопасности.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTwoFaDialog(null)}>Отмена</Button>
          <Button color="warning" variant="contained" disabled={disable2faMut.isPending}
            onClick={() => disable2faMut.mutate()}>
            Отключить
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
