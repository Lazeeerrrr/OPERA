import { apiClient, unwrap } from './client';

export interface BrigadeItem {
  id: string;
  code: string;
  name: string;
  status: string;
  capacity: number;
  homeZoneId: string | null;
  members: Array<{ user: { id: string; fullName: string; email: string }; role: string }>;
  homeZone: { id: string; name: string } | null;
}

export interface GeoZoneItem {
  id: string;
  code: string;
  name: string;
  color: string | null;
  geojson: GeoJSON.Geometry;
}

export interface UserItem {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  position: string | null;
  status: string;
  roles: string[];
  lastLoginAt: string | null;
  createdAt: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  twoFactorIssuedAt?: string | null;
  presenceStatus?: string;
  bio?: string | null;
  avatarKey?: string | null;
}

export interface DashboardKpi {
  total: number;
  todayCreated: number;
  weekCreated: number;
  weekClosed: number;
  openCount: number;
  slaBreaches: number;
  byPriority: Array<{ priority: string; count: number }>;
  byState: Array<{ state: string; count: number }>;
}

export interface KpiSummary {
  avgResponseMin: number | null;
  avgResolveMin: number | null;
  total: number;
  slaResponseBreached: number;
  slaResolveBreached: number;
  slaCompliancePercent: number;
}

export const brigadesApi = {
  list: () => unwrap<BrigadeItem[]>(apiClient.get('/v1/brigades')),
  get: (id: string) => unwrap<BrigadeItem>(apiClient.get(`/v1/brigades/${id}`)),
  create: (data: { code: string; name: string; homeZoneId?: string; capacity?: number }) =>
    unwrap<BrigadeItem>(apiClient.post('/v1/brigades', data)),
  setStatus: (id: string, status: string) =>
    unwrap<BrigadeItem>(apiClient.patch(`/v1/brigades/${id}/status`, { status })),
  addMember: (id: string, userId: string, role = 'MEMBER') =>
    unwrap(apiClient.post(`/v1/brigades/${id}/members`, { userId, role })),
  removeMember: (id: string, userId: string) =>
    unwrap(apiClient.delete(`/v1/brigades/${id}/members/${userId}`)),
  delete: (id: string) => apiClient.delete(`/v1/brigades/${id}`),
};

export const geozonesApi = {
  list: () => unwrap<GeoZoneItem[]>(apiClient.get('/v1/geozones')),
  create: (data: { code: string; name: string; color?: string; geojson: object }) =>
    unwrap<GeoZoneItem>(apiClient.post('/v1/geozones', data)),
  update: (id: string, data: { name?: string; color?: string; geojson?: object }) =>
    unwrap<GeoZoneItem>(apiClient.patch(`/v1/geozones/${id}`, data)),
  delete: (id: string) => apiClient.delete(`/v1/geozones/${id}`),
};

export const usersApi = {
  list: (params?: Record<string, string | undefined>) => {
    const clean = Object.fromEntries(
      Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== ''),
    );
    return unwrap<{ total: number; items: UserItem[] }>(apiClient.get('/v1/users', { params: clean }));
  },
  get: (id: string) => unwrap<UserItem>(apiClient.get(`/v1/users/${id}`)),
  create: (data: {
    email: string;
    fullName: string;
    phone?: string;
    position?: string;
    roleCodes: string[];
    initialPassword: string;
  }) => unwrap<UserItem>(apiClient.post('/v1/users', data)),
  update: (id: string, data: {
    email?: string;
    fullName?: string;
    phone?: string;
    position?: string;
    status?: string;
    roleCodes?: string[];
    newPassword?: string;
    presenceStatus?: string;
    bio?: string;
  }) => unwrap<UserItem>(apiClient.patch(`/v1/users/${id}`, data)),
  updateMe: (data: {
    fullName?: string;
    phone?: string;
    position?: string;
    bio?: string;
    presenceStatus?: string;
  }) => unwrap<UserItem>(apiClient.patch('/v1/users/me', data)),
  delete: (id: string) => apiClient.delete(`/v1/users/${id}`),
};

export const analyticsApi = {
  dashboard: () => unwrap<DashboardKpi>(apiClient.get('/v1/analytics/dashboard')),
  kpiSummary: () => unwrap<KpiSummary>(apiClient.get('/v1/analytics/kpi-summary')),
  topTypes: (limit = 10) =>
    unwrap<Array<{ name: string; color: string | null; count: number }>>(
      apiClient.get('/v1/analytics/top-types', { params: { limit } }),
    ),
  brigadeUtilization: () =>
    unwrap<Array<{ code: string; name: string; status: string; active: number; completed: number }>>(
      apiClient.get('/v1/analytics/brigade-utilization'),
    ),
  heatmap: (from: string, to: string) =>
    unwrap<Array<{ lng: number; lat: number; weight: number }>>(
      apiClient.get('/v1/analytics/heatmap', { params: { from, to } }),
    ),
  timeSeries: (from: string, to: string) =>
    unwrap<Array<{ d: string; created: number; closed: number }>>(
      apiClient.get('/v1/analytics/timeseries', { params: { from, to } }),
    ),
  workflowCounts: (workflowId: string) =>
    unwrap<Array<{ currentStateCode: string; _count: { _all: number } }>>(
      apiClient.get(`/v1/analytics/workflow-counts/${workflowId}`),
    ),
};

export const workflowsApi = {
  list: () => unwrap(apiClient.get('/v1/workflows')),
  get: (id: string) => unwrap(apiClient.get(`/v1/workflows/${id}`)),
  upsert: (payload: unknown) => unwrap(apiClient.post('/v1/workflows', payload)),
};

export interface NotificationItem {
  id: string;
  subject: string;
  body: string;
  requestId: string | null;
  status: string;
  createdAt: string;
}

export const notificationsApi = {
  list: (take = 50) =>
    unwrap<NotificationItem[]>(apiClient.get('/v1/notifications', { params: { take } })),
  unreadCount: () =>
    unwrap<{ count: number }>(apiClient.get('/v1/notifications/unread-count')),
  markRead: (id: string) =>
    unwrap(apiClient.patch(`/v1/notifications/${id}/read`)),
  markAllRead: () =>
    unwrap(apiClient.post('/v1/notifications/read-all')),
};

export const reportsApi = {
  /** Скачать отчёт как blob (backend стримит файл напрямую). */
  downloadBlob: async (payload: { type: string; from: string; to: string; format: 'PDF' | 'XLSX' | 'CSV' | 'JSON' }) => {
    const res = await apiClient.post('/v1/reports/generate', payload, {
      params: { download: '1' },
      responseType: 'blob',
      timeout: 120_000,
    });
    const cd = (res.headers['content-disposition'] as string | undefined) ?? '';
    const match = /filename="?([^";]+)"?/.exec(cd);
    const filename = match?.[1] ?? `opera-${payload.type}-${payload.from}_${payload.to}.${payload.format.toLowerCase()}`;
    return { blob: res.data as Blob, filename };
  },
};
