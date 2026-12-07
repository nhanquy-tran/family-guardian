# Decisions (ADR index)

Open an ADR only when your change touches its subject. All accepted unless noted.

| ADR | Decision | Read it when you touch |
|---|---|---|
| [0001](0001-record-decisions.md) | Decisions are recorded as ADRs | anything structural |
| [0002](0002-extension-not-native-agent.md) | Browser extension + policy file, no native agent | install, tamper resistance |
| [0003](0003-stack.md) | Next.js, Supabase, Vercel, npm workspaces | dependencies, tooling |
| [0004](0004-google-sign-in-only.md) | Parents sign in with Google only | auth |
| [0005](0005-privacy-domain-and-time.md) | Collect only domain and time (amended: extension version; site-access yes/no, ADR 0024; one-label hostnames such as `docs.google.com` for a short list of multi-service domains, #240) | anything the extension collects or sends |
| [0006](0006-ai-factory.md) | Factory: Claude Code Action, OpenSpec, GitHub Actions | factory workflows |
| [0007](0007-factory-auth-and-cost.md) | Factory uses a Console API key with a spend limit; no model gateway | factory cost, auth |
| [0008](0008-public-repo.md) | Public repo; agents run only for the owner | workflow triggers, secrets |
| [0009](0009-windows-first-chrome-web-store.md) | Windows first; Chrome Web Store, unlisted (Firefox: ADR 0024) | store, permissions |
| [0010](0010-offline-alerts-pg-cron.md) | Offline detection with pg_cron (e-mail part superseded by 0016) | scheduled jobs |
| [0011](0011-supabase-migrations-ci.md) | Migrations applied by CI on merge | migrations |
| [0012](0012-rate-limit-ip-hmac.md) | Pairing rate limit with a keyed IP hash, 10 minutes | pairing, any IP data |
| [0013](0013-claude-as-delegated-gate.md) | Claude is the delegated spec and build gate | gates, merges |
| [0014](0014-factory-cost-tuning.md) | Sonnet specs, one review per PR, turn caps | factory cost |
| [0015](0015-self-fixing-factory.md) | Arbiter (now debugger), watchdog, platform notes | factory self-repair |
| [0016](0016-digest-emails.md) | Digest e-mails (daily 08:00 / weekly Monday) replace per-incident e-mails | alerts, e-mail, family settings |
| [0017](0017-factory-upgrade-specs-verify-scheduler.md) | Source-of-truth specs, verify gate, scheduler, two-stage review, debugger, hidden acceptance tests, hooks | factory workflows |
| [0018](0018-factory-light-mode.md) | Light mode (`FACTORY_MODE`): no hidden tests, verifier or spec-PR review, one review stage, lower turn caps (replaced by step time limits in 0019); `full-mode` label per issue | factory cost, factory workflows |
| [0019](0019-factory-waste-cuts.md) | Step time limits instead of turn caps, spec lint, specs validated in CI, docs queue, Dependabot auto-merge for patch/minor | factory cost, factory workflows, merges |
| [0020](0020-weekly-usage-report.md) | Weekly usage report e-mail: opt-in per family, computed on demand, claim in `digest_runs` | e-mail, family settings, stored data |
| [0021](0021-e2e-tests-local-supabase.md) | E2E tests on a local Supabase stack (Docker) with generated, revertable stage data; Playwright | testing, e2e data |
| [0022](0022-design-review-and-architecture-check.md) | Risk tier for specs; design template and an architect review (Opus) on risky specs only; weekly architecture check posted as an `architecture` issue | factory workflows, spec gate, factory cost |
| [0023](0023-coverage-ratchet.md) | Coverage minimums per area in `vitest.config.ts`, raised automatically and enforced in CI and the factory gate (`@vitest/coverage-v8`) | testing, CI, factory workflows |
| [0024](0024-firefox-unlisted-amo-self-hosted.md) | Firefox: same extension, unlisted AMO-signed add-on hosted on our domain, force-installed by policy; lost site access reported as one yes/no heartbeat value | Firefox, install, store, permissions, anything the extension sends |
| [0025](0025-site-access-incidents.md) | Site-access incidents per device, written by trigger, kept 90 days | site access alerts, digest, stored data |
| [0026](0026-family-custom-categories.md) | Family custom categories in new tables (no constraint changes); new optional rules-contract fields old extensions ignore | categories, limits, blocks, rules contract |
| [0027](0027-several-parents-per-family.md) | A family can have more than one parent (same rights); invites store the invited e-mail for up to 14 days or until accepted | parents, auth, family data, stored data, e-mail |

Factory decisions (0006, 0007, 0013–0015, 0017–0019, 0022, 0023) now continue in [nhanquy-tran/ai-factory docs/decisions](https://github.com/nhanquy-tran/ai-factory/tree/main/docs/decisions); these files stay as history.
