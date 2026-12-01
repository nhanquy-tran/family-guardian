# Tasks

- [x] Tests for every scenario: `supabase/tests/custom-categories.test.ts`, `packages/shared/src/custom-categories.test.ts`, `apps/web/src/lib/family-categories.test.ts`, `apps/web/src/lib/device/rules-endpoint-custom.test.ts`, `apps/extension/lib/custom-categories.test.ts`, and the custom-category cases added to the existing web and digest tests
- [x] ADR 0026 and the README index line
- [x] Migration `20261201041900_family_categories.sql` (tables, column, RLS, grants, triggers)
- [x] Shared: `CategoryKey`, `categoryKeyOf`, name rules, contract fields; summaries and `categoryDomains` take keys
- [x] Device API: rules endpoint and stores send the custom fields; heartbeat sends `otherCustomUsage`
- [x] Web: family categories CRUD, Your categories card, pickers, block and limit storage
- [x] Web reports: usage page, recent activity, today's limits, weekly report
- [x] Extension 0.4.0: limits, badge, block page, sender, re-pair reset
- [x] `npm run check`, `npm run build`, e2e
