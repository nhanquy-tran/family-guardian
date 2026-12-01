Depends on: none
Touches: recent-activity, digest-emails

# Last 24 hours on the overview and in the daily digest (#238)

## Why
The owner (1 Dec) wants the per-child activity card to cover a full day, and the same card in the daily digest e-mail so a parent sees it without opening the dashboard.

## What changes
- The overview card covers the last 24 hours instead of 12 ("Last 24 hours").
- The digest gets an HTML part with the same card per child for its period (the previous local day, or the week), plus the incidents and the focus score. The text part adds the last connection, blocked attempts and time per category.
- `DigestSource` reads the family's category overrides, the children's devices and the blocked attempts of the period.

## Out of scope
An image of the card (e-mail-safe HTML instead, the owner's choice). Changing the digest period or schedule.
