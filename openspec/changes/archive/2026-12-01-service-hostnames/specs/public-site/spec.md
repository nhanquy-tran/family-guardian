## ADDED Requirements

### Requirement: FAQ names the service hostnames
The FAQ answer about what is collected SHALL say, in every locale, that for a few large sites with many services (such as Google) the service name is kept, with the example `docs.google.com`.

#### Scenario: Example in every language
File: `apps/web/src/components/site/faq.test.tsx`
- **WHEN** `faq.a1` is read for `en`, `vi` and `zh`
- **THEN** each contains `docs.google.com`
