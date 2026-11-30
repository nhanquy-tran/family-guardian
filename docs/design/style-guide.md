# Family Guardian style guide

One visual language for the intro page and the parent web app. Simple, typographic and modern: a near-white ground, hairline-bordered cards, near-black ink, one blue accent taken from the app icon, and small monospace capitals for labels.

- Tokens (colours, radii, fonts): [`tokens.css`](tokens.css). Use the variables, never raw hex values.
- Icon: [`icon.svg`](icon.svg), a vector of `apps/extension/public/icon/*.png`.
- Reference implementation: the parent dashboard (`apps/web/src/components/ui.ts`, `page-header.tsx`). The approved design mock-up is "design proposal v1" (30 Nov 2026).

The principles were taken from a reference site (peppermint.global) and applied to our brand. Do not copy other products' names, logos, copy or illustrations.

## Principles

1. **Hairlines, not shadows.** The page is `--ground`; content sits on `--card` with a 1px `--line` border and `--radius`. Shadows only for overlays.
2. **One accent.** Blue (`--accent`, `--accent-ink`) marks links, eyebrows, focus and the current tab. The primary button is near-black ink with a soft blue glow. Status colours only for status.
3. **Big, quiet type.** Regular-weight headings with tight tracking; big numbers carry the key facts with a small caption under them.
4. **Labels speak in monospace.** Navigation, buttons, pills, table heads, eyebrows and form labels use Source Code Pro in uppercase with `0.06em` tracking.
5. **Readable first.** Text contrast at least 4.5:1 (`contrast.test.ts`), focus always visible (4px `--accent-soft` ring), works at 375px width and in dark mode.

## Brand

| Use | Asset |
|---|---|
| App icon, favicon, nav brand | `icon.svg` (blue tile, white shield, blue dot). Minimum 16px. Do not recolour the shield. |
| Wordmark | "Family Guardian" in Archivo 500, 17px, `letter-spacing: -0.03em`, next to the icon with a 10px gap |
| Brand blue | `#2563eb` (`--accent`, light) and `#6b9bff` (dark) |

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | `#fbfbfa` | `#0f1012` | page background |
| `--shell` | `#f3f3f1` | `#17191c` | sunken areas: bars, hover, code |
| `--card` | `#ffffff` | `#141518` | cards, dialogs |
| `--line` / `--line-2` | `#e7e7e4` / `#cfd1d4` | `#26282c` / `#3a3d42` | card borders, dividers / control borders |
| `--ink` / `--ink-2` / `--muted` | `#1b1b1b` / `#4a4c50` / `#73767b` | `#f2f2f0` / `#c4c6ca` / `#8d9096` | text levels |
| `--accent` / `--accent-ink` / `--accent-soft` | `#2563eb` / `#1d4ed8` / `#e6edfd` | `#6b9bff` / `#9dbbff` / `#1b2640` | links, eyebrows, focus, current tab |
| `--green`, `--amber`, `--red` (+`-soft`) | `#1f9d6b`, `#c98a12`, `#dc3d55` | `#4cc792`, `#e3b04b`, `#f4707f` | active / warning / errors and destructive |
| `--glow` | blue ring and glow | lighter blue | primary button only |

Status pills use the soft colour as background, `--ink` text and a strong-colour border. `--muted` is for placeholders and disabled text only; captions and labels use `--ink-2`. Categories have fixed chart colours (`CATEGORY_COLORS` in `apps/web/src/lib/usage.ts`).

## Typography

Text: Archivo (400, 500, 600). Labels: Source Code Pro (400, 500). Both through `next/font` with the `latin` and `vietnamese` subsets; system fallbacks in `tokens.css`. Numbers use `tabular-nums`.

| Role | Style | Class |
|---|---|---|
| Page title | `clamp(30px, 4.2vw, 46px)` / 400, line-height 1.05, `-0.035em` | `pageTitle` |
| Eyebrow | 12px mono caps, `--accent-ink` | `eyebrow` |
| Lead | 16px, `--ink-2`, max 42rem | `pageLead` |
| Card title | 20px / 500, `-0.02em` | `cardTitle` |
| Big number | `clamp(30px, 3.4vw, 40px)` / 400 + 14px caption | `statValue`, `statLabel` |
| Body | 15px / 400, line-height 1.5, `-0.01em` | |
| Form label, table head | 11px mono caps, `--ink-2` | `label`, `th` |

## Spacing and shape

- 4px grid. Card padding 20px on phones, 28px from `sm`. Gap between cards 24px.
- Radii: `--radius` 24px (cards), `--radius-md` 16px (inner panels, tile grids), `--radius-sm` 12px (inputs), `--radius-pill` (buttons, pills, tabs).
- Max content width 72rem (`container`).

## Components

| Component | Spec |
|---|---|
| Page header | `PageHeader`: eyebrow, page title, optional lead, actions on the right. Every dashboard screen starts with it. |
| Button | pill, min height 40px, 13px mono caps. Primary: `--ink` background, `--card` text, `--glow`. Secondary: `--card` with a `--line-2` border. Danger: `--red` border, `--ink` text. |
| Link | `--accent-ink`, 500, underline on hover (`link`) |
| Input / select | min height 40px, `--radius-sm`, `--line-2` border; focus: `--accent` border and 4px `--accent-soft` ring |
| Card | `card`: hairline border, `--radius`, no shadow; title block is an eyebrow plus a card title |
| Stat tiles | a 1px-gap grid on `--line` inside a `--radius-md` frame; each tile a big number and a caption |
| Pill | 11px mono caps; soft background, strong border. `pillLive` adds a green dot for "Active now". |
| Nav bar | sticky, hairline bottom border, `--ground` at 85% with blur; links are mono caps, current one an `--accent-soft` pill |
| Table | mono head, rows split by `--line`, category shown with a colour dot |
| Bars | 4px `--shell` track, category-coloured fill |

## Dark mode

Follows the system (`prefers-color-scheme`) and can be forced with `data-theme="dark"` or `"light"` on `<html>`. Only the tokens change; components never use `dark:`.

## Using it

**Parent web app** (Next.js, Tailwind 4): `apps/web/src/styles/tokens.css` is a copy of `tokens.css` (a test keeps them equal). `globals.css` maps the tokens in `@theme inline`; components use the classes in `ui.ts`, never raw colours.

**Static pages**: link the fonts and the tokens, then build from the variables.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600&family=Source+Code+Pro:wght@400;500&display=swap">
<link rel="stylesheet" href="tokens.css">
```
