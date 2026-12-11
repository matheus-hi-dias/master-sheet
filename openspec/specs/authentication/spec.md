# authentication Specification

## Requirements

### Requirement: Credential Storage & Hashing

User passwords MUST be hashed with `bcrypt` at a cost factor of 10 before persistence and MUST never be returned in any API response. Authentication secrets and API keys MUST be injected via `ConfigService` with `Joi` schema validation; raw `process.env` access inside services or controllers is forbidden.

#### Scenario: Registering a user

- **WHEN** a client posts a valid `RegisterDto` to `/auth/register`
- **THEN** the password is stored as a bcrypt hash, sensitive fields are excluded from the response, and a `409 Conflict` is returned when the email is already registered.

#### Scenario: API responses leaking credentials

- **WHEN** any auth or profile endpoint returns user data
- **THEN** the `password` field MUST NOT appear anywhere in the payload (enforced with `class-transformer`).

### Requirement: Session & Refresh Token Rotation

Access tokens are short-lived and stay in in-memory client state. Refresh tokens are persisted hashed, rotated on every use, strictly single-use, and revoked on logout.

#### Scenario: Refreshing an access token

- **WHEN** a client calls `POST /auth/refresh` with a valid refresh token (request body or HttpOnly cookie)
- **THEN** the previous token is invalidated, a new refresh token is issued, and a fresh access token is returned.

#### Scenario: Replay of a consumed refresh token

- **WHEN** a client attempts to use an already-rotated or revoked refresh token
- **THEN** the request is rejected with `401 Unauthorized`.

### Requirement: Client Token Storage by Platform

Web clients MUST keep the refresh token in an HttpOnly, Secure, SameSite cookie and hold the access token in memory only. Mobile clients MUST store the refresh token in `expo-secure-store` and restore the session on bootstrap while the token is still valid. The active platform is selected via the `x-client-platform` request header (`web` by default, `mobile` when present).

### Requirement: Email Verification

Email verification uses single-use tokens with a 24-hour TTL. `GET /auth/verify-email?token=...` performs verification server-side and redirects the browser to a frontend landing page carrying `?status=success|expired|invalid` (one-click flow). `POST /auth/verify-email` remains available for programmatic verification, and `POST /auth/resend-verification` (rate-limited; see `api-rate-limiting`) invalidates any unconsumed verification tokens for an unverified account, issues a fresh token, and sends a new verification link while returning a generic anti-enumeration response regardless of whether the email exists or is already verified.

#### Scenario: One-click verification from a mail client

- **WHEN** a user clicks the verification link in their email
- **THEN** the token is consumed, the user's `emailVerified` flag is set, and the browser redirects to `${EMAIL_VERIFY_REDIRECT_BASE}/email-verified?status=success`.

#### Scenario: Expired or invalid verification token

- **WHEN** the verification token is expired, already used, or malformed
- **THEN** the user is redirected with `?status=expired` or `?status=invalid` respectively and the email remains unverified.

#### Scenario: Resending a verification link

- **WHEN** a client posts an email to `POST /auth/resend-verification`
- **THEN** unverified accounts have prior verification tokens deleted and receive a new 24-hour token via email, while verified or unknown emails trigger no mail and receive the same generic response.

### Requirement: Password Reset Flow

Password resets use one-time tokens. `POST /auth/password-reset/request` generates the token and emails the reset link; `POST /auth/password-reset/confirm` applies the new password and marks the token as used. Both endpoints are rate-limited (see `api-rate-limiting`).

### Requirement: Brute-Force Protection & Lockout

The API MUST track `failedLoginAttempts` and `lockoutUntil` on the user record and temporarily lock login after repeated failures.

### Requirement: Authenticated Route Guards

Protected routes MUST apply the `JwtAuthGuard`, and the authenticated principal MUST be extracted via the `@GetCurrentUser()` decorator into the strongly typed `ActiveUser` (`{ userId, email }`) derived from `request.user`.

