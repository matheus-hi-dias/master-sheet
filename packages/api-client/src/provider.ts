import type {
  AuthSessionResponse,
  ClientPlatform,
} from '@master-sheet/contracts';

export type { ClientPlatform };
export type RequestCredentialsMode = 'include' | 'omit' | 'same-origin';

export interface TokenProvider {
  readonly platform: ClientPlatform;
  /** Optional fetch credentials mode (e.g. 'include' for web cookies). */
  readonly credentials?: RequestCredentialsMode;
  getAccessToken(): string | null;
  setSession(session: AuthSessionResponse): void | Promise<void>;
  clearSession(): void | Promise<void>;
  /** Returns true when a fresh access token is available. */
  refresh(): Promise<boolean>;
}
