Depends on: none
Touches: device-management, child-management, site-blocking

# Dashboard navigation: rules and limits easy to find, clearer device status, sites per category (#211)

## Why
From the owner's walk through the dashboard on 29 Nov:
- Daily limits and allowed hours sit at the bottom of a page linked as "Block sites".
- Devices show "Offline" next to "Last seen 4 min ago", which reads as broken.
- Blocking a category doesn't say which sites it covers, and category names are lowercase in the forms.

## What changes
- The child's link and the page title say "Rules & limits".
- Device status has three states. **Active now**: seen under 3 minutes ago. **Not active**: under 15 minutes. **Offline**: 15 minutes or more, the same window as offline alerts.
- The rules page shows up to 4 example sites per category and links to the full list on the Categories page. Category options read capitalised.

## Out of scope
Splitting the rules page into tabs, changing what the offline alert does.
