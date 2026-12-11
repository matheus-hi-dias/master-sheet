## ADDED Requirements

### Requirement: Web Public Email Verification & Auth Bootstrap Gate

The Web application SHALL expose `/email-verify`, `/verify-email`, and `/email-verified` as public routes accessible without an active authenticated session, SHALL prevent React `<StrictMode>` double-effects from submitting the verification token twice in `EmailVerify`, and SHALL hold `ProtectedRoute` and `PublicRoute` redirects until initial `useAuthStore.bootstrap()` resolution completes so authenticated deep links are preserved.

#### Scenario: Unauthenticated user opens email verification link

- **WHEN** an unauthenticated user visits `/email-verify?token=...`, `/verify-email?token=...`, or `/email-verified?status=success`
- **THEN** the verification view renders directly without redirecting to `/login`, and `EmailVerify` submits `apiClient.auth.verifyEmail` at most once per token under `<React.StrictMode>`

#### Scenario: Deep link waits for auth bootstrap before redirecting

- **WHEN** the application loads a protected route such as `/sheets/:id` while `useAuthStore.isBootstrapping` is `true`
- **THEN** `ProtectedRoute` displays a loading indicator until `bootstrap()` settles rather than immediately redirecting to `/login`
