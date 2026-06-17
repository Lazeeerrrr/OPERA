import axios, { AxiosError } from 'axios';
import { useAuthStore } from '@/stores/authStore';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
});

apiClient.interceptors.request.use((cfg) => {
  const token = useAuthStore.getState().accessToken;
  if (token && cfg.headers) {
    cfg.headers.Authorization = `Bearer ${token}`;
  }
  return cfg;
});

let isRefreshing = false;
let pending: Array<(t: string) => void> = [];

apiClient.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (typeof error.config & { _retry?: boolean; _throttleRetry?: boolean }) | undefined;

    // 429 — Too Many Requests: один прозрачный ретрай через Retry-After / 1 сек.
    if (error.response?.status === 429 && original && !original._throttleRetry) {
      original._throttleRetry = true;
      const retryAfter = Number(error.response.headers?.['retry-after']);
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000;
      await new Promise((res) => setTimeout(res, waitMs));
      return apiClient(original);
    }

    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      try {
        const { refreshToken } = useAuthStore.getState();
        if (!refreshToken) throw error;
        if (isRefreshing) {
          return new Promise((resolve) =>
            pending.push((token) => {
              if (original.headers) original.headers.Authorization = `Bearer ${token}`;
              resolve(apiClient(original));
            }),
          );
        }
        isRefreshing = true;
        const { data } = await axios.post(`${BASE_URL}/v1/auth/refresh`, { refreshToken });
        const payload = data?.data ?? data;
        useAuthStore.getState().setTokens({
          accessToken: payload.accessToken,
          refreshToken: payload.refreshToken,
          user: payload.user,
        });
        pending.forEach((cb) => cb(payload.accessToken));
        pending = [];
        if (original.headers) original.headers.Authorization = `Bearer ${payload.accessToken}`;
        return apiClient(original);
      } catch (e) {
        useAuthStore.getState().logout();
        return Promise.reject(e);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  },
);

/** Унификация ответа { success, data }. */
export async function unwrap<T>(p: Promise<{ data: { data: T } | T }>): Promise<T> {
  const res = await p;
  const body = res.data as { data?: T };
  return (body?.data ?? (res.data as T)) as T;
}
