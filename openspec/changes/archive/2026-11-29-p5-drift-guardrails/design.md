## Context

Four guardrails exist and all four are closed lists:

```
  verify-workspace.mjs
    SHARED_PACKAGES                             4 literal paths
    SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS       map; unknown package → [] → passes
    FORBIDDEN_SHARED_IMPORTS                    literal module names (this one is fine)
  check-shared-primitives.mjs
    PRIMITIVES                                  4 literal names
    LEGACY_PATHS                                7 literal files
  check-token-drift.mjs                         literal token colours
  check-web-bundle.mjs                          bundle inspection
```

The `[]` default is the sharpest defect: adding `packages/api-client` in `p4` gives it _fewer_ checks than an existing package until someone remembers to edit the map. Fail-open on unknown is exactly backwards.

Nothing looks for the pattern that produced `formula.ts`, `structureOps.ts`, and the transport: the same export surface in two applications.

## Goals / Non-Goals

**Goals:**

- A new runtime package is covered by every applicable rule automatically.
- An unclassified package fails loudly instead of passing quietly.
- Duplicate implementations across applications fail the pipeline, with a reasoned baseline for deliberate cases.
- Cross-platform coverage is enforced without violating the no-cross-app-import rule.

**Non-Goals:**

- Replacing `verify-workspace.mjs` with a third-party architecture tool. The existing script style (dependency-free, aggregated errors) is kept.
- Detecting semantic divergence inside shared code. That is what parity tests in each package are for.
- Enforcing a specific module graph. Only invariants are enforced: no cycles, no package depending on an application, no application importing an application.
- Making the duplication baseline zero. Legacy debt is tolerated but visible and bounded.

## Decisions

### D1 — Derive the runtime package set, keep a configuration-only classification

```
  runtime packages  = readdirSync('packages')  minus  CONFIG_ONLY_PACKAGES
  CONFIG_ONLY_PACKAGES = ['eslint-config', 'typescript-config']
```

The list that grows with every new package (and therefore drifts) is derived. The list that is stable and semantic (these two packages ship no runtime code) stays literal and documented. This inverts the maintenance burden: adding a package requires no edit; adding a _kind_ of package does.

### D2 — Unknown package fails closed

`SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS[path]` missing becomes an error:

```
  error: packages/api-client: no allowed-dependency entry.
         Declare its permitted @master-sheet/* dependencies (use [] for a leaf).
```

`undefined` and `[]` must be distinguishable: a leaf package declares `[]` on purpose; an unclassified package declares nothing and fails. This is the single highest-value line in the change.

### D3 — Export-overlap detection is name-based and baseline-gated

The detector parses `export (async )?(function|const|class|interface|type) <Name>` from each application's source and computes the intersection across applications. It is deliberately shallow: it catches the _signal_ (same concept, two homes) without attempting to prove semantic equivalence.

```
  scripts/duplicate-exports.baseline.json
  [
    { "symbol": "useBuilder", "reason": "app-local editing state; screen flow differs by platform" },
    { "symbol": "blankDraft", "reason": "consumed by the app-local useBuilder only" }
  ]
```

Rules:

- an overlap not present in the baseline fails;
- a baseline entry whose overlap no longer exists fails (forces cleanup);
- the baseline length is asserted, so growth is a visible diff.

Names that legitimately repeat across apps and are _not_ domain logic (React component names such as `FieldInput`) are handled by the same mechanism with a stated reason, which keeps the signal honest: the baseline documents the deliberate exceptions instead of suppressing the check.

### D4 — Copy-paste detection via jscpd with a committed baseline

`jscpd` runs over `apps/*/src` with a 40-token / 5-line threshold. The current clone report is committed as a baseline; CI fails when the number of clones or the duplicated line count increases.

Rejected: implementing token-level clone detection in-house. It is a well-solved problem and the repo already carries devDependencies.

### D5 — Parity via exhaustive coverage, not cross-app import

`apps/web` cannot import `apps/mobile`, and should not. Parity is therefore expressed as two independent tests against the same shared list:

```
  apps/web/src/features/sheets/components/__tests__/field-coverage.test.tsx
      for each code of FIELD_TYPE_CODES: expect(renderField(code)).not.toThrow()
  apps/mobile/components/sheet/__tests__/field-coverage.test.tsx
      same assertion against the native renderer
```

Adding a field type breaks both until handled, and neither app learns about the other. The same shape is used for message-catalog exhaustiveness.

### D6 — One `workspace invariants` CI job

A dedicated job runs the cheap, dependency-light checks together: `verify:workspace`, `verify:instructions`, `check:export-overlap`, `check:duplication`. It does not need a build, so it runs in parallel with the quality matrix and fails fast.

## Risks / Trade-offs

- **Risk: the baseline becomes a parking lot.** Mitigation: reason required per entry, length asserted, "overlap disappeared" also fails, and the review stance treats an unexplained baseline addition as a blocker.
- **Risk: name-based overlap produces false positives** (two apps legitimately having a `Toast`, a `cn`, a `FieldInput`). Mitigation: the baseline is the escape hatch, and the first run of the check is expected to produce a sizeable, one-time baseline that documents the accepted exceptions. That baseline is itself the most useful artifact of this change: it is the explicit list of what is allowed to be duplicated.
- **Risk: jscpd thresholds are arbitrary.** Mitigation: start permissive, record the baseline, and tighten only when a change would otherwise increase it. The rule is "no worse", not "zero".
- **Risk: `verify-workspace.mjs` grows more complex.** Mitigation: keep it dependency-free and keep one function per invariant, matching the existing style.
- **Trade-off: `p5` is the only change with a meaningful chance of a noisy first run.** Accepted: it is also the change that makes every future axis self-detecting.
