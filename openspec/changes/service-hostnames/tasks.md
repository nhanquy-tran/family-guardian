# Tasks

- [ ] Tests: `site.test.ts`, `categories.test.ts`, `tracker.test.ts`, `limits.test.ts`, `rules.test.ts`, `heartbeat.test.ts`, `category-map.test.ts`, `category-overrides.test.ts`, privacy page and FAQ tests
- [ ] `packages/shared/src/site.ts` (`SERVICE_DOMAINS`, `reportedSite`, `reportedSiteOfUrl`) and seed entries
- [ ] Extension: tracker uses `reportedSiteOfUrl`; limit rules exclude seed hostnames of other categories; version 0.4.0
- [ ] Server: heartbeat keeps only entries whose domain is its own reported site
- [ ] ADR 0005 amendment and index line; privacy page; FAQ in en, vi, zh; architecture doc
- [ ] `npm run check`, `npm run build`, e2e
