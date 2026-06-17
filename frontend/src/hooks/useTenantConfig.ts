import { useQuery } from '@tanstack/react-query';
import { industryApi, type TenantConfiguration } from '@/api/industry';
import { useAuthStore } from '@/stores/authStore';

const DEFAULT_CONFIG: TenantConfiguration = {
  tenantId: '',
  tenantName: '',
  industryCode: null,
  onboardingCompleted: false,
  accentColor: '#1E3A8A',
  secondaryColor: '#0EA5E9',
  terminology: {
    request: { singular: 'Заявка', plural: 'Заявки' },
    manager: 'Менеджер',
    field: 'Исполнитель',
    brigade: { singular: 'Подразделение', plural: 'Подразделения' },
    newRequestAction: 'Новая заявка',
  },
  customFields: [],
  suggestedRoles: [],
  appliedAt: null,
};

/**
 * Загружает конфигурацию арендатора (отрасль, терминологию, цвета).
 * Используется в ThemeWrapper, AppShell, на страницах для адаптации UI.
 */
export function useTenantConfig() {
  const { accessToken } = useAuthStore();
  const query = useQuery({
    queryKey: ['tenantConfig'],
    queryFn: () => industryApi.myConfiguration(),
    enabled: !!accessToken,
    staleTime: 5 * 60_000,
  });
  return {
    config: query.data ?? DEFAULT_CONFIG,
    isLoading: query.isLoading,
    isReady: query.isSuccess,
    refetch: query.refetch,
  };
}

/**
 * Возвращает терминологию текущей отрасли с возможностью fallback.
 * Пример: const t = useTerminology(); t.request.plural -> "Вызовы" / "Заявки".
 */
export function useTerminology() {
  const { config } = useTenantConfig();
  return config.terminology;
}
