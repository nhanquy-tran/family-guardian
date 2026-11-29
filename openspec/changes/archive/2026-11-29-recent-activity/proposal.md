Depends on: none
Touches: recent-activity

# Overview shows the last 12 hours per child (#210)

## Why
After signing in, the overview shows only a focus score (#210, owner exploration on 29 Nov). A parent first wants to know when the child was last online, on which browser, and what they did recently.

## What changes
- A `recent-activity` module builds, per child, the last connection (latest device heartbeat and its browser), whether a browser is active now, active time in the last 12 hours, the top sites with their category, time per category, and blocked attempts by site.
- The overview shows one "Last 12 hours" card per child above the focus score, with links to usage and rules.

## Out of scope
New stored data, new SQL functions, alerts, history beyond 12 hours.
