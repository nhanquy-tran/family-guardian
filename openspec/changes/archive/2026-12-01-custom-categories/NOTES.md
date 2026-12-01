# Notes

Docs to update:
- `docs/architecture.md`: the rules contract gains `customCategories`, `customOverrides`, `customLimits` and `otherCustomUsage` (ADR 0026); new tables `family_categories`, `child_custom_category_limits`, `child_custom_category_blocks`.
- Parent help / FAQ: how to make a category and what deleting it does.
- Release note for extension 0.4.0 (custom category limits and badge; Chrome Web Store and Firefox upload by the owner).

Verify on production after merge: the migration applies (ADR 0011), and a parent of a family without custom categories sees no change.
