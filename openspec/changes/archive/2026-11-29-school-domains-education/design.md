## Decisions
- The rule sits after overrides and the seed list in `categorize`: overrides, then seed, then the school rule, then `other`. A family can still move a school site elsewhere.
- Pattern: the host is `edu`-suffixed (`x.edu`) or ends in `.edu.` plus two letters (`x.edu.vn`, `x.edu.au`). Both are public suffixes for educational institutions.
- `describeDomain` counts a host matched by the rule as `built-in`.
- Block-category expansion stays seed and override based: unknown hosts cannot be listed in advance. Limits still apply to visited school sites, because the extension categorises seen domains.

## Data model
None.

## Contracts
None. The installed extension (0.3.0) keeps counting school sites as Other for limits until its next release ships the shared change; the dashboard and server use the rule at once.

## Failure modes
None new.

## Alternatives
Adding single school domains to the seed list does not scale to every school.

## ADR impact
None.
