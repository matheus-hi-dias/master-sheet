import type {
  AuthSessionResponse,
  AuthUserResponse,
  MessageResponse,
} from '@master-sheet/contracts';
import type { RequestFn } from '../http';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface RefreshPayload {
  refreshToken?: string;
}

export interface LogoutPayload {
  refreshToken?: string;
}

export interface ResendVerificationPayload {
  email: string;
}

export interface VerifyEmailPayload {
  token: string;
}

export interface AuthRegisterResponse {
  user: AuthUserResponse;
  email_verification_required?: boolean;
  verification_token?: string;
}

export interface ActiveUserResponse {
  userId: string;
  email: string;
  jti?: string;
}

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
