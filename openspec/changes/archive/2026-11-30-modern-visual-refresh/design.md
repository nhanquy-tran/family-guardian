## Decisions
- Principles taken from the reference: a near-white ground, monochrome ink, one accent used sparingly, a regular-weight grotesque with tight tracking for headings, uppercase monospace for navigation, buttons and labels, pill buttons, and hairline-bordered cards with a large radius and no shadow. Big numbers with a small caption carry the key facts.
- Fonts are Archivo and Source Code Pro (open licence, Google Fonts) through `next/font`, exposed as CSS variables. `tokens.css` names them first with family-name and system fallbacks, so the control pane copy still renders.
- The brand blue (`--accent`) stays the app icon's colour. The primary button is `--ink` with a blue glow (`--glow`), so blue marks focus, links, labels and the current tab, as the reference does.
- Contrast stays at 4.5:1 or more (`contrast.test.ts` checks the new values in light and dark).

## Data model
None.

## Contracts
None.

## Failure modes
None: styling only. If the fonts fail to load, the system sans and mono fallbacks render.

## Alternatives
Keeping the floating-card look with new colours alone would not reach the clean, typographic feel the owner asked for.

## ADR impact
None; `docs/design/style-guide.md` is updated.
