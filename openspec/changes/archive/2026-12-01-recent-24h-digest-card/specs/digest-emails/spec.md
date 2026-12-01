## ADDED Requirements

### Requirement: Digest activity card
The digest SHALL carry an HTML part with, per child, the overview's activity card for the period ("Last 24 hours" daily, "Last 7 days" weekly): active time, last connection and browser (or "Never connected"), blocked attempts per site, the top 5 sites with category and a bar in the category colour, and time per category with the family's overrides, then the child's incidents and focus score. Names and domains SHALL be HTML-escaped.

#### Scenario: Activity card in the e-mail
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** child `Mia <b>&</b>` with 6 sites, the override `chatgpt.com productivity`, devices Chrome, Firefox (newest, 16:34) and Edge (never seen), and blocks `tiktok.com` twice and `roblox.com` once in the period and one before it
- **WHEN** `buildDigest` runs for a daily period in `UTC`
- **THEN** the HTML escapes the name, says `Last 24 hours`, `26 min`, `Firefox`, `16:34`, `tiktok.com × 2`, `roblox.com × 1`, lists exactly the top 5 sites in order with `chatgpt.com` as `Productivity`, bars of `100%` and `80%`, the categories, and the dashboard link

#### Scenario: Weekly card covers the week
File: `apps/web/src/lib/digest/content.test.ts`
- **WHEN** `buildDigest` runs for a weekly period for a child without devices or blocks
- **THEN** the HTML says `Last 7 days`, `Never connected` and `No blocked attempts`

#### Scenario: Sends the HTML part with the text
File: `apps/web/src/lib/digest/send.test.ts`
- **WHEN** the built digest has an HTML part
- **THEN** every send carries it

### Requirement: Digest card text and failures
The text part SHALL add the last connection, blocked attempts and time per category. If the overrides cannot be read the digest SHALL NOT be built, so the claim is released and the next run retries; if devices or blocks cannot be read, the child's section says "Usage unavailable".

#### Scenario: Card lines in the text
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** the child of "Activity card in the e-mail"
- **WHEN** `buildDigest` runs
- **THEN** the text says `Last connected: Firefox, 16:34`, `Blocked attempts: tiktok.com × 2, roblox.com × 1` and `By category: Education 10 min, Entertainment 8 min, Productivity 4 min`

#### Scenario: Card reads fail
File: `apps/web/src/lib/digest/content.test.ts`
- **GIVEN** a source whose device read rejects, and separately one whose override read rejects
- **WHEN** `buildDigest` runs
- **THEN** the first says `Usage unavailable` in text and HTML with none of the child's sites, and the second rejects

#### Scenario: Store reads devices, blocks in the period and the family's categories
File: `apps/web/src/lib/digest/supabase-store.test.ts`
- **GIVEN** devices, block events before, inside and after the period and of another family, and global, family and other-family category rows
- **WHEN** `listDevices`, `listBlocks` and `listOverrides` run, and then with a client that returns an error for each table
- **THEN** they return only the given children's devices and the blocks inside the period, the global rows overridden by the family's, and each throws on the error
