## MODIFIED Requirements

### Requirement: Behavioral Parity

Shared primitives SHALL behave identically on both platforms for the behavior they expose. Pure interaction logic (for example the dot toggle rule) SHALL be implemented once and used by both renderers. On React Native, `<Tag>` SHALL safely wrap string, number, multi-node text arrays (such as `{tag} ×` or `+ {suggestion}`), and mixed JSX children inside `<Text>` so callers never trigger `Text strings must be rendered within a <Text> component`.

#### Scenario: Dot toggle matches

- **WHEN** the same sequence of dot presses is applied on web and mobile
- **THEN** both produce the same numeric value, including the toggle-off behavior when the pressed dot equals the current value

#### Scenario: Variant and size matrix matches

- **WHEN** a `Button` is rendered with each variant/size combination on both platforms
- **THEN** both apply the same token-backed colors, borders, and typography decisions

#### Scenario: Native Tag renders multi-node text arrays without raw text crash

- **WHEN** a mobile caller renders `<Tag>{tag} ×</Tag>` or `<Tag>+ {name}</Tag>` or passes numeric/mixed children
- **THEN** `packages/ui/src/tag/tag.native.tsx` wraps every raw string or number child in `<Text>` with the active/display text styling
