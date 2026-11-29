## ADDED Requirements

### Requirement: School hosts default to education
`categorize` SHALL return `education` for a host ending in `.edu` or in `.edu.` followed by two letters, when no override and no seed entry matches it. Overrides and the seed list SHALL still win.

#### Scenario: School hosts are education
File: `packages/shared/src/categories.test.ts`
- **WHEN** `categorize` is called with `vinschool.edu.vn`, `lms.vinschool.edu.vn`, `mit.edu` and `unsw.edu.au`
- **THEN** each returns `education`

#### Scenario: Not every edu-like host
File: `packages/shared/src/categories.test.ts`
- **WHEN** `categorize` is called with `education.com`, `edu.example.com` and `school.edu.games`
- **THEN** each returns `other`

#### Scenario: Overrides still win
File: `packages/shared/src/categories.test.ts`
- **WHEN** `categorize("vinschool.edu.vn", { "vinschool.edu.vn": "games" })` is called
- **THEN** it returns `games`