#### Scenario: Accessing `/auth/me`

- **WHEN** a request carries a valid bearer token to `GET /auth/me`
- **THEN** the guard resolves the session and the controller returns the `ActiveUser` payload.
- **WHEN** the token is missing, invalid, or expired
- **THEN** the request is rejected with `401 Unauthorized`.

### Requirement: Shared Client Transport Implements The Declared Token Model

Both clients SHALL implement the per-platform token model declared by this capability through the shared transport contract. The transport SHALL obtain credentials from an injected token provider and SHALL NOT implement token storage itself. The access token SHALL remain in memory on both platforms. The refresh token SHALL live in the platform-appropriate store — an HttpOnly cookie on web and `expo-secure-store` on mobile — and SHALL never be readable by application code on web or written to general-purpose storage on mobile.

#### Scenario: Mobile restores the session on bootstrap

- **WHEN** the mobile application starts with a valid stored refresh token
- **THEN** it obtains a fresh access token through `POST /auth/refresh`, marks the session authenticated, and keeps the refresh token in secure storage only

#### Scenario: Mobile rotates instead of logging out

- **WHEN** a mobile request fails with `401` because the access token expired
- **THEN** the transport asks its token provider to refresh once, retries the original request, and only logs the user out if the refresh is rejected

#### Scenario: The client platform is declared

- **WHEN** either client calls an authentication endpoint
- **THEN** it sends `x-client-platform` with its own value (`web` or `mobile`) so the API applies the matching token delivery mechanism

#### Scenario: Access token never persists

- **WHEN** either client stores or restores session state
- **THEN** the access token exists only in memory and no general-purpose storage holds it

#### Scenario: Refresh is attempted once per failure

- **WHEN** several requests fail with `401` concurrently
- **THEN** the transport performs a single refresh and retries them, rather than issuing one refresh per failed request

### Requirement: Web Public Email Verification & Auth Bootstrap Gate

The Web application SHALL expose `/email-verify`, `/verify-email`, and `/email-verified` as public routes accessible without an active authenticated session, SHALL prevent React `<StrictMode>` double-effects from submitting the verification token twice in `EmailVerify`, and SHALL hold `ProtectedRoute` and `PublicRoute` redirects until initial `useAuthStore.bootstrap()` resolution completes so authenticated deep links are preserved.

#### Scenario: Unauthenticated user opens email verification link

- **WHEN** an unauthenticated user visits `/email-verify?token=...`, `/verify-email?token=...`, or `/email-verified?status=success`
- **THEN** the verification view renders directly without redirecting to `/login`, and `EmailVerify` submits `apiClient.auth.verifyEmail` at most once per token under `<React.StrictMode>`

#### Scenario: Deep link waits for auth bootstrap before redirecting

- **WHEN** the application loads a protected route such as `/sheets/:id` while `useAuthStore.isBootstrapping` is `true`
- **THEN** `ProtectedRoute` displays a loading indicator until `bootstrap()` settles rather than immediately redirecting to `/login`

### Requirement: Mobile Query Cache Isolation & Email Verification Heading

The mobile `AuthProvider` SHALL clear the React Query cache via `queryClient.clear()` on logout and when an authenticated session expires or clears, and `apps/mobile/app/auth/verify-email.tsx` SHALL update its screen heading from `"Verificando..."` to reflect completion (`"E-mail verificado"` on success or `"Falha na verificação"` on error).

#### Scenario: Mobile logout clears cached user queries

- **WHEN** an authenticated mobile user logs out or their session is cleared
- **THEN** `AuthProvider` calls `queryClient.clear()` so subsequent sessions cannot read stale cached sheets or templates

#### Scenario: Mobile email verification updates heading on completion

- **WHEN** `VerifyEmailScreen` finishes verifying a token
- **THEN** the heading updates from `"Verificando..."` to `"E-mail verificado"` on success or `"Falha na verificação"` on failure
