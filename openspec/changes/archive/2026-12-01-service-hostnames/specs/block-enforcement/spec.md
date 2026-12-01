## ADDED Requirements

### Requirement: Blocks on a service domain and on a service hostname
A manual block on a registrable domain in `SERVICE_DOMAINS` SHALL produce one rule with `requestDomains` of that domain (DNR matches every hostname under it), and a block on a service hostname SHALL produce one rule for that hostname only. Blocked attempts for either SHALL be accepted by the heartbeat with the rule's domain, as today.

#### Scenario: Rules for google.com and docs.google.com
File: `apps/extension/lib/rules.test.ts`
- **WHEN** `buildRules(["google.com", "docs.google.com"])` runs
- **THEN** rule 1 has `requestDomains: ["google.com"]` and redirects to `/blocked.html?d=google.com`, rule 2 has `requestDomains: ["docs.google.com"]`, and neither has `excludedRequestDomains`

#### Scenario: Blocked attempts with rule hostnames are stored
File: `apps/web/src/lib/device/heartbeat.test.ts`
- **GIVEN** a valid token
- **WHEN** a heartbeat has blocked attempts for `docs.google.com`, `google.com` and `news.bbc.co.uk`
- **THEN** `insertBlocked` receives all three domains
