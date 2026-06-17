import { Navigate, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuthStore } from '@/stores/authStore';
import { useTenantConfig } from '@/hooks/useTenantConfig';

export function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { user } = useAuthStore();
  const { config, isLoading, isReady } = useTenantConfig();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace />;

  // Пока конфигурация арендатора грузится — показываем индикатор,
  // чтобы не редиректить ошибочно на онбординг.
  if (isLoading && !isReady) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  // Если онбординг ещё не пройден — все защищённые маршруты ведут на /onboarding
  if (!config.onboardingCompleted && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
}
