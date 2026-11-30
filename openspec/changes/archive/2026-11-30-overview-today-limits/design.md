# Design

- **Day:** the extension counts limits on the family's timezone (`families.timezone`, sent in the rules contract). The card uses the same timezone, falling back to the page's timezone when the family row is missing, so "22 of 60 min" matches what the child sees.
- **Usage:** `usage_by_day(child_id, tz, 1)` sums per domain in SQL; rows are paged with `.range()`. Domains are categorised with `categorize` and the family's overrides (global first, then family), as the rules API and the usage page do.
- **Reads:** only children with a limit need usage; children without one get a "No daily limits" card with a link to set them.
- **Minutes:** used minutes are rounded down so the card never says a limit is reached before the extension does; `reached` compares seconds with `minutes * 60`.
- **Failure:** any failed read returns `{ status: "error" }`; the overview shows "Could not load today's limits." and keeps the other cards.
