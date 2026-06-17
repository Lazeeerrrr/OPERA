import { useState } from 'react';
import { Link as RouterLink, Navigate, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { authApi } from '@/api/auth';
import { useAuthStore } from '@/stores/authStore';

export default function LoginPage() {
  const { user, setTokens } = useAuthStore();
  const nav = useNavigate();
  const [email, setEmail] = useState('admin@opera.local');
  const [password, setPassword] = useState('Admin1234!');
  const [totpCode, setTotpCode] = useState('');
  const [need2fa, setNeed2fa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const r = await authApi.login(email, password, need2fa ? totpCode : undefined);
      if ('requires2fa' in r) {
        setNeed2fa(true);
        setInfo('Введите 6-значный код из приложения Aladdin 2FA (или Google/Microsoft Authenticator).');
        return;
      }
      setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken, user: r.user });
      nav('/', { replace: true });
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Ошибка входа';
      if (/2FA|двухфакторн|код из приложения|TOTP/i.test(String(msg))) {
        setNeed2fa(true);
        setInfo('Неверный код 2FA. Попробуйте ещё раз (учитывайте, что код меняется каждые 30 секунд).');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setError(null);
    setInfo(null);
    try {
      await authApi.resendVerification(email);
      setInfo('Письмо подтверждения отправлено повторно. Проверьте почту.');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message ?? 'Не удалось отправить письмо');
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(135deg,#0F172A 0%, #1E3A8A 100%)',
      }}
    >
      <Card sx={{ width: 440, maxWidth: '90vw' }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={1} alignItems="center" mb={3}>
            <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: 2 }}>
              OPERA
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Платформа оперативного управления выездными работами
            </Typography>
          </Stack>
          <form onSubmit={submit}>
            <Stack spacing={2}>
              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setNeed2fa(false);
                  setTotpCode('');
                }}
                fullWidth
                required
                autoFocus
                autoComplete="username"
              />
              <TextField
                label="Пароль"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
                required
                autoComplete="current-password"
              />
              {need2fa && (
                <TextField
                  label="Код 2FA"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  fullWidth
                  required
                  autoFocus
                  inputProps={{ inputMode: 'numeric', pattern: '\\d{6}', maxLength: 6 }}
                  helperText="6-значный код из мобильного приложения"
                />
              )}
              {info && <Alert severity="info">{info}</Alert>}
              {error && (
                <Alert
                  severity="error"
                  action={
                    /подтвер|verify/i.test(error) ? (
                      <Button color="inherit" size="small" onClick={resend}>
                        Отправить ещё
                      </Button>
                    ) : null
                  }
                >
                  {error}
                </Alert>
              )}
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={loading}
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? 'Вход...' : need2fa ? 'Подтвердить и войти' : 'Войти'}
              </Button>
              <Divider flexItem />
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  Нет аккаунта?
                </Typography>
                <Link component={RouterLink} to="/register" underline="hover">
                  Зарегистрироваться
                </Link>
              </Stack>
              <Typography variant="caption" color="text.secondary" textAlign="center">
                Демо-доступ: admin@opera.local / Admin1234!
              </Typography>
            </Stack>
          </form>
        </CardContent>
      </Card>
    </Box>
  );
}
