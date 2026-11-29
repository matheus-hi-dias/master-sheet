## 1. Package scaffold

- [ ] 1.1 Create `packages/api-client` with `package.json` (`@master-sheet/api-client`, private, `build`/`lint`/`check-types`/`test` scripts), `tsconfig.json` extending `@master-sheet/typescript-config`, and `src/index.ts`.
- [ ] 1.2 Declare `@master-sheet/contracts` as its only workspace dependency.
- [ ] 1.3 Add the package to the Dependabot configuration alongside the other shared packages.

## 2. Transport core

- [ ] 2.1 Define `TokenProvider` and `ApiError` in `packages/api-client/src/provider.ts` and `errors.ts`.
- [ ] 2.2 Implement the `fetch`-based request core with `AbortSignal` timeout, JSON body handling, `204` handling, and one post-refresh retry.
- [ ] 2.3 Implement the single error normalizer producing `{ status, message, codes, issues }`.
- [ ] 2.4 Implement the query-parameter builder used by list endpoints.
- [ ] 2.5 Add unit tests against a fake `TokenProvider` covering: bearer attachment, single refresh per concurrent 401 batch, retry-once semantics, 204, and error mapping.

## 3. Endpoint catalog

- [ ] 3.1 Implement `auth` endpoints: `login`, `register`, `refresh`, `logout`, `resendVerification`, `verifyEmail`, `me`.
- [ ] 3.2 Implement `templates` endpoints: `list` (full parameter set), `detail`, `create`, `update`, `fork`, `remove`.
- [ ] 3.3 Send `x-client-platform` from the provider on every request.
- [ ] 3.4 Confirm `scope` defaults to `'public'` and document it in the catalog.

## 4. Web migration

- [ ] 4.1 Implement `apps/web/src/lib/tokenProvider.ts` (in-memory access token, cookie refresh with `credentials: 'include'`, platform `web`).
- [ ] 4.2 Construct the shared client once and expose it to `useAuthStore` and feature services.
- [ ] 4.3 Replace `services/api.ts`, `lib/api.ts`, and `features/templates/services/templatesApi.ts` usages with the shared client.
- [ ] 4.4 Delete the three web transport files.
- [ ] 4.5 Verify the `scope=public` default against `templates.service.ts` and update the templates screens if needed.

## 5. Mobile migration

- [ ] 5.1 Implement `apps/mobile/lib/tokenProvider.ts` (refresh token in `expo-secure-store`, access token in memory, platform `mobile`).
- [ ] 5.2 Replace `services/api.ts` and the transport half of `services/templates.ts` with the shared client.
- [ ] 5.3 Rework `context/AuthContext.tsx` to store the refresh token, restore the session on bootstrap, and expose `refresh()`.
- [ ] 5.4 Remove the `axios` dependency from `apps/mobile/package.json`.
- [ ] 5.5 Update the login, verify-email, templates, and sheet screens to the new client surface.
- [ ] 5.6 Add an integration check that a mobile session survives access-token expiry through rotation.

## 6. Validation

- [ ] 6.1 Run `pnpm check-types`, `pnpm lint`, and `pnpm test` for both apps and the new package.
- [ ] 6.2 Run `pnpm verify:workspace` and `pnpm verify:instructions`; confirm the new package is covered by the shared-package rules.
- [ ] 6.3 Confirm `packages/api-client` imports no DOM, React Native, `expo-*`, or server-framework module.
- [ ] 6.4 Run `pnpm check:web-bundle` to confirm no React Native module entered the web bundle.
- [ ] 6.5 Run `openspec validate p4-typed-api-client --strict`.
