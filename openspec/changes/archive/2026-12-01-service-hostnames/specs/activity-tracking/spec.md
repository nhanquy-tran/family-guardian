## MODIFIED Requirements

### Requirement: Time is attributed to the registrable domain of the tab

The tracker SHALL attribute each counted interval to `reportedSiteOfUrl(url)` from `@fg/shared` for the URL that was focused during that interval: the registrable domain, or for a domain in `SERVICE_DOMAINS` the one-label hostname such as `docs.google.com` (ADR 0005 amendment of 1 Dec 2026). Switching tabs SHALL attribute time before the switch to the previous site and time after it to the new site. Different URLs with the same reported site SHALL be summed into one entry per minute.

#### Scenario: Tab switch splits time between domains
- **GIVEN** window focused and tab `https://www.youtube.com/watch?v=abc` at T
- **WHEN** the tab changes to `https://docs.google.com/document/d/1` at T+25 s and a tick is applied at T+60 s
- **THEN** completed entries at T+60 s are `docs.google.com` with 35 seconds and `youtube.com` with 25 seconds, both with `minuteUtc` `2026-11-17T10:00:00.000Z`

#### Scenario: Subdomains are merged into one entry
- **GIVEN** window focused and tab `https://m.facebook.com/a` at T
- **WHEN** the tab changes to `https://www.facebook.com/b` at T+30 s and a tick is applied at T+60 s
- **THEN** completed entries at T+60 s are exactly one entry: `facebook.com` with 60 seconds

#### Scenario: Service hostnames stay apart and collapse deeper labels
- **GIVEN** window focused and tab `https://mail.google.com/mail/u/0` at T
- **WHEN** the tab changes to `https://a.b.docs.google.com/x` at T+20 s, to `https://docs.google.com/y` at T+30 s, to `https://www.google.com/search?q=secret` at T+40 s, and a tick is applied at T+60 s
- **THEN** completed entries at T+60 s are `docs.google.com` 20 seconds, `google.com` 20 seconds and `mail.google.com` 20 seconds
- **AND** `JSON.stringify` of the state and entries contains neither `search`, `secret` nor `a.b.docs`

### Requirement: No URLs, paths or titles are stored or output

The tracker SHALL NOT keep a full URL, path, query, fragment or page title in its state or output (ADR 0005). It SHALL reduce every reported URL to its reported site (registrable domain, or one-label hostname for `SERVICE_DOMAINS`), or null for non-web URLs, when the event is applied.

#### Scenario: State and output contain only the domain
- **GIVEN** a fresh tracker
- **WHEN** window focus is gained at T, tab `https://www.youtube.com/watch?v=secret123#t=5` is reported at T, and a tick is applied at T+60 s
- **THEN** `JSON.stringify` of the tracker state and of the taken entries contains `youtube.com` but not `watch`, `secret123`, `#t=5`, `https://` or `www.youtube.com`
