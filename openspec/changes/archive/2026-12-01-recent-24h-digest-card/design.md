# Design

- **Window:** `WINDOW_MS` is 24 h. A DST day can put three local days in the window, so `usage_timeline` is read for the local days of now minus 24 h, now minus 12 h and now.
- **E-mail HTML:** tables and inline styles only (clients drop stylesheets and CSS variables), so the design tokens are inlined as hex. Category colours come from `CATEGORY_COLORS`. Names and domains are escaped.
- **Period:** the daily digest already covers the previous local day, 24 hours; the card uses that period. Last connection shows the time only when it falls in the period, otherwise date and time.
- **Failure:** overrides are needed for every category shown, so a failed read fails the build and the claim is released (the next run retries). Devices or blocks failing make each child's section "Usage unavailable", like a failed usage read.
- **Reads:** the store uses the service-role client, so every read is filtered by the family's child ids or family id; category and block reads are paged with `.range()`.
