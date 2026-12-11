## MODIFIED Requirements

### Requirement: Credential Storage & Hashing

User passwords MUST be hashed with `bcrypt` at a cost factor of 10 before persistence and MUST never be returned in any API response. Authentication secrets, runtime mode (`NODE_ENV`), database connection strings (`DATABASE_URL`), and mail configuration MUST be injected via `ConfigService` with `Joi` schema validation (`ConfigModule.forRoot`); pre-bootstrap `process.env` checks and raw `process.env` access inside services or controllers are forbidden. `AuthModule` MUST import the shared `PrismaModule`, and `PrismaService` MUST implement `OnModuleDestroy` (`$disconnect()`).

#### Scenario: Registering a user

- **WHEN** a client posts a valid `RegisterDto` to `/auth/register`
- **THEN** the password is stored as a bcrypt hash, sensitive fields are excluded from the response, and a `409 Conflict` is returned when the email is already registered.

#### Scenario: API responses leaking credentials

- **WHEN** any auth or profile endpoint returns user data
- **THEN** the `password` field MUST NOT appear anywhere in the payload (enforced with `class-transformer`).

### Requirement: Session & Refresh Token Rotation

Access tokens are short-lived and stay in in-memory client state. Refresh tokens are persisted hashed, rotated atomically inside a database transaction (`$transaction` with conditional `revoked: false` claiming), strictly single-use, and cleared/revoked on logout (`clearCookie` matching the cookie's path, `httpOnly`, `sameSite`, and `secure` attributes) and password reset completion. Cookie parsing MUST safely handle malformed percent-encoding by returning HTTP `401` rather than throwing an unhandled `URIError`.

#### Scenario: Refreshing an access token

- **WHEN** a client calls `POST /auth/refresh` with a valid refresh token (request body or HttpOnly cookie)
- **THEN** the previous token is atomically marked revoked inside a transaction, a new refresh token is issued, and a fresh access token is returned.

#### Scenario: Replay of a consumed refresh token

- **WHEN** a client attempts to use an already-rotated or concurrently consumed refresh token
- **THEN** all active refresh tokens for that user are revoked and the request is rejected with `401 Unauthorized`.

### Requirement: Email Verification

Email verification MUST use single-use tokens with a 24-hour TTL. `GET /auth/verify-email?token=...` performs verification server-side and redirects the browser to a frontend landing page carrying `?status=success|expired|invalid` (one-click flow). `POST /auth/verify-email` remains available for programmatic verification, and `POST /auth/resend-verification` (rate-limited; see `api-rate-limiting`) invalidates any unconsumed verification tokens for an unverified account, issues a fresh token, and sends a new verification link using `EMAIL_VERIFY_URL` (or `${APP_URL}/auth/verify-email?token=...`) and a configured `from` address while returning a generic anti-enumeration response regardless of whether the email exists or is already verified.

#### Scenario: One-click verification from a mail client

- **WHEN** a user clicks the verification link in their email
- **THEN** the token is consumed, the user's `emailVerified` flag is set, and the browser redirects to `${EMAIL_VERIFY_REDIRECT_BASE}/email-verified?status=success`.

#### Scenario: Expired or invalid verification token

- **WHEN** the verification token is expired, already used, or malformed
- **THEN** the user is redirected with `?status=expired` or `?status=invalid` respectively and the email remains unverified.

#### Scenario: Resending a verification link

- **WHEN** a client posts an email to `POST /auth/resend-verification`
- **THEN** unverified accounts have prior verification tokens deleted and receive a new 24-hour verification email pointing to `EMAIL_VERIFY_URL` / `/auth/verify-email?token=...` with an explicit `from` header, while verified or unknown emails trigger no mail and receive the same generic response.

### Requirement: Password Reset Flow

Password resets MUST use one-time tokens. `POST /auth/password-reset/request` generates the token and emails a frontend reset link (`PASSWORD_RESET_URL` or `${FRONTEND_URL}/reset-password?token=...`); `POST /auth/password-reset/confirm` atomically marks the reset token used, updates the user's password, resets lockout counters, and revokes all active refresh tokens inside a transaction. Both endpoints are rate-limited (see `api-rate-limiting`).

#### Scenario: Resetting password revokes active refresh sessions

- **WHEN** a user submits a valid token and new password to `POST /auth/password-reset/confirm`
- **THEN** the reset token is marked used, the password is updated, lockout state is cleared, and all active refresh tokens for that user are atomically revoked inside a database transaction.

### Requirement: Brute-Force Protection & Lockout

The API MUST track `failedLoginAttempts` and `lockoutUntil` on the user record and temporarily lock login after repeated failures. `LoginDto` MUST accept non-empty password strings without enforcing registration complexity rules so incorrect passwords reach `AuthService.login()` and increment lockout tracking.

#### Scenario: Non-policy failed password increments lockout counter

- **WHEN** a client posts an existing email with a non-policy incorrect password such as `"weak"` to `POST /auth/login`
- **THEN** `LoginDto` validation allows the payload to reach `AuthService.login()`, which increments `failedLoginAttempts` and rejects with `401 Unauthorized`.
