## MODIFIED Requirements

### Requirement: Tailwind generates CSS

The web app SHALL process Tailwind so utility classes used in components produce CSS in dev and production builds, and SHALL load the Family Guardian design tokens and map them into Tailwind.

#### Scenario: Tailwind is wired
- **GIVEN** the `apps/web` configuration files
- **WHEN** `apps/web/src/styles-wiring.test.ts` reads `next.config.ts`, `postcss.config.mjs` (if present), `package.json` and `src/app/globals.css`
- **THEN** exactly one Tailwind integration is configured (turbopack loader in `next.config.ts`, or the `@tailwindcss/postcss` plugin in `postcss.config.mjs` with that package in `apps/web` `devDependencies`) and `globals.css` imports `tailwindcss`

#### Scenario: Build emits the classes
- **GIVEN** `npm run build` has run
- **WHEN** `apps/web/src/styles-wiring.test.ts` scans the built CSS under `apps/web/.next/static` (the test is skipped when `.next` is absent)
- **THEN** the CSS contains the rules for `bg-card`, `rounded-card` and `rounded-pill`

#### Scenario: Tokens are loaded and mapped
- **GIVEN** `apps/web/src/app/globals.css` and `apps/web/src/styles/tokens.css`
- **WHEN** `styles-wiring.test.ts` reads them
- **THEN** `globals.css` imports the tokens file, its `@theme inline` block maps `--color-ground`, `--color-card`, `--color-ink`, `--color-accent`, `--color-red`, `--radius-card`, `--shadow-card`, `--shadow-glow`, `--font-sans` and `--font-mono` (to `--font-label`) to the matching `var(--…)` tokens, and `body` uses `background: var(--ground)` and `font-family: var(--font)`

#### Scenario: Token copy equals the design source
- **GIVEN** `docs/design/tokens.css`
- **WHEN** `styles-wiring.test.ts` compares it with `apps/web/src/styles/tokens.css`
- **THEN** the contents are identical

#### Scenario: Inter replaces Geist
- **GIVEN** `apps/web/src/app/layout.tsx`
- **WHEN** `styles-wiring.test.ts` reads it
- **THEN** it imports `Archivo` and `Source_Code_Pro` from `next/font/google`, exposes them as `--font-archivo` and `--font-source-code`, and imports neither `Inter`, `Geist` nor `Geist_Mono`
- **AND** `tokens.css` sets `--font` to start with `var(--font-archivo` and `--font-label` to start with `var(--font-source-code`

### Requirement: Shared design classes in ui.ts

`apps/web/src/components/ui.ts` SHALL export non-empty class-string constants `container`, `card`, `cardTitle`, `pageTitle`, `buttonPrimary`, `buttonSecondary`, `buttonDanger`, `input`, `pillGreen`, `pillAmber`, `pillRed`, `pillAccent`, `pillGrey`, `table`, `th`, `td`, `navLink`, `navLinkCurrent`, `alertError`, `alertWarning`, `eyebrow`, `statValue` and `statLabel`, built only from design-token classes.

#### Scenario: Constants exist and follow the guide
- **GIVEN** the exports of `ui.ts`
- **WHEN** `ui.test.ts` inspects them
- **THEN** every listed name is a non-empty string; `card` contains `bg-card`, `rounded-card` and `border-line` and no `shadow-`; the three button constants contain `rounded-pill`, `min-h-10`, `font-mono` and `uppercase`; `buttonPrimary` contains `bg-ink` and `shadow-glow`; `eyebrow` contains `font-mono`, `uppercase` and `text-accent-ink`; `statValue` contains `tabular-nums`; `buttonDanger` contains `text-ink` and `border-red`; `input` contains `rounded-` and a `focus` ring class; each `pill*` contains `rounded-pill`; `navLinkCurrent` contains `bg-accent-soft`

#### Scenario: No neutral or palette colours in ui.ts
- **GIVEN** the exports and the source text of `ui.ts`
- **WHEN** `ui.test.ts` inspects them
- **THEN** none contains `neutral-`, a Tailwind palette colour such as `red-50`, `amber-400` or `blue-600`, or a hex colour
