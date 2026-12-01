## ADDED Requirements

### Requirement: Reported site of a hostname
The shared package SHALL export `SERVICE_DOMAINS`, `reportedSite(hostname)` and `reportedSiteOfUrl(url)`. The reported site SHALL be the registrable domain, except that a host under a domain in `SERVICE_DOMAINS` SHALL keep only the one label in front of it (`www` collapses to the registrable domain). `reportedSiteOfUrl` SHALL return null for non-http(s) URLs and never a path or query.

#### Scenario: Service hostnames keep one label
File: `packages/shared/src/site.test.ts`
- **WHEN** `reportedSite` is called with `docs.google.com`, `mail.google.com`, `a.b.docs.google.com`, `www.google.com`, `google.com`, `DOCS.Google.COM.`, `outlook.live.com`, `teams.microsoft.com` and `music.apple.com`
- **THEN** it returns `docs.google.com`, `mail.google.com`, `docs.google.com`, `google.com`, `google.com`, `docs.google.com`, `outlook.live.com`, `teams.microsoft.com` and `music.apple.com`

#### Scenario: Other hosts stay the registrable domain
File: `packages/shared/src/site.test.ts`
- **WHEN** `reportedSite` is called with `www.youtube.com`, `m.facebook.com`, `news.bbc.co.uk`, `docs.google.com.vn`, `google.example.com`, `192.168.1.10`, `localhost` and `bücher.de`
- **THEN** it returns `youtube.com`, `facebook.com`, `bbc.co.uk`, `google.com.vn`, `example.com`, `192.168.1.10`, `localhost` and `xn--bcher-kva.de`

#### Scenario: URLs are reduced to the reported site
File: `packages/shared/src/site.test.ts`
- **WHEN** `reportedSiteOfUrl` is called with `https://docs.google.com/document/d/secret?x=1#h`, `http://www.youtube.com/watch?v=abc`, `chrome://extensions`, `file:///C:/x.html` and `not a url`
- **THEN** it returns `docs.google.com`, `youtube.com`, `null`, `null` and `null`
- **AND** `SERVICE_DOMAINS` is exported from `packages/shared/src/index.ts` with the six domains

### Requirement: Built-in categories for service hostnames
The seed SHALL give the common Google, Office and Apple service hostnames their own category. A hostname with no entry of its own SHALL fall back to its registrable domain, and a family override on the registrable domain SHALL apply to every hostname under it without an override of its own.

#### Scenario: Google service hostnames
File: `packages/shared/src/categories.test.ts`
- **WHEN** `categorize` is called with `mail.google.com`, `docs.google.com`, `drive.google.com`, `classroom.google.com`, `meet.google.com`, `chat.google.com`, `photos.google.com`, `maps.google.com`, `translate.google.com`, `scholar.google.com`, `outlook.office.com` and `music.apple.com`
- **THEN** they return `communication`, `productivity`, `productivity`, `education`, `communication`, `communication`, `entertainment`, `productivity`, `education`, `education`, `communication` and `entertainment`

#### Scenario: Fallback and family overrides on the registrable domain
File: `packages/shared/src/categories.test.ts`
- **WHEN** `categorize("unknown.google.com")`, `categorize("photos.google.com", { "google.com": "games" })` and `categorize("photos.google.com", { "google.com": "games", "photos.google.com": "education" })` are called
- **THEN** they return `other`, `games` and `education`
