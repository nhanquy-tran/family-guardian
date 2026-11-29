## ADDED Requirements

### Requirement: School hosts are built-in on the category map
`describeDomain` SHALL report a host that the school rule categorises as source `built-in` with built-in category `education`.

#### Scenario: Visited school site
File: `apps/web/src/lib/category-map.test.ts`
- **WHEN** `describeDomain("vinschool.edu.vn")` runs with no overrides
- **THEN** the category and built-in category are `education` and the source is `built-in`
