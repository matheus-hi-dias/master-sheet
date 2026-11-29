## Why

The transport layer is the axis that `shared-domain-packages` planned and never shipped. Today there are four files, two HTTP clients, and three different error normalizations:

```
  apps/web/src/services/api.ts                              86 lines   fetch + cookies
  apps/web/src/lib/api.ts                                   36 lines   fetch + Bearer
  apps/web/src/features/templates/services/templatesApi.ts  64 lines   fetchApi
  apps/mobile/services/api.ts                               54 lines   axios + SecureStore
  apps/mobile/services/templates.ts                         65 lines   axios wrappers
```

Three concrete consequences:

- **The web app has two authentication policies at once.** `useAuthStore` calls `api` from `services/api` (cookie-based, `credentials: 'include'`), while `templatesApi` calls `fetchApi` from `lib/api` (Bearer from the store). The same app speaks two dialects to the same server.
- **The endpoint catalogs have diverged.** `ListTemplatesParams` supports `tags` and `isPublic` on web and not on mobile; `scope` defaults to `undefined` on web and `'public'` on mobile; `forkTemplate` and `deleteTemplate` exist only on web. The same `GET /templates` returns different result sets per platform, and mobile cannot filter by tag because the transport does not expose the parameter.
- **Mobile violates the existing authentication specification.** `openspec/specs/authentication` requires the refresh token in `expo-secure-store` and session restoration on bootstrap. Mobile stores the _access_ token there instead, decodes `exp` client-side, never calls `POST /auth/refresh`, and never sends `x-client-platform: mobile` — so the API issues a refresh cookie the client cannot read.

**Depends on:** `p1-fix-agent-context`, `p2-shared-domain-rules`. **Blocks:** `p5`.

## What Changes

- Introduce `packages/api-client` (`@master-sheet/api-client`) containing the transport core, the endpoint catalog, query-parameter construction, and error normalization.
- Define an injectable `TokenProvider` contract so the transport carries one implementation while each platform supplies its own token model.
- Web provider: access token in memory, refresh via the HttpOnly cookie with `credentials: 'include'`, `x-client-platform: web`.
- Mobile provider: refresh token in `expo-secure-store`, access token in memory, explicit `POST /auth/refresh` on 401 with `x-client-platform: mobile`, session restored on bootstrap.
- Unify the endpoint catalog: one `ListTemplatesParams` supporting `tags`, `isPublic`, `search`, `system`, `scope`, `page`, and `limit`, with a single documented default for `scope`; `fork` and `delete` available to both clients.
- Replace `axios` in mobile with the shared transport so both platforms share one HTTP implementation.
- **BREAKING** (internal): all four transport files are removed; imports move to `@master-sheet/api-client`.

## Workspace Impact

| concern introduced                                                    | owning workspace            | notes                                                   |
| :-------------------------------------------------------------------- | :-------------------------- | :------------------------------------------------------ |
| endpoint catalog, transport core, error normalization, query building | `packages/api-client` (new) | consumed by web and mobile; depends only on `contracts` |
| `TokenProvider` contract                                              | `packages/api-client`       | platform models are implementations, not forks          |
| token storage and refresh strategy                                    | each application            | cookie vs `expo-secure-store`; never shared             |
| base URL and environment variable                                     | each application            | injected into the client factory                        |
| auth state container (Zustand vs Context)                             | each application            | not shared; only the transport contract is              |

`packages/api-client` depends on `@master-sheet/contracts` only. It must not import React, React Native, the DOM, `expo-*`, or a server framework; the platform-specific pieces arrive through the injected provider.

## Capabilities

### New Capabilities

<!-- None. -->

### Modified Capabilities

- `authentication`: adds the requirement that both clients implement the declared per-platform token model through the shared transport contract.
- `shared-domain-contracts`: adds the requirement that the typed transport layer is implemented once and shared.

## Impact

- New package: `packages/api-client` (transport, endpoints, errors, provider contract).
- `apps/web`: `services/api.ts`, `lib/api.ts`, and `features/templates/services/templatesApi.ts` replaced by a provider plus `@master-sheet/api-client`; `store/useAuthStore.ts` rewired to the shared refresh flow.
- `apps/mobile`: `services/api.ts` and the transport half of `services/templates.ts` replaced; `context/AuthContext.tsx` gains refresh-token storage, rotation, and bootstrap restore; `axios` dependency removed.
- Tooling: `pnpm-workspace` already covers `packages/*`; `verify:workspace` needs `packages/api-client` in its shared-package list (generalized in `p5`).
- Risk: the mobile session model changes from "expires and logs out" to "rotates silently". This is the specified behaviour but it is a user-visible change and needs an end-to-end check against the real refresh endpoint.
