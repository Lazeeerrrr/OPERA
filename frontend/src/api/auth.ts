import { apiClient, unwrap } from './client';
import type { AuthUser } from '@/stores/authStore';

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: AuthUser;
}

export interface Login2FARequiredResponse {
  requires2fa: true;
  userId: string;
}

export type LoginResult = LoginResponse | Login2FARequiredResponse;

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}

export const authApi = {
  login: (email: string, password: string, totpCode?: string) =>
    unwrap<LoginResult>(apiClient.post('/v1/auth/login', { email, password, totpCode })),
  logout: () => apiClient.post('/v1/auth/logout'),

  // Регистрация / подтверждение почты
  register: (dto: RegisterPayload) =>
    unwrap<{ ok: true; email: string }>(apiClient.post('/v1/auth/register', dto)),
  verifyEmail: (token: string) =>
    unwrap<{ ok: true }>(apiClient.post('/v1/auth/verify-email', { token })),
  resendVerification: (email: string) =>
    unwrap<{ ok: true }>(apiClient.post('/v1/auth/resend-verification', { email })),

  // 2FA
  issueQr: (userId: string) =>
    unwrap<{ ok: true; sentTo: string }>(apiClient.post(`/v1/auth/2fa/issue/${userId}`)),
  enable2fa: (code: string) =>
    unwrap<{ ok: true }>(apiClient.post('/v1/auth/2fa/enable', { code })),
  disable2fa: (userId: string) =>
    unwrap<{ ok: true }>(apiClient.post(`/v1/auth/2fa/disable/${userId}`)),
};
