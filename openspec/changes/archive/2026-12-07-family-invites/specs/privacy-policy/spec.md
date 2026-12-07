## MODIFIED Requirements

### Requirement: Page states the service hostnames
The "What the extension collects" section SHALL say that for a short list of sites with many services (`google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com`, `yahoo.com`) the domain includes the service name, for example `docs.google.com`, and never the page address. The page's "Last updated" date SHALL be 7 December 2026.

#### Scenario: Service hostnames named
File: `apps/web/src/app/privacy/page.test.tsx`
- **WHEN** the page is rendered
- **THEN** the collected section contains `docs.google.com`, `google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com` and `yahoo.com`
- **AND** the text contains `Last updated: 7 December 2026`

## ADDED Requirements

### Requirement: Page states invites and shared family data
The "Parents' data" section SHALL say that a parent can invite another adult by e-mail, that the invited e-mail address is stored for up to 14 days or until the invite is accepted, and that every parent of a family sees the same data and has the same rights. The page SHALL NOT state anything new collected from the child.

#### Scenario: Invite text
File: `apps/web/src/app/privacy/page.test.tsx`
- **WHEN** the page is rendered
- **THEN** the "Parents' data" section contains "invite", "14 days", "accepted" and "every parent of a family sees the same data"
