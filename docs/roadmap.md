# Master-Sheet Roadmap

This document is the canonical execution queue and dependency map for Master-Sheet. Changes under `openspec/changes/` use descriptive kebab-case slugs, while sequencing, audit findings, open brainstorming decisions, and cross-change dependencies live here.

For current system contracts, see [`openspec/specs/`](../openspec/specs/) and [`docs/api/contracts.md`](api/contracts.md).

## How to Run in Antigravity

Execute the queue sequentially using [`.agent/workflows/opsx-roadmap-runner.md`](../.agent/workflows/opsx-roadmap-runner.md) (recommended with `/goal` in Antigravity for continuous multi-step execution):

- **Branching, PR & Release Flow:**
  - Never commit or push directly to `develop` or `main`. Every item runs on a dedicated `<type>/<kebab-case-slug>` branch (`fix/`, `feat/`, `ref/`, `chore/`, `docs/`) created from the latest `develop`.
  - Each finished item opens a Pull Request explicitly targeting `develop` (`--base develop` / `base: "develop"`, since `main` is the repository default branch). Merging into `develop` is authorized **only** after both local agent checks and all GitHub Actions CI checks (`.github/workflows/ci.yml`) pass.
  - Production releases from `develop` to `main` happen via a dedicated release Pull Request (`develop` -> `main`) — either **per module** (when a single module such as Model Builder accumulates enough cohesive new code/value) or as a **multi-module batch** (grouping smaller changes across modules) — and must pass all GitHub CI checks before merging with a **merge commit** (preserving shared history and keeping `develop`). Merging into `main` requires explicit user authorization (agents must not merge into `main` autonomously).
- **Status Legend:**
  - `done` — Implemented, verified against `pnpm verify:invariants` + tests + `openspec validate --strict`, synced into `openspec/specs/`, and archived under `openspec/changes/archive/`.
  - `in-progress` — Active OpenSpec change currently being applied.
  - `queued` — Scope and technical direction are settled; ready for autonomous OpenSpec `propose` -> `apply` -> `verify` -> `archive` execution.
  - `needs-brainstorming` — Product/architecture decisions remain open; stop autonomous execution and run `superpowers:brainstorming` with the user before generating OpenSpec artifacts (record decisions here, never in `docs/superpowers/`).

## Current Baseline (Delivered)

