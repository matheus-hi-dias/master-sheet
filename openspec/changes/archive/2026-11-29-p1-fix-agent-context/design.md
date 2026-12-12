## Context

Code is de-duplicated; instructions are not. Four artifacts describe `packages/` and they disagree:

| artifact                       | content           | last updated           | correct |
| :----------------------------- | :---------------- | :--------------------- | :------ |
| `README.md`                    | 6 packages        | shared-ui-layer        | yes     |
| `AGENTS.md`                    | 6 entries         | shared-ui-layer        | yes     |
| `openspec/config.yaml`         | 3 packages        | 2026-09-24             | no      |
| `scripts/verify-workspace.mjs` | 4 hardcoded paths | shared-domain-packages | partial |

`openspec/config.yaml` is the one injected into every proposal, so the most stale artifact is also the most read at decision time. Two further instructions actively prescribe the defect: `AGENTS.md` sends formula parsing to NestJS services, and `apps/web/AGENTS.md` sends API communication to `src/services/`.

Agents are deterministic readers of these files. They do not drift out of negligence; they follow the most specific instruction available. `src/services/ (or src/api/) for API communication` is specific and wrong; `shared packages exist` is vague and right. Specificity wins.

## Goals / Non-Goals

**Goals:**

- One authoritative package map, referenced everywhere else.
- A placement rule stated as concrete triggers, not as a principle.
- Remove every instruction that currently regenerates a previously fixed defect.
- Make the rule enforceable in CI, so the instruction layer cannot silently rot again.
- Allow several change drafts to coexist without scope confusion.

**Non-Goals:**

- Migrating any duplicated logic (that is `p2`, `p3`, `p4`).
- Adding generalized drift detection, export-surface overlap, or duplication baselines (that is `p5`).
- Introducing a documentation generator or build step for the instruction files.
- Rewriting the product documentation in `docs/`.

## Decisions

### D1 — `README.md § Workspace conventions` is the single source of the package map

`README.md` is already accurate, already the human entry point, and already the file a new contributor reads. `AGENTS.md` and `openspec/config.yaml` keep their role (behaviour rules, project context) and stop duplicating the inventory.

Rejected: generating `config.yaml` from the filesystem. It requires a generation step to run before every `propose`, adds a build artifact to a text workflow, and solves a problem that a pointer solves for free.

Rejected: a new `docs/workspace-map.md`. It creates a fifth place to maintain.

### D2 — `config.yaml` context becomes capability-oriented, not inventory-oriented

The `context` block keeps what an agent genuinely needs before proposing — the product concept, the stack per app, the domain model (Template/Sheet/Tags), the conventions — and replaces the package enumeration with a pointer to the README. A capability summary ("shared domain contracts and formula engine live under `packages/`") is allowed because it cannot enumerate wrongly.

### D3 — Enable the existing `rules:` hook for the proposal artifact

`openspec/config.yaml` already documents a commented `rules:` section. It is used to require the **Workspace Impact** section, which is the only point in the workflow where "where does this live?" can be asked before code exists.

This is the highest-leverage change in the whole programme: it costs one YAML block and prevents the class of defect that produced three remediation changes.

### D4 — The placement rule is a table of triggers, not a principle

`AGENTS.md` gains a table mapping a concrete artifact to its owning workspace:

| if the work introduces…                                                        | it belongs in            |
| :----------------------------------------------------------------------------- | :----------------------- |
| schemas, inferred types, field metadata, defaults, coercion, domain rules      | `packages/contracts`     |
| formula evaluation, dependency graph, structural validation, structure editing | `packages/sheet-engine`  |
| colour/type/spacing/motion values or font assets                               | `packages/design-tokens` |
| a controlled primitive needed identically by web and mobile                    | `packages/ui`            |
| an HTTP endpoint catalog, auth header handling, or error normalization         | `packages/api-client`    |
| screen layout, feature component, form mapper, toast, navigation               | the application          |

The table is what an agent can act on. A sentence like "avoid duplication" is not.

### D5 — Concurrent drafts are named and scoped

Active changes use a `pN-` prefix, and each `proposal.md` carries a `Depends on:` line. `AGENTS.md` states that only the change currently being applied is authoritative and that other active changes are drafts.

This is a consequence of running five changes in parallel: `openspec list` shows all of them, and an agent reading `openspec/changes/` would otherwise conflate scopes.

### D6 — `verify-instructions.mjs` checks enumerations, not prose

The script scans `AGENTS.md`, `apps/*/AGENTS.md`, and `openspec/config.yaml` for `packages/<name>` tokens and fails when the union of names differs from `readdirSync('packages')`. It deliberately does not attempt to interpret prose; it checks the only mechanical claim these files make about the workspace.

This mirrors the existing `verify-workspace.mjs` style (plain Node, no dependencies, aggregated errors, non-zero exit).

### D7 — This change ships its own check, despite being a documentation change

A rule with no check is the exact failure mode this programme is fixing, and `p1` is the change that establishes that principle. Shipping the script here keeps the principle honest and removes a window in which the new rule is unenforced while `p2`–`p4` are implemented.

## Risks / Trade-offs

- **Risk: the check is shallow.** It verifies enumerations, not whether a document's advice is still correct (the `formula parsing` line would not have been caught). Mitigation: the review stance and the placement table cover semantics; `p5` adds the duplication detectors that catch the outcome.
- **Risk: `Workspace Impact` becomes a ritual.** A mandatory section can be filled with "none" reflexively. Mitigation: the requirement distinguishes "declares the absence" from "omits the section", and the placement table gives the agent a concrete prompt.
- **Risk: the pointer to README is one hop away.** An agent may not follow it. Mitigation: the pointer names the exact section anchor, and `AGENTS.md` keeps the per-package responsibility list (which cannot drift, because it describes roles rather than paths).
- **Trade-off: `p1` grows from "text only" to "text plus one script."** Accepted: it is ~60 lines, dependency-free, and it is what makes the requirement real.
