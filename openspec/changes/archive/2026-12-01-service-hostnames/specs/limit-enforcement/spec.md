## ADDED Requirements

### Requirement: Service hostnames count toward their own category
`addUsage` SHALL count each service hostname under its own category, so `docs.google.com` counts as `productivity` while `google.com` (search) counts as `other`.

#### Scenario: Google hostnames split by category
File: `apps/extension/lib/limits.test.ts`
- **GIVEN** no overrides and entries today `docs.google.com 40s`, `classroom.google.com 30s`, `google.com 20s`
- **WHEN** `addUsage` runs
- **THEN** the seconds are `productivity 40`, `education 30` and `other 20`, and the seen domains map `docs.google.com` to `productivity`

### Requirement: A limit rule on a domain leaves out built-in hostnames of other categories
`buildLimitRules` SHALL add `excludedRequestDomains` to the rule of a limit-blocked domain, listing the seed hosts under that domain that are not limit-blocked themselves, sorted; a rule without such hosts SHALL have no `excludedRequestDomains`.

#### Scenario: Other limit on google.com keeps Classroom open
File: `apps/extension/lib/limits.test.ts`
- **GIVEN** `other` over its limit and `google.com` seen today as `other`
- **WHEN** `limitBlockDomains` and `buildLimitRules` run
- **THEN** the rule for `google.com` has `excludedRequestDomains` containing `classroom.google.com`, `docs.google.com` and `mail.google.com`
- **AND** with `google.com` and `docs.google.com` both blocked, `docs.google.com` is not in the `google.com` rule's exclusions
- **AND** the rule for `minecraft.net` with `games` over its limit has no `excludedRequestDomains`
