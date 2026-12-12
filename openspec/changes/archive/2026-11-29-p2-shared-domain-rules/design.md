## Context

`packages/contracts` already owns the template DSL, the field-type enum, the limits, the defaults, and the issue codes. Four things that belong to the same concept live outside it:

```
  NUMERIC_FIELD_TYPES    web + mobile   identical, 2 copies
  FIELD_TYPE_LABELS      mobile only    Portuguese strings inside a builder file
  FIELD_TYPES            web only       hardcoded inside structureImport.ts
  password policy        api + web      @Matches regex (en) vs 5 Zod rules (pt-BR)
  password policy        mobile         only "required" — no rules at all
  totalFields            mobile only    inside services/templates.ts (transport)
  collectTabFieldLabels  mobile only    same file
```

The mobile password gap is a live defect, not a future risk: the screen accepts a password the server rejects, and the rejection arrives in English.

## Goals / Non-Goals

**Goals:**

- Every one of the seven items above has exactly one implementation, in `packages/contracts`.
- Display strings leave the domain package; stable codes enter it.
- The API keeps `class-validator` at the HTTP boundary while consuming the shared rule.
- Deletions only where a shared implementation already exists or is trivial to add.

**Non-Goals:**

- A full i18n system: no locale switching, no pluralization, no ICU, no runtime locale negotiation.
- Translating the whole application. Only the codes introduced here get catalogs.
- Sharing UI components (that is `p3`/`p5`) or transport (that is `p4`).
- Changing the password policy itself. The current rules are preserved exactly.

## Decisions

### D1 — Metadata lives in `contracts/src/metadata.ts`

`NUMERIC_FIELD_TYPES`, `FIELD_TYPE_CODES` (derived from `SUPPORTED_FIELD_TYPES`, not re-listed), and `FIELD_TYPE_MESSAGE_KEYS` are added next to the existing type enum. `FIELD_TYPE_CODES` is computed, so adding a field type cannot desynchronize it.

Rejected: a new `packages/metadata`. The concept is five constants about an enum that `contracts` already owns.

### D2 — Message-key convention: `<namespace>.<code>`

```
  fieldType.<fieldTypeCode>        e.g. fieldType.textarea
  password.<PASSWORD_RULE_CODE>    e.g. password.MIN_LENGTH
  issue.<ISSUE_CODE>               e.g. issue.FORMULA_CYCLE
```

Each application owns `lib/i18n/pt-BR.ts` exporting a flat `Record<string, string>`. Resolution is a one-line lookup with fallback to the key, so a missing translation renders as `issue.FORMULA_CYCLE` in development instead of a blank or a wrong message.

Rejected: a shared `pt-BR` package. It would be a second source of truth for language and would couple `contracts` to presentation.

### D3 — The password rule list is canonical; Zod is derived; the regex is asserted

A single source cannot simultaneously produce a Zod chain and a `class-validator` `@Matches` regex without codegen. The chosen shape:

```
  PASSWORD_RULES: ReadonlyArray<{ code: PASSWORD_RULE_CODE; test(v: string): boolean }>
  passwordPolicySchema            built with .superRefine over PASSWORD_RULES
  PASSWORD_POLICY_PATTERN         exported RegExp for @Matches at the HTTP boundary
  password-policy.spec.ts         asserts pattern and rules agree over a fixture corpus
```

The rule list is the source of truth; the regex is a derived artifact guarded by a test. This keeps `class-validator` in place (a project standard) while making divergence a failing test rather than a production surprise.

Rejected: a custom `class-validator` constraint calling the Zod schema. It would couple the API's DTO layer to Zod and break the `class-validator` boundary convention.

### D4 — Summary helpers go to `contracts`, not `sheet-engine`

`totalFields` and `collectTabFieldLabels` are pure projections over `TemplateStructure`. `sheet-engine` depends on `contracts`, so placing them in `contracts` lets the API and both clients use them without pulling the formula engine. `sheet-engine` remains for evaluation, graph, validation, and (after `p3`) structure editing.

### D5 — The API keeps its English messages and gains codes

The API response keeps a human-readable `message` (used by Swagger, curl, and non-browser consumers) and additionally returns the stable rule code inside the existing issue shape. Clients resolve codes; the API's own text is not removed in this change.

This avoids a user-visible regression for any consumer that reads `message`, while removing the client's dependence on that text.

### D6 — All deltas are additive

This change adds four requirements to `shared-domain-contracts` and modifies none. Combined with the same discipline in `p3`, `p4`, and `p5`, archiving order becomes irrelevant to spec application: the sync is purely additive, so no requirement text can be overwritten by a later archive.

## Risks / Trade-offs

- **Risk: removing `FIELD_TYPE_LABELS` from mobile breaks a render path.** Mitigation: the label map is referenced only from the builder UI; `tsc` fails at every call site, and the replacement is a catalog lookup with a code fallback.
- **Risk: the shared policy is stricter or looser than the API's current regex.** Mitigation: the fixture corpus test asserts equivalence over accepted and rejected samples before any local rule is deleted; the policy values themselves do not change.
- **Risk: `issue.*` keys cover only part of `ISSUE_CODES`.** Accepted: the requirement is scoped to codes that can reach a user. The fallback-to-code behavior makes the gap visible rather than silent.
- **Trade-off: catalogs are duplicated per app (two `pt-BR.ts` files).** Accepted: language is presentation, and `contracts` must stay platform- and locale-neutral. If a third consumer appears, a translation package becomes justified.
