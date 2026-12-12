## Context

The server already implements the full per-platform token model: `auth.controller.ts` reads `x-client-platform`, sets an HttpOnly refresh cookie for web, and accepts a refresh token in the body for mobile. The clients never met it halfway.

```
  web   services/api.ts   fetch, credentials:'include', no platform header  → defaults to web  ✓
        lib/api.ts        fetch, Bearer from store, no refresh             → parallel transport
  mobile services/api.ts  axios, SecureStore holds the ACCESS token        → never refreshes
        services/templates.ts  axios wrappers, no tags/isPublic filters
```

So the work is less "invent an architecture" and more "stop having four".

## Goals / Non-Goals

**Goals:**

- One transport implementation, one endpoint catalog, one error shape.
- One `TokenProvider` contract with two implementations that differ only in storage and delivery.
- Structural parity of list parameters between clients.
- Mobile finally implements the declared refresh rotation.

**Non-Goals:**

- Changing the API's auth endpoints or token semantics.
- Sharing the auth state container (Zustand on web, React Context on mobile).
- Sharing React Query configuration or cache keys.
- Introducing generated API types from Swagger. The catalog is hand-written against the shared envelopes.
- Offline queueing or request retry policy beyond a single post-refresh retry.

## Decisions

### D1 — `TokenProvider` is the seam, and it is injected, not detected

```ts
interface TokenProvider {
  readonly platform: 'web' | 'mobile';
  getAccessToken(): string | null;
  setSession(session: AuthSessionResponse): void;
  clearSession(): void;
  /** Returns true when a fresh access token is available. */
  refresh(): Promise<boolean>;
}
```

The transport calls `refresh()` at most once per failed batch and retries. It never reads a cookie, never touches `SecureStore`, never imports `expo-*`. Each app supplies its own provider at client construction.

Rejected: platform detection inside the package (`Platform.OS`, `typeof window`). It would make the package environment-aware and force every consumer to bundle both branches.

### D2 — `fetch` on both platforms; `axios` is removed

React Native ships `fetch`. Keeping `axios` for mobile means two request pipelines, two error shapes, and an interceptor model that hides the token seam. The shared core uses `fetch` with an `AbortSignal`, so the same code path runs everywhere.

Consequence: mobile loses axios interceptors and must express header attachment explicitly — which is the point.

### D3 — Refresh delivery differs; refresh _semantics_ do not

```
  web     POST /auth/refresh   credentials: 'include'    → server rotates the cookie
  mobile  POST /auth/refresh   { refreshToken }          → server returns the next token
```

Both rotate, both are single-use, both retry the failed request once. The difference is confined to the provider and to the request shape, which the transport parameterizes.

### D4 — One error shape

```ts
interface ApiError {
  status: number;
  message: string; // server text, for logs and fallbacks
  codes: IssueCode[]; // stable, for user-facing resolution
  issues: ValidationIssue[];
}
```

Both current normalizers are folded into this. Clients resolve display text from `codes` through the catalogs introduced in `p2`.

### D5 — One `ListTemplatesParams`, one `scope` default

`tags`, `isPublic`, `search`, `system`, `scope`, `page`, `limit` are all supported on both platforms. `scope` defaults to `'public'` explicitly, which matches today's mobile behaviour and the server's intent for an unauthenticated browse; web's implicit `undefined` becomes explicit.

This is a behaviour change for web: the default request now sends `scope=public`. Verified against `templates.service.ts` before merging.

### D6 — Base URL and environment stay app-local

The client factory takes `{ baseUrl, tokenProvider }`. Web resolves `import.meta.env.VITE_API_URL`, mobile resolves `process.env.EXPO_PUBLIC_API_URL` with its emulator default. The _contract_ is documented in `README.md`; the values are not shared, because they legitimately differ.

### D7 — Migration order: package, web, mobile, delete

Build the package and its tests against a fake `TokenProvider` first. Migrate web (which already has the cookie model and can prove the contract). Then migrate mobile (which changes behaviour and needs the e2e check). Delete the four old files only after both consumers are green.

## Risks / Trade-offs

- **Risk: mobile session behaviour changes.** Sessions will now outlive access-token expiry via rotation. This is what the spec requires, but it is user-visible; the e2e check against a real refresh endpoint is a gate, not a nice-to-have.
- **Risk: the web `scope` default changes query results.** Mitigation: verify against `templates.service.ts` semantics and add a test for the default before migrating the screens.
- **Risk: dropping `axios` removes conveniences (interceptors, timeouts).** Mitigation: the shared core provides explicit timeout via `AbortSignal` and one retry policy; anything more is out of scope.
- **Risk: the new package grows into an app framework.** Mitigation: it depends only on `contracts`, exposes no hooks, no cache, no state, and its public surface is the catalog plus the error type plus the provider interface.
- **Trade-off: two providers to maintain.** Accepted — that is the cost of decision (a), and it is strictly smaller than two transports.
