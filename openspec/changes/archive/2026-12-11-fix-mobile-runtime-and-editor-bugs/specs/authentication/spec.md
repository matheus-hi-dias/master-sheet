## ADDED Requirements

### Requirement: Mobile Query Cache Isolation & Email Verification Heading

The mobile `AuthProvider` SHALL clear the React Query cache via `queryClient.clear()` on logout and when an authenticated session expires or clears, and `apps/mobile/app/auth/verify-email.tsx` SHALL update its screen heading from `"Verificando..."` to reflect completion (`"E-mail verificado"` on success or `"Falha na verificação"` on error).

#### Scenario: Mobile logout clears cached user queries

- **WHEN** an authenticated mobile user logs out or their session is cleared
- **THEN** `AuthProvider` calls `queryClient.clear()` so subsequent sessions cannot read stale cached sheets or templates

#### Scenario: Mobile email verification updates heading on completion

- **WHEN** `VerifyEmailScreen` finishes verifying a token
- **THEN** the heading updates from `"Verificando..."` to `"E-mail verificado"` on success or `"Falha na verificação"` on failure
