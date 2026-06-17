import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, Typography } from '@mui/material';

import { authApi } from '@/api/auth';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = useState<string>('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Ссылка некорректна: отсутствует токен подтверждения.');
      return;
    }
    authApi
      .verifyEmail(token)
      .then(() => {
        setStatus('ok');
        setMessage('Email успешно подтверждён. Теперь вы можете войти в систему.');
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err?.response?.data?.error?.message ?? 'Срок действия ссылки истёк или ссылка недействительна.');
      });
  }, [token]);

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(135deg,#0F172A 0%, #1E3A8A 100%)',
      }}
    >
      <Card sx={{ width: 460, maxWidth: '92vw' }}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={2} alignItems="center">
            <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: 2 }}>
              OPERA
            </Typography>
            <Typography variant="subtitle1">Подтверждение email</Typography>
            {status === 'loading' && <CircularProgress />}
            {status === 'ok' && <Alert severity="success" sx={{ width: '100%' }}>{message}</Alert>}
            {status === 'error' && <Alert severity="error" sx={{ width: '100%' }}>{message}</Alert>}
            <Button component={RouterLink} to="/login" variant="contained" fullWidth>
              Перейти ко входу
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
