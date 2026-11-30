## MODIFIED Requirements

### Requirement: Public pages follow the design system

Public pages SHALL take colours from design tokens and styles from `ui.ts`, use Inter and the app icon, follow the system light or dark setting, work at 375 px without horizontal scroll, show a visible focus ring on every link and contrast text at least 4.5:1. Illustrations SHALL be the icon or CSS only.

#### Scenario: Tokens and ui.ts only
- **GIVEN** all `*.tsx` files under `apps/web/src/components/site` and `apps/web/src/app/[locale]`, `apps/web/package.json` and `apps/web/src/app/layout.tsx`
- **WHEN** `apps/web/src/components/site/site-purity.test.ts` scans them
- **THEN** no `.tsx` source matches `neutral-\d`, a Tailwind palette colour class, a hex colour, `dark:`, `text-muted`, `text-red`, `text-amber` or `text-green`, the home component imports from `ui`, `dependencies` and `devDependencies` contain no package whose name includes `i18n`, `intl`, `translate` or `locale`, and the root layout imports `Archivo` and `Source_Code_Pro` from `next/font/google`, each with `subsets` including `"latin"` and `"vietnamese"`

#### Scenario: Mobile friendly
- **GIVEN** the rendered home page and layout for each locale
- **WHEN** `site-purity.test.ts` inspects the class strings
- **THEN** none contains `w-[`, `min-w-[` or `whitespace-nowrap`, and the header and footer link rows contain `flex-wrap`

#### Scenario: Focus ring and local illustrations
- **GIVEN** the rendered layout and home page for each locale
- **WHEN** `home.test.tsx` lists every `<a` and `<img` element
- **THEN** each `<a` class attribute contains `focus-visible:`, every `<img` has `src="/icon.svg"` and the markup contains no `.png`, `.jpg`, `.jpeg`, `.webp` or `.gif`
