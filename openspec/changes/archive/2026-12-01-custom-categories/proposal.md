Depends on: none
Touches: custom-categories, category-overrides, daily-limits, site-blocking, limit-enforcement, limit-badge, usage-dashboard, recent-activity, weekly-report

# Parents create their own categories (#239)

## Why
The 9 built-in categories do not fit every family: a parent wants "School videos" apart from Entertainment, with its own daily limit or block. The owner approved the design on 1 Dec 2026.

## What changes
- A parent creates, renames and deletes categories of the family (name 1 to 40 characters, unique per family ignoring case, at most 30) in a small "Your categories" card on the Categories page.
- Custom categories appear in every category picker: Move to, Block a category, the daily limits rows and the website filter. They read as their name with one neutral colour.
- Sites move into a custom category like any other move. Deleting a category moves its sites back to built-in and removes its limits and blocks, in one statement (database cascades).
- Daily limits and category blocks work on custom categories in the dashboard and in the extension (0.4.0): limits are enforced, the badge counts down, the block page names the category.
- Reports show custom categories: usage page, overview recent activity (By category, top-site pills), today's limits card and the weekly report.
- Database (ADR 0026): new table `family_categories`, a nullable `domain_categories.custom_category_id`, new tables `child_custom_category_limits` and `child_custom_category_blocks`, all with family-scoped RLS. No existing constraint changes.
- Rules contract: new optional fields `customCategories`, `customOverrides`, `customLimits`, and `otherCustomUsage` in the heartbeat and rules responses. Installed extensions ignore them; custom values never enter `limits`, `categoryOverrides` or `otherUsage`. Blocks need no new field: they arrive as `domains`.

## Out of scope
Homework categories for the focus score (built-in only). Colours per custom category. Moving a built-in category's sites in bulk. Anything new collected from the child (ADR 0005 unchanged).
