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

export default function RegisterPage() {
  const { user } = useAuthStore();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (password.length < 12) {
      setError('Пароль должен быть не короче 12 символов');
      return;
    }
    if (password !== password2) {
      setError('Пароли не совпадают');
      return;
    }
    setLoading(true);
    try {
      const r = await authApi.register({ email: email.toLowerCase(), password, fullName, phone: phone || undefined });
      setSuccess(
        `Учётная запись создана. Письмо для подтверждения отправлено на ${r.email}. Проверьте почту и перейдите по ссылке.`,
      );
      setTimeout(() => nav('/login', { replace: true }), 4000);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message ?? err?.response?.data?.message ?? 'Ошибка регистрации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(135deg,#0F172A 0%, #1E3A8A 100%)',
        p: 2,
      }}
    >
      <Card sx={{ width: 480, maxWidth: '95vw' }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={1} alignItems="center" mb={3}>
            <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: 2 }}>
              OPERA
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Регистрация нового сотрудника
            </Typography>
          </Stack>
          <form onSubmit={submit}>
            <Stack spacing={2}>
              <TextField
                label="ФИО"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                fullWidth
                required
                autoFocus
              />
              <TextField
                label="Корпоративный email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                fullWidth
                required
              />
              <TextField
                label="Телефон (необязательно)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                fullWidth
              />
              <TextField
                label="Пароль"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
                required
                helperText="Не короче 12 символов. Используйте буквы, цифры, спецсимволы."
              />
              <TextField
                label="Повторите пароль"
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                fullWidth
                required
              />
              {error && <Alert severity="error">{error}</Alert>}
              {success && <Alert severity="success">{success}</Alert>}
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={loading || Boolean(success)}
                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {loading ? 'Создание...' : 'Создать аккаунт'}
              </Button>
              <Divider flexItem />
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  Уже есть аккаунт?
                </Typography>
                <Link component={RouterLink} to="/login" underline="hover">
                  Войти
                </Link>
              </Stack>
            </Stack>
          </form>
        </CardContent>
      </Card>
    </Box>
  );
}
