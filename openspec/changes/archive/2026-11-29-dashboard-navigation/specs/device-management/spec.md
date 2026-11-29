## ADDED Requirements

### Requirement: Device activity badge
`deviceActivity(lastSeenAt, now)` SHALL return `active` when `deviceStatus` is `online`, `idle` when `lastSeenAt` is under 15 minutes before `now` (the offline-alert window), and `offline` otherwise or when never seen.

#### Scenario: Three states
File: `apps/web/src/lib/devices/status.test.ts`
- **WHEN** `deviceActivity` is called with now `2026-11-17T10:00:00Z` and last seen `09:59:00Z`, `09:57:00Z`, `09:45:00.001Z`, `09:45:00Z` and null
- **THEN** it returns `active`, `idle`, `idle`, `offline` and `offline`

## MODIFIED Requirements

### Requirement: Devices page markup
`DeviceList` SHALL show per child its name, and per device its label, browser, OS, extension version (`unknown` when null), last seen text and a status badge from `deviceActivity` (`data-status` `active` "Active now", `idle` "Not active", `offline` "Offline"); a rename form and a Remove link; a confirmation panel for `confirmRemoveId`; "No devices yet" with a link to `/dashboard/children`; and the message for an error code.

#### Scenario: Online and offline devices rendered
- **GIVEN** child "Lan" with device A (`name` null, `chrome`, `Windows`, version `0.1.0`, last seen `09:58:00Z`) device B (`name` "Old PC", `edge`, `Windows`, version null, last seen `09:50:00Z`) and device C (`name` "Spare", `firefox`, `Windows`, version `0.3.0`, last seen `09:40:00Z`) (`device-list.test.ts`)
- **WHEN** `DeviceList` is rendered with `now` 10:00:00Z
- **THEN** the markup contains "Lan", "Chrome on Windows", "0.1.0", "2 min ago", "Old PC", "unknown", "10 min ago"
- **AND** it contains one `data-status="active"` with text "Active now", one `data-status="idle"` with text "Not active" and one `data-status="offline"` with text "Offline"
- **AND** it does not contain the text "Online"

#### Scenario: Rename and remove controls
- **WHEN** `DeviceList` is rendered with one device `d1` (`device-list.test.ts`)
- **THEN** the markup contains a hidden input `name="deviceId"` with `value="d1"`, an input `name="name"` with `maxLength` 40 and a "Rename" button
- **AND** a link "Remove" with `href="/dashboard/devices?remove=d1"`
- **AND** it does not contain "Yes, remove" or "usage history will be deleted"

#### Scenario: Remove confirmation names device and child
- **GIVEN** child "Lan" with device `d1` named "Old PC" and device `d2` named "New PC" (`device-list.test.ts`)
- **WHEN** `DeviceList` is rendered with `confirmRemoveId` `"d1"`
- **THEN** the markup contains one panel with "Old PC", "Lan", "delete the device and its usage history" and "cannot be undone"
- **AND** a "Yes, remove" button inside a form with a hidden input `name="deviceId"` and `value="d1"`
- **AND** a "Cancel" link with `href="/dashboard/devices"`
- **AND** "Yes, remove" appears exactly once, and `d2` has only its "Remove" link

#### Scenario: Confirmation for an unknown device
- **WHEN** `DeviceList` is rendered with `confirmRemoveId` `"zzz"` that matches no device, and with `confirmRemoveId` `null` (`device-list.test.ts`)
- **THEN** neither markup contains "Yes, remove"

#### Scenario: Child without devices
- **WHEN** `DeviceList` is rendered with child "Minh" having no devices (`device-list.test.ts`)
- **THEN** the markup contains "No devices yet" and an `<a` with `href="/dashboard/children"`

#### Scenario: Error messages
- **WHEN** `DeviceList` is rendered with `error` `"invalid-name"`, then `"failed"`, then `"load"` (`device-list.test.ts`)
- **THEN** the markup contains "Name must be 1 to 40 characters.", "Something went wrong. Please try again." and "Could not load devices. Please reload the page." respectively
