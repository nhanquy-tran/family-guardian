Depends on: none
Touches: web-ui, public-site, recent-activity

# Modern visual refresh of the web app

## Why
The owner (30 Nov) finds the parent dashboard dated and asked for a modern look, taking peppermint.global as the reference for design principles.

## What changes
- **Tokens:** a near-white ground and hairline borders instead of a grey-blue ground and shadows; near-black ink; the brand blue kept as the only accent; 24 px card radius; Archivo for text and Source Code Pro for labels.
- **`ui.ts`:** cards with a hairline border and no shadow; large regular-weight page titles; uppercase monospace buttons, nav, pills and table heads; a near-black primary button with a soft blue glow; new `eyebrow`, `statValue` and `statLabel` classes.
- **Screens (design v1, approved by the owner on 30 Nov):** a cleaner header; every parent screen opens with an eyebrow, a large title and a lead line; the overview adds the date and who is online now; Rules & limits, Children, Devices and Categories move to two-column hairline cards.
- The style guide records the new language.

## Out of scope
Copying the reference's brand, logo, copy or imagery. Data and routes are unchanged; the only new behaviour is the overview heading.