- **Auth & Security (`authentication`, `api-rate-limiting`):** JWT access/refresh rotation, HttpOnly cookie (web) + SecureStore (mobile), email verification, password reset, login lockout, and consolidated single-`default` API rate limiting (`fix-api-rate-limiting`, merged in PR #12, archived `2026-12-11`).
- **Templates (`template-management`, `template-schema-engine`, `web-template-builder`, `mobile-template-builder`, `official-system-templates`, archived `2026-12-11`):** `TemplatesModule` on the API, Web Template Hub & two-pane visual builder, Mobile Template Gallery & creator-lite builder (including multi-tab interactive preview in `apps/mobile/components/builder/PreviewModal.tsx`), canonical JSON official templates in `public/templates/` (`dnd5e`, `vampire_v5`, `tormenta20`, `coc7e`), automated structure/defaults/formula validation in `packages/sheet-engine`, and idempotent Prisma seed (`pnpm --filter @master-sheet/api db:seed`).
- **Sheets API & Client Catalog (`sheets-module`, archived `2026-11-29`):** `SheetsModule` (`POST /sheets`, `GET /sheets`, `GET /sheets/:id`, `PATCH /sheets/:id` with PostgreSQL JSONB merge semantics, `DELETE /sheets/:id`), `SheetOwnerGuard`, typed `apiClient.sheets` catalog, and Mobile consumption (`openspec/specs/sheet-management/spec.md`).
- **Dual-Scope Tag Management (`tag-management`, archived `2026-11-29`, PR #10):** `TagsModule`, Prisma `connectOrCreate` with `.toLowerCase().trim()` normalization, global read-only `Template` tags vs private user-scoped `Sheet` tags, and Web/Mobile tag UIs (`openspec/specs/tag-management/spec.md`).
- **Web Dashboard & Sheet Editor (`web-sheet-editor`, archived `2026-11-29`, PR #11):** `FichasPage` (`apps/web/src/features/dashboard/pages/Dashboard.tsx`) connected to `GET /sheets`, plus `SheetEditorPage`, `DynamicFormMapper`, autosave, and `DiceOverlayModal` (`openspec/specs/web-sheet-editor/spec.md`).
- **Web UI Layering, Builder & Sheet Editor (`fix-web-ui-layering-and-interactions`, archived `2026-12-11`):** Fixed visual stacking contexts (`BuilderHeader`, `TemplateCard`, `SheetCard`, `TemplatesHub`, `Dashboard`, modals/drawers at `z-[200]` with `Escape`, `.animate-dice-in`, `JsonModal` scroll, `Input` tooltip/Login overflow), responsive sheet grids + wrapping `DotTracker` + `BottomNav` theme/logout controls, controlled `RepeaterField` with shared `@master-sheet/contracts` repeater helpers, non-`<label>` button groups, `useSheetEditor` saving indicator + flush/ID isolation, `StructureCanvas`/`ChildEditor`/`TemplateBuilder` draft lifecycle fixes, `TagAutocomplete` `relatedTarget` containment, and public email verification routing with auth bootstrap gating.
- **Mobile Runtime, Editor & Builder (`fix-mobile-runtime-and-editor-bugs`, archived `2026-12-11`):** Hardened native `<Tag>` multi-node/numeric child wrapping, removed double tab headers, offset builder toasts by top safe-area insets, implemented non-clobbering 500ms debounced sheet autosave with unmount flush and fixed `NumberStepper`/`maxLength`/`SheetTagsModal`, fixed `BottomSheetModal` keyboard avoidance and `FieldInspectorSheet` (`SelectConfig`, shared `parseNumericInput`, blur-committed `ID interno`, full-structure child ID dedup), cleared React Query caches on logout/session loss, updated `verify-email` headings, and added infinite pagination + shared `InfiniteFlatList`/`ErrorRetryView`/`SheetTextInput` components.
- **API & Engine Hardening (`fix-api-and-engine-hardening`, archived `2026-12-11`):** Added `MAX_DOTS` (100), non-empty `select.options`/`repeater.itemSchema`, bounded `defaultFieldValue`, `collectTopLevelFields`, formula function arity validation, top-level repeater isolation + recursive repeater `stripFormulaKeys`, and integer `dots` validation; hardened `LoginDto` lockout pass-through, atomic `$transaction` refresh rotation and password reset revocation, safe cookie decoding & full `clearCookie` attributes, `MailService` `from`/verify/reset links, single `ConfigModule` Joi validation, shared `PrismaModule` + `OnModuleDestroy`, `@IsTrimmedName()` on `CreateTemplateDto.name`, UUID validation before sheet queries, and in-transaction orphan tag sweeps.
- **Offline Resilience & Sync (`offline-sync`, archived `2026-12-12`):** Shared offline mutation queue, payload coalescing, deterministic backoff/retry, and injectable storage/connectivity engine in `@master-sheet/api-client`, wired to `localStorage` + browser events on Web (`WebSyncStatusBanner`, `Na fila (offline)`) and `AsyncStorage` + `NetInfo` on Mobile (`MobileSyncStatusBanner`), with immediate `4xx`/conflict rollback, manual retry, and queue clearing on logout/session loss.
- **Mobile Builder Parity (`mobile-builder-parity`, archived `2026-12-12`):** Hoisted `parseTemplateStructure` + index-based `reorderTabs`/`reorderSections`/`reorderFields` into `@master-sheet/sheet-engine` (removing `apps/web`'s local duplicate) and `formatValidationIssues` into `@master-sheet/contracts`; added `react-native-gesture-handler` drag-and-drop reordering (`DraggableBuilderList` with chevron fallback) and `MobileJsonModal` raw JSON export/import on Mobile.
- **Shared Packages:** `@master-sheet/contracts`, `@master-sheet/sheet-engine` (formula parser/evaluator, dependency graph, structure editor, validation), `@master-sheet/design-tokens`, `@master-sheet/ui`, and `@master-sheet/api-client`.
- **Toolchain, Versioning & Guardrails:** Turborepo + `pnpm` workspace boundaries, Node 22+ CI/engine alignment, export-overlap checks, `BottomSheetModal` mobile deduplication + code-duplication baselines, instruction-layer checks (including anti-`docs/superpowers/` enforcement), design-system drift checks, unified `0.1.0` `release-please` setup, and clean Mobile Jest exit (`fix-workspace-guardrails-and-test-exit`, archived `2026-12-11`).

## Execution Queue

| Order | Change Slug                              | Branch                                    | Phase   | Status                | Depends On                                                                   | Summary                                                                                                                                                                                                      |
| :---- | :--------------------------------------- | :---------------------------------------- | :------ | :-------------------- | :--------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0.1` | `fix-workspace-guardrails-and-test-exit` | `feat/sheets-module` (PR #9 -> `develop`) | Phase 0 | `done`                | —                                                                            | Fix PR #9 CI Node version (`expo@58.1.1` requires Node `>=22.13.0`), failing `check:duplication` clone (`2072080e587b`), Mobile Jest open-handle hang on exit, and `EmailVerified` render-body `console.log` |
| `0.2` | `fix-web-ui-layering-and-interactions`   | `fix/web-ui-layering-and-interactions`    | Phase 0 | `done`                | `fix-workspace-guardrails-and-test-exit`                                     | Fix user-reported visual layering bugs (`BuilderHeader` `overflow-hidden` clipping tags, `TemplateCard` `z-20` over filter dropdown) + all audited Web UI/builder/editor/auth bugs                           |
| `0.3` | `fix-mobile-runtime-and-editor-bugs`     | `fix/mobile-runtime-and-editor-bugs`      | Phase 0 | `done`                | `fix-workspace-guardrails-and-test-exit`                                     | Fix native `<Tag>` crash, double tab headers, toast behind notch, mobile sheet autosave race, and builder/filter/cache bugs                                                                                  |
| `0.4` | `fix-api-and-engine-hardening`           | `fix/api-and-engine-hardening`            | Phase 0 | `done`                | `fix-workspace-guardrails-and-test-exit`                                     | Fix `sheet-engine`/`contracts` repeater & default/validation defects + `apps/api` auth/mail/startup/Prisma/DTO security & correctness bugs                                                                   |
| `1.1` | `official-system-templates`              | `feat/official-system-templates`          | Phase 1 | `done`                | `fix-api-and-engine-hardening`                                               | Canonical default system templates in `public/templates/` (`dnd5e`, `vampire_v5`, `tormenta20`, `coc7e`), automated structure validation, and idempotent official seed                                       |
| `1.2` | `offline-sync`                           | `feat/offline-sync`                       | Phase 1 | `done`                | `fix-web-ui-layering-and-interactions`, `fix-mobile-runtime-and-editor-bugs` | Offline mutation queue, retry policies, and sync/conflict UX across Web & Mobile                                                                                                                             |
| `1.3` | `mobile-builder-parity`                  | `feat/mobile-builder-parity`              | Phase 1 | `done`                | `fix-mobile-runtime-and-editor-bugs`                                         | Remaining desktop builder parity on Mobile (drag-and-drop field/section reordering, raw JSON import/export)                                                                                                  |
| `2.1` | `dice-rolling-system`                    | `feat/dice-rolling-system`                | Phase 2 | `needs-brainstorming` | `fix-api-and-engine-hardening`                                               | Integrated dice expression engine + manual roll input with provenance/audit metadata across API, Web, and Mobile                                                                                             |
| `3.1` | `campaigns-and-gm-access`                | `feat/campaigns-and-gm-access`            | Phase 3 | `needs-brainstorming` | `fix-api-and-engine-hardening`                                               | Campaigns, GM/Player roles, invitations, linking player sheets to campaigns, and campaign-aware RBAC beyond strict `OwnerGuard`                                                                              |
| `4.1` | `bestiary-module`                        | `feat/bestiary-module`                    | Phase 4 | `needs-brainstorming` | `campaigns-and-gm-access`                                                    | Bestiary monsters/NPC library, reusable stat blocks, and spawning independent encounter instances                                                                                                            |
| `5.1` | `battles-module`                         | `feat/battles-module`                     | Phase 5 | `needs-brainstorming` | `campaigns-and-gm-access`, `bestiary-module`, `dice-rolling-system`          | Encounter tracker uniting campaign player sheets + bestiary instances, initiative/turn order, HP/resources/conditions, and linked rolls                                                                      |
| `6.1` | `battle-history`                         | `feat/battle-history`                     | Phase 6 | `needs-brainstorming` | `battles-module`, `dice-rolling-system`                                      | Immutable battle timeline, roll audit history (system vs manual), snapshots, and post-battle summaries                                                                                                       |

---

## Phase 0 — Bug Audit Remediation (Stabilization)

Verified findings from codebase + invariant + test-suite audit (baseline branch `feat/sheets-module`, HEAD `2415d3d`).

### `0.1` Workspace Guardrails & Test Exit Hygiene (`fix-workspace-guardrails-and-test-exit`)

- **Branch note:** Executes on the currently open `feat/sheets-module` (PR #9) to unblock and merge PR #9 into `develop`; all subsequent items (`0.2` onward) branch cleanly from updated `develop`.
- **PR #9 CI Node engine mismatch:** `.github/actions/setup/action.yml:8` defaults to `node-version: '20'` (and `package.json` `engines.node` says `^20.19.0 || >=22.12.0`), causing all 7 GitHub Actions CI jobs to fail on `pnpm install --frozen-lockfile` with `ERR_PNPM_UNSUPPORTED_ENGINE` because `apps/mobile` (`expo@58.1.1`) requires Node `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`.
- **Unbaselined code duplication breaking `pnpm verify:invariants`:** `pnpm check:duplication` fails on clone `2072080e587b` (`apps/mobile/components/builder/FieldInspectorSheet.tsx` <-> `apps/mobile/components/TemplateFilterMenu.tsx`, 8 lines / 44 tokens). Extract the duplicated mobile component/pattern into a shared helper/component instead of baselining.
- **Mobile Jest fails to exit cleanly:** `apps/mobile` passes 7 suites / 30 tests but reports `Jest did not exit one second after the test run has completed` due to open timers in `@tanstack/query-core` `notifyManager` / `VirtualizedList` (`__tests__/template-filter-menu.test.tsx`, `__tests__/tag-picker-input.test.tsx`). Clean up QueryClient timers / fake timers in mobile tests so `pnpm test` exits promptly.
- **Render-body side effect in `EmailVerified`:** `apps/web/src/features/auth/pages/EmailVerified.tsx:21` calls `console.log('analytics:event', ...)` directly in the render body (logging repeatedly on every re-render/keystroke during tests). Move into an effect or remove.

### `0.2` Web UI Layering, Layout & Interaction Bugs (`fix-web-ui-layering-and-interactions`)

**User-reported visual layering bugs:**

- **Builder tag dropdown clipped above live preview:** `apps/web/src/features/builder/components/BuilderHeader.tsx:38,127-132` sets `overflow-hidden` on `<header>`, clipping `TagAutocomplete`'s `absolute z-20` dropdown (`apps/web/src/components/ui/TagAutocomplete.tsx:95`) inside the header container so suggestions cannot overflow above `StructureCanvas` / `BuilderPreview`.
- **Card action buttons paint over filter tag dropdown:** `apps/web/src/features/templates/components/TemplateCard.tsx:40,54,60` renders Fork/Edit/Delete buttons with `z-20` without an isolated stacking context on the card or filter bar. Because the grid (`apps/web/src/features/templates/pages/TemplatesHub.tsx:210`) comes after the filter bar (`TemplatesHub.tsx:165,195`) in DOM order, `TemplateCard` buttons bleed through and render above `TagAutocomplete`'s `z-20` popover. (Audit `SheetCard` / `Dashboard` filter bars under the same stacking-layer discipline as well.)

**Additional verified Web visual/layout bugs:**

- **Drawers & modals trapped beneath navigation chrome:** `apps/web/src/features/templates/components/TemplateDetailDrawer.tsx:72` and `apps/web/src/features/sheets/components/DiceOverlayModal.tsx:35` use `z-50`, while `apps/web/src/components/layout/Sidebar.tsx:54` and `apps/web/src/components/layout/BottomNav.tsx:21` use `z-[100]` (contrast with `JsonModal.tsx:71` at `z-[200]`).
- **Quick Roll banner offset bug:** `apps/web/src/index.css:29-43` (`.animate-dice-in`) ends at `transform: translate(-50%, -50%) scale(1)` with `forwards`, shifting the in-flow result card in `DiceOverlayModal.tsx:60` 50% up and left over the modal header.
- **`JsonModal` footer clipped on short viewports:** `apps/web/src/features/builder/components/JsonModal.tsx:70-76,112` lacks `overflow-y-auto` / `max-h` + flex scroll around the `rows={18}` textarea, pushing footer action buttons off-screen on short or mobile viewports.
- **Password tooltip clipped on narrow viewports:** `apps/web/src/components/ui/Input.tsx:36` (`w-64 left-1/2 -translate-x-1/2`) extends past the left viewport edge inside `apps/web/src/features/auth/pages/Login.tsx:77,130-137` (`overflow-hidden`).
- **Mobile web responsiveness & missing controls:**
  - `apps/web/src/features/sheets/components/DynamicFormMapper.tsx:89-94` forces `repeat(${columns}, minmax(0, 1fr))` unconditionally at mobile widths; `packages/ui/src/dot-tracker/dot-tracker.web.tsx:17,33` lacks `flex-wrap` and `shrink-0`.
  - `Sidebar.tsx:54,101-116` is `hidden lg:flex`, and `BottomNav.tsx:21-38` omits Logout and Theme Toggle controls, leaving `< 1024px` users unable to log out or switch themes.

**Verified Web functional, state & auth bugs:**

- **Infinite re-render loop + phantom row on `repeater` fields:** `apps/web/src/features/sheets/components/FieldInput.tsx:116-121` passes an inline `onItemsChange` callback to `RepeaterField.tsx:132-140`, whose `useEffect([items, onItemsChange])` calls RHF `setValue` -> triggers `form.watch()` in `DynamicFormMapper.tsx:38` -> infinite update loop. Additionally, `RepeaterField.tsx:132-136` fabricates `[buildItemDefaults(field.itemSchema)]` when `initialItems` is `[]`, creating a phantom row on mount/tab switch.
- **Label wrapping triggers `repeater` delete / `dots` toggle:** `FieldInput.tsx:142-157` wraps every field in `<label>`, causing clicks on the field title/whitespace to activate the first labelable descendant button (`Remove item 1` in `RepeaterField.tsx:163-170`, `Dot 1` in `dot-tracker.web.tsx:26-38`).
- **`StructureCanvas` builder interactions:**
  - `apps/web/src/features/builder/components/StructureCanvas.tsx:276-291`: Add-field `<select>` hardcodes `value="text"` matching the `'text'` option, making it impossible to add `text` fields.
  - `StructureCanvas.tsx:168-222` + `apps/web/src/features/builder/hooks/useBuilder.ts:189-223`: Unselected section title/columns/move/remove controls mutate `selection.sectionId` instead of `section.id`, and title `<input>` omits `onFocus` selection.
  - `StructureCanvas.tsx:105-143,228-272`: Tab/field action buttons omit `e.stopPropagation()`, bubbling into `selectTab` / `selectField` and restoring deleted IDs or resetting active selection.
  - `apps/web/src/features/builder/components/FieldConfigForm.tsx:262-265,457-486`: `ChildEditor` omits Label/ID inputs and passes only `children` IDs instead of `collectAllIds(draft.structure)` to `createField`, causing unfixable `DUPLICATE_FIELD_ID` errors.
- **`TemplateBuilder` draft lifecycle & save bugs (`apps/web/src/features/builder/pages/TemplateBuilder.tsx:31-51,87-131`, `useBuilder.ts:110-112`):**
  - Window focus refetch on `detailQuery` unconditionally calls `builder.load(...)` and wipes unsaved edits.
  - Navigating from Edit (`/templates/builder/:id`) to Create (`/templates/builder`) leaves the old template loaded in the draft.
  - `handleImport` does not reconcile selection or sync `draft.system`.
  - Clearing tags/description sends `undefined`, leaving previous values on the server; `saveMutation.onSuccess` does not invalidate `['templates']` or `['template', id]`.
  - `shapeKey` omits field types, checkbox `defaultValue`, and repeater `itemSchema`, causing stale `BuilderPreview` state.
- **`SheetEditorPage` / `useSheetEditor` / `RepeaterField` input bugs (`apps/web/src/features/sheets/hooks/useSheetEditor.ts:72-85,118-124,194-200`, `RepeaterField.tsx:56-57`):**
  - `saveStatus` reports `'saved'` (`"Salvo"`) during the 500ms debounce window; navigating away before 500ms cancels `pendingTimerRef` and silently drops changes.
  - Switching sheet `:id` without unmounting leaks `characterOverride`, `editedValues`, errors, and pending timers across sheets.
  - `RepeaterField` number input uses `e.target.valueAsNumber || 0`, preventing clearing `0` or typing negative numbers.
- **`TagAutocomplete` (`TagAutocomplete.tsx:67-80,95-113`):** `onBlur` 150ms timeout has no cleanup on re-focus/unmount, dropdown lacks `onMouseDown={(e) => e.preventDefault()}` (closing during scrollbar drag/slow clicks), and `Escape` / guarded `Enter` handling is missing.
- **Navigation, Pagination, Modals & Email Verification:**
  - `TemplatesHub.tsx:47-49,103-113,212-221`: `tab` state does not sync with `searchParams` changes, card action buttons lack pending `disabled` states, and deleting the last item on `page > 1` leaves users stranded on an empty page when `PaginationControls` hides (`PaginationControls.tsx:21`).
  - `TemplateDetailDrawer.tsx`, `DiceOverlayModal.tsx`, and `JsonModal.tsx` ignore `Escape` key closing.
  - `apps/web/src/App.tsx:29-40,94-97,114-132` & `apps/web/src/store/useAuthStore.ts:23,37-39`: `/email-verify`, `/verify-email`, and `/email-verified` are wrongly gated behind `ProtectedRoute`, and `ProtectedRoute` redirects to `/login` before `bootstrap()` resolves (breaking deep links and email verification links).
  - `apps/web/src/features/auth/pages/EmailVerify.tsx:19-25,64-70`: Unstyled `btn btn-primary` button and double auto-submission under React `<StrictMode>` (`main.tsx:7`).
  - `apps/web/src/features/auth/pages/EmailVerified.tsx:63`: Invalid `text-muted` utility class instead of `text-text-muted`.
  - `apps/web/src/hooks/useTagFilterState.ts:34-36`: `clearTags` skips calling `onChange?.()`.

### `0.3` Mobile Runtime, Layering & Editor Bugs (`fix-mobile-runtime-and-editor-bugs`)

- **[CRITICAL] Native `<Tag>` crash on multi-node JSX:** `packages/ui/src/tag/tag.native.tsx:52-67` only wraps `children` in `<Text>` when `typeof children === 'string'`. Callers passing JSX arrays (`apps/mobile/components/TagPickerInput.tsx:90-97` `{tag} ×`, `apps/mobile/components/sheet/SheetTagsModal.tsx:132-139,151-156` `+ {suggestion.name}`) crash React Native with `Text strings must be rendered within a <Text> component`.
- **Duplicate tab headers + double top safe area:** `apps/mobile/app/(tabs)/_layout.tsx:32` enables `headerShown` via `apps/mobile/components/useClientOnlyValue.ts:2-4` while `(tabs)/index.tsx:77-86`, `templates.tsx:207-219`, and `profile.tsx:31-40` render custom headers inside `<SafeAreaView edges={['top']}>`.
- **Builder `Toast` clipped behind notch/status bar:** `apps/mobile/app/builder.tsx:212,337` renders `apps/mobile/components/builder/Toast.tsx:45-49` (`absolute top-4`) inside `<SafeAreaView edges={['top']}>`, ignoring `paddingTop`.
- **Mobile Sheet Editor zero-debounce autosave & typing clobber:** `apps/mobile/app/sheets/[id].tsx:109-123,132-174,197-217` fires `PATCH /sheets/:id` on every keystroke (violating `openspec/specs/sheet-engine/spec.md:55-63`) and `useEffect([sheet])` resets `localData` on mutation cache updates, clobbering fast typing.
- **`NumberStepper` disabled-state & delta bugs:** `apps/mobile/components/sheet/NumberStepper.tsx:32-41` uses tautological `clamped(...) >= min` / `<= max` comparisons and adds `delta` to raw `value || 0` instead of clamped `current`.
- **Creator-Lite `FieldInspectorSheet` bugs (`apps/mobile/components/builder/FieldInspectorSheet.tsx`):**
  - Lines `652-664`: `ChildConfig` for `select` inside a `repeater` passes a no-op `setNewOption={() => undefined}`, making it impossible to add options.
  - Lines `103-107`: `NumberField` converts `"-"` / `"."` via `Number(text)` to `NaN` mid-typing.
  - Lines `307-314` + `apps/mobile/hooks/useBuilder.ts:180-182` + `packages/sheet-engine/src/structure-editor.ts:31-44`: `ID interno` runs `slugify` on every keystroke, stripping trailing underscores and snapping empty edits back.
  - Lines `189-194`: Modal lacks `KeyboardAvoidingView`.
- **Mobile cache isolation, invalidation & tag modal reset:**
  - `apps/mobile/context/AuthContext.tsx:87-99`: `logout()` does not call `queryClient.clear()`.
  - `apps/mobile/app/(tabs)/templates.tsx:98-119` & `apps/mobile/app/builder.tsx:157-197`: Missing invalidation for `['mobile-sheets']`, `['mobile-templates']`, and `['tags', 'template']`.
  - `apps/mobile/app/sheets/[id].tsx:453` + `apps/mobile/components/sheet/SheetTagsModal.tsx:42-47`: Unstable inline `tags` array resets `draftTags` and `input` on parent re-render.
- **Mobile Builder & List UX gaps:**
  - `apps/mobile/app/builder.tsx:81-94,157-176,262`: Load failure leaves `editingId` set with blank draft (overwrite risk), clearing `description` sends `undefined`, blank template names are allowed, and `key={error}` collides on duplicate error strings.
  - `apps/mobile/app/(tabs)/templates.tsx:312-325` & `index.tsx:92-105`: Error states have no `ScrollView`/`RefreshControl` or Retry button; `index.tsx:25-35` has no pagination beyond 20 sheets.
  - `apps/mobile/components/TagFilterBar.tsx:20-65`: Selected tags absent from the 50-tag `availableTags` response cannot be deselected.
  - `apps/mobile/components/sheet/FieldInput.tsx:49-61` & `RepeaterList.tsx:59-80`: Missing `maxLength` enforcement on `textarea` and repeater text inputs.
  - Minor bugs: `TemplatePreviewBottomSheet.tsx:142` (`key={label}` collision), `apps/mobile/app/auth/verify-email.tsx:39-41` (title stays `"Verificando..."` after completion).

### `0.4` API & Shared Engine/Contracts Hardening (`fix-api-and-engine-hardening`)

**Shared packages (`packages/sheet-engine`, `packages/contracts`):**

- **Repeater sub-fields leak into top-level formulas, stripping & dice roller (`packages/sheet-engine/src/formula.ts:558-634`):** `computeStructureFormulas` and `collectRollableAttributes` iterate `collectFields(structure)` (including repeater `itemSchema` children), while `stripFormulaKeys` only strips top-level keys.
- **Formula parser ignores function arity (`packages/sheet-engine/src/formula.ts:283-310`):** `Parser.parseFunctionCall` accepts 0 or excessive arguments for `floor`, `ceil`, `round`, `abs`, `min`, `max` without validation errors.
- **Schema & default-value mismatches (`packages/contracts/src/defaults.ts:5-6,14-15`, `packages/contracts/src/template.ts:76,85,126`, `packages/sheet-engine/src/validation.ts:283-331,383-391`):**
  - `defaultFieldValue` returns `0` even when `number.min > 0` and `''` when `select.options` is empty, causing `validateSheetData` to reject untouched defaults and block saving unrelated fields.
  - `dotsFieldSchema.maxDots` lacks `.int().min(1)` and a sane max bound (DoS risk in `DotTracker` + fractional `2.5` accepted by `validateFieldValue`).
  - `repeaterFieldSchema.itemSchema` and `selectFieldSchema.options` lack `.min(1)` (drifting from `openspec/specs/mobile-template-builder/spec.md:62`).

**Backend (`apps/api`):**

- **`LoginDto` bypasses account lockout (`apps/api/src/auth/dto/login.dto.ts:4-7`):** Inherits `@Matches(PASSWORD_POLICY_PATTERN)` from `RegisterDto`, returning HTTP 400 before `AuthService.login()` can increment `failedLoginAttempts` / trigger `lockoutUntil`.
- **Auth session & cookie security (`apps/api/src/auth/auth.service.ts:111,120,437-463,563-591`, `auth.controller.ts:185`):**
  - Non-atomic refresh token rotation (`validateRefreshToken` + `update` outside a transaction / conditional `updateMany` on `revoked: false`).
  - `confirmPasswordReset` does not revoke active `RefreshToken` rows or run inside `$transaction`.
  - Unguarded `decodeURIComponent` on `Cookie` header causes HTTP 500 on malformed percent-encoding.
  - Raw `process.env.NODE_ENV` in `auth.service.ts:120` (violating `AGENTS.md` and `authentication/spec.md:7`).
  - `clearCookie('master-sheet-refresh-token')` omits cookie path/sameSite/secure/httpOnly options.
- **Broken verification & reset emails (`apps/api/src/mail/mail.service.ts:59-110`):** Swapped `EMAIL_VERIFY_URL` / `EMAIL_VERIFY_REDIRECT_BASE` strips the verification path/token; `sendPasswordResetEmail` links to `POST`-only `/auth/password-reset/confirm`; `sendMail` omits `from` (`SMTP_FROM`).
- **Pre-bootstrap config & duplicate Prisma pool (`apps/api/src/main.ts:12-35`, `auth.module.ts:6,25`, `prisma.service.ts:9`):** `assertAuthConfig` runs before `ConfigModule.forRoot()`, breaking Joi defaults; `AuthModule` registers `PrismaService` directly instead of importing `PrismaModule` (creating a second DB pool); `PrismaService` reads raw `process.env.DATABASE_URL` and lacks `OnModuleDestroy`.
- **Templates & Sheets validation/transaction gaps (`create-template.dto.ts:19-21`, `sheets.controller.ts:63-85`, `sheets.service.ts:254,275,324-326`):** `CreateTemplateDto.name` omits `@IsNotEmpty()`; `GET/PATCH /sheets/:id` omit `ParseUUIDPipe` (and `SheetOwnerGuard` runs before `ParseUUIDPipe` on `DELETE`); `SheetsService.update` discards validated output and sweeps orphan tags outside `$transaction`.

---

## Phase 1 — Remaining MVP Parity & Resilience

### `1.1` Official Default System Templates (`official-system-templates`)

**Depends on:** `fix-api-and-engine-hardening`

- **Canonical Template Assets (`public/templates/`):** Keep official system template definitions under `public/templates/` (`public/templates/dnd5e-template.json` already present; add default templates for `vampire_v5`, `tormenta20`, and `coc7e`).
- **Automated Validation:** Add an automated check/test validating every JSON file in `public/templates/` against `templateStructureSchema` (`@master-sheet/contracts`) and `validateTemplateStructure` (`@master-sheet/sheet-engine`).
- **Idempotent Seed (`apps/api`):** Add `apps/api/prisma/seed.ts` to upsert official templates (`isOfficial: true`, `isPublic: true`) from `public/templates/`.

### `1.2` Offline-First Resilience & Sync (`offline-sync`)

**Depends on:** `fix-web-ui-layering-and-interactions`, `fix-mobile-runtime-and-editor-bugs`

- **Queue & Retry (`packages/api-client`, `apps/web`, `apps/mobile`):** Add offline mutation queueing, local persistence, and deterministic retry/reconciliation policies beyond the current single post-refresh retry in `@master-sheet/api-client`.
- **UX:** Surface network/sync status indicators and conflict/rollback handling across Web and Mobile per [`docs/screens/offline.md`](screens/offline.md).

### `1.3` Mobile Builder Parity (`mobile-builder-parity`)

**Depends on:** `fix-mobile-runtime-and-editor-bugs`

- Bring remaining deferred desktop builder capabilities to `apps/mobile`: drag-and-drop field/section reordering and raw JSON import/export (multi-tab interactive preview is already delivered in `apps/mobile/components/builder/PreviewModal.tsx`).

---

## Future RPG Ecosystem Phases (Requires Brainstorming Before Proposing)

### `2.1` Integrated & Manual Dice Rolling System (`dice-rolling-system`)

**Status:** `needs-brainstorming` · **Depends on:** `fix-api-and-engine-hardening`

- **Goal:** Provide first-class dice rolling inside Master-Sheet (replacing the basic `rollD20()` stub in Web/Mobile) supporting system-agnostic dice expressions (`NdX + modifier`, advantage/disadvantage, exploding/keep-highest where needed), direct rolls from sheet attributes/formulas, and **manual roll entry** (allowing players/GMs using physical dice to log manual values with explicit provenance).
- **Expected Workspace Placement:**
  - `packages/contracts`: roll schemas, dice expression validation, roll provenance enum (`system` vs `manual`), result payloads.
  - `packages/sheet-engine`: dice expression parser/evaluator and sheet attribute binding.
  - `packages/api-client`, `apps/api`, `apps/web`, `apps/mobile`: roll persistence/history endpoint(s) and interactive roller + manual entry UI.
- **Open Decisions for Brainstorming:**
  1. Which dice syntax features are in v1 (standard `NdX+M`, keep/drop `kh`/`kl`, exploding, Vampire/pool successes, target numbers)?
  2. Are standalone rolls (outside battles) persisted in DB per sheet/user, or only campaign/battle rolls persisted while personal rolls stay ephemeral/local?
  3. How should manual rolls be visually distinguished and permission-controlled (e.g., player self-report badge `"Manual"` vs GM-only override)?

### `3.1` Campaigns & GM Sheet Access (`campaigns-and-gm-access`)

**Status:** `needs-brainstorming` · **Depends on:** `fix-api-and-engine-hardening`

- **Goal:** Enable a Game Master (Mestre) to create campaigns, invite players, and unite player character sheets inside a campaign, extending authorization beyond strict `userId == currentUser.userId` (`OwnerGuard`) so GMs can inspect and manage linked sheets according to campaign rules.
- **Impacted Capability Specs:** `authentication` (RBAC / resource guards), `sheet-management` (campaign association & shared access), plus new `campaign-management` spec.
- **Open Decisions for Brainstorming:**
  1. **Join flow:** Invite code/link vs direct invite by user email/handle, and does the player choose which existing sheet to attach or create one from a campaign-restricted template?
  2. **Sheet mutation permissions:** Can the GM edit any field on a player's sheet, only specific gameplay fields (HP, conditions, inventory), or read-only unless in battle? Can a player unlink/leave a campaign at any time (and what happens to historical battle records)?
  3. **Campaign visibility & limits:** Max campaigns/players per campaign, co-GMs vs single GM, and whether a sheet can belong to one active campaign at a time or multiple.

### `4.1` Bestiary Module (`bestiary-module`)

**Status:** `needs-brainstorming` · **Depends on:** `campaigns-and-gm-access`

- **Goal:** Allow GMs to create, organize, and reuse monster/NPC stat blocks in a bestiary library (compatible with the dynamic multi-system `Template` / `Sheet` architecture) and instantiate independent copies into encounters without mutating the source entry.
- **Expected Workspace Placement:** `packages/contracts` (bestiary entry schemas), `packages/sheet-engine` (validation/formulas reuse), `packages/api-client`, `apps/api` (`BestiaryModule` + Prisma models), `apps/web`, `apps/mobile`.
- **Open Decisions for Brainstorming:**
  1. **Stat-block representation:** Are bestiary creatures backed by `Template.structure` (making any RPG system's monster sheet work out of the box) or a specialized lightweight stat-block schema, or both?
  2. **Scope & sharing:** Are bestiary entries private to the GM, scoped to a Campaign, or also shareable publicly/forkable like `Template` (`isPublic` / official presets)?
  3. **Instancing semantics:** When spawning 3 Goblins into a battle, how are per-instance mutable stats (HP, conditions, custom name `"Goblin #2"`) stored independently from the bestiary blueprint?

### `5.1` Battles & Encounter Tracker (`battles-module`)

**Status:** `needs-brainstorming` · **Depends on:** `campaigns-and-gm-access`, `bestiary-module`, `dice-rolling-system`

- **Goal:** Provide an active combat/encounter workspace where the GM combines campaign player sheets and spawned bestiary instances, tracks initiative and turn/round order, updates combatant HP/resources/conditions, and resolves system or manual dice rolls in context.
- **Expected Workspace Placement:** `packages/contracts` (encounter/combatant/turn state schemas), `packages/sheet-engine` (initiative sorting & HP/condition formula interactions), `packages/api-client`, `apps/api` (`BattlesModule`), `apps/web`, `apps/mobile`.
- **Open Decisions for Brainstorming:**
  1. **Sync model:** Polling / optimistic REST mutations for v1 vs real-time WebSockets (SSE/Socket.IO) so players see turn changes and HP updates live?
  2. **Sheet synchronization:** When a player takes damage or spends a resource in battle, does it mutate the linked `Sheet.data` directly (bidirectional sync) or only sync on explicit apply/battle end?
  3. **Player actions during combat:** Can players roll attacks/saves and view their turn on mobile/web, or is the battle tracker GM-operated only in v1?
  4. **Hidden information:** Support for hidden GM monsters, hidden HP values (showing health tier instead of exact HP to players), and private GM rolls?

### `6.1` Battle History & Combat Audit Log (`battle-history`)

**Status:** `needs-brainstorming` · **Depends on:** `battles-module`, `dice-rolling-system`

- **Goal:** Record an immutable, queryable timeline of past and ongoing battles per campaign—capturing turns, damage/healing/condition events, participating sheets/bestiary snapshots, and every dice roll (explicitly tagged as system-rolled vs manually entered).
- **Open Decisions for Brainstorming:**
  1. **Granularity of log events:** Log only dice rolls and round summaries, or full structured combat log (HP deltas, condition changes, turn advances, GM notes)?
  2. **Deletion & immutability:** What should appear in battle history if a player later edits, unlinks, or deletes their character sheet, or edits a bestiary entry (snapshot names/stats at battle time vs live foreign keys)?
  3. **Access & export:** Who can view full battle history (GM + all campaign players, excluding GM hidden rolls?) and should summaries be exportable (JSON/Markdown)?

---

## Engineering & Infrastructure Backlog

Items intentionally deferred from earlier architectural changes and available to schedule independently:

- **Visual Regression / Storybook:** Automated visual regression pipeline for `@master-sheet/ui` primitives.
- **Generated API Types:** OpenAPI/Swagger schema generation instead of the hand-written `@master-sheet/api-client` catalog.
- **Full i18n System:** Runtime locale switching, pluralization, and full app translation beyond the current shared `pt-BR` message catalog.
- **Distributed Rate Limiting:** Redis-backed `@nestjs/throttler` store when scaling the API beyond a single instance.

## Long-Term Vision (Out of Current Scope)

- CRDT-based Google-Docs-style simultaneous sheet schema/document editing.
- Automated third-party PDF-to-template OCR parsing.
- Marketplace payment processing for premium templates.
- In-app community publish/approval and moderation workflows for crowd-sourced templates.
