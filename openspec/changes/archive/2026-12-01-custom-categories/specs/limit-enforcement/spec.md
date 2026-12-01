## ADDED Requirements

### Requirement: Custom category limits are enforced
From extension 0.4.0 a rules sync SHALL add `customLimits` to the stored limits and `customOverrides` to the stored overrides (key: category id), store the names as `rulesCustomNames`, and store `otherCustomUsage` (empty for the day when a response has `otherUsage` without it). Usage SHALL be counted per key, and a used-up custom limit SHALL block every site of the category until local midnight. Re-pairing SHALL clear the new keys.

#### Scenario: Sync and block
File: `apps/extension/lib/custom-categories.test.ts`
- **GIVEN** 1800 s today in "School videos" with a 30 min limit
- **WHEN** the rules sync
- **THEN** the stored limits, overrides and names include the category, and youtube.com and vimeo.com get redirect rules with `c=<id>`

#### Scenario: Other devices count
File: `apps/extension/lib/custom-categories.test.ts`
- **WHEN** local custom seconds are 1500 and another device's are 300 against a 30 min limit
- **THEN** the category's sites are blocked; a stored value of another day counts as empty

### Requirement: The block page names a custom category
`describeBlock(search, customNames)` SHALL return `Daily limit for <name> reached` when `c` is a custom id, with the name from the stored `rulesCustomNames`, or `Daily limit for this category reached` when it is not known. A value that is neither a built-in category nor an id SHALL give the generic text.

#### Scenario: Custom block text
File: `apps/extension/lib/custom-categories.test.ts`
- **WHEN** the page opens with `c=<id>` with and without the stored name, and with `c=music`
- **THEN** the texts are "Daily limit for School videos reached", "Daily limit for this category reached" and "This site is blocked"
