# 0026. Monthly mutation testing with Stryker

Date: 2026-11-29. Status: accepted (owner approved 2026-11-29). Issue #222.

## Context
Coverage (ADR 0023) shows which code the tests run, not whether they would notice a wrong change. A line can be fully covered by a test that asserts nothing about it. The test health report of 29 Nov 2026 suggested measuring this on the code where a silent mistake costs most: the shared contracts and categories (`packages/shared`) and the device endpoints (`apps/web/src/lib/device`).

## Decision
- **Tool**: Stryker (`@stryker-mutator/core` with `@stryker-mutator/vitest-runner`), dev dependencies only. It changes one operator or value at a time (a mutant) and runs the related Vitest tests; a mutant no test fails on has "survived".
- **Scope**: `packages/shared/src` and `apps/web/src/lib/device`, in `stryker.config.json`. Widen it only when a run fits the time limit.
- **When**: the `Mutation` workflow runs on the 1st of each month and on demand (with an optional file pattern). It is not a PR check: a full run takes tens of minutes.
- **Output**: the score per file in the job summary, and the HTML report as an artifact. No threshold fails the run. Surviving mutants are read by a person, who either adds a test or accepts them as equivalent.
- **Locally**: `npm run mutation`, or `npx stryker run --mutate <file>` for one file.

## Consequences
- Two dev dependencies. They are kept on the same version, and Dependabot updates them with the other dev dependencies.
- A trial on `packages/shared/src/categories.ts` scored 95.5% (213 of 223 mutants killed). Most survivors were boundary checks on the domain parser.
- Reports and Stryker's sandbox are git-ignored (`reports/mutation/`, `.stryker-tmp/`).
