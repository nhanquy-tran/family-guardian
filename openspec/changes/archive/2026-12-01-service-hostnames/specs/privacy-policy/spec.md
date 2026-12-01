## ADDED Requirements

### Requirement: Page states the service hostnames
The "What the extension collects" section SHALL say that for a short list of sites with many services (`google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com`, `yahoo.com`) the domain includes the service name, for example `docs.google.com`, and never the page address. The page's "Last updated" date SHALL be 1 December 2026.

#### Scenario: Service hostnames named
File: `apps/web/src/app/privacy/page.test.tsx`
- **WHEN** the page is rendered
- **THEN** the collected section contains `docs.google.com`, `google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com` and `yahoo.com`
- **AND** the text contains `Last updated: 1 December 2026`
