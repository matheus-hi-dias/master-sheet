import type {
  ActiveUserResponse,
  AuthRegisterResponse,
  AuthSessionResponse,
  LoginPayload,
  LogoutPayload,
  MessageResponse,
  RefreshPayload,
  RegisterPayload,
  ResendVerificationPayload,
  VerifyEmailPayload,
} from '@master-sheet/contracts';
import type { RequestFn } from '../http';

export type {
  ActiveUserResponse,
  AuthRegisterResponse,
  LoginPayload,
  LogoutPayload,
  RefreshPayload,
  RegisterPayload,
  ResendVerificationPayload,
  VerifyEmailPayload,
};

export interface AuthEndpoints {
  login(payload: LoginPayload): Promise<AuthSessionResponse>;
  register(payload: RegisterPayload): Promise<AuthRegisterResponse>;
  refresh(payload?: RefreshPayload): Promise<AuthSessionResponse>;
  logout(payload?: LogoutPayload): Promise<MessageResponse>;
  resendVerification(
    payload: ResendVerificationPayload,
  ): Promise<MessageResponse>;
  verifyEmail(payload: VerifyEmailPayload): Promise<MessageResponse>;
  me(): Promise<ActiveUserResponse>;
}

export function createAuthEndpoints(request: RequestFn): AuthEndpoints {
  return {
    login(payload) {
      return request<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    register(payload) {
      return request<AuthRegisterResponse>('/auth/register', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    refresh(payload = {}) {
      return request<AuthSessionResponse>('/auth/refresh', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    logout(payload = {}) {
      return request<MessageResponse>('/auth/logout', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    resendVerification(payload) {
      return request<MessageResponse>('/auth/resend-verification', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    verifyEmail(payload) {
      return request<MessageResponse>('/auth/verify-email', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
    },
    me() {
      return request<ActiveUserResponse>('/auth/me', {
        method: 'GET',
      });
    },
  };
}
