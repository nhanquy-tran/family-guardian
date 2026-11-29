## MODIFIED Requirements

### Requirement: Children page markup
`ChildrenList` SHALL render an add form (name input, "Add child" button), and for each child its name, a rename form (name input, "Rename" button), a "Rules & limits" link to `/dashboard/children/<id>/rules`, a "Homework" link, a "Delete" link and a "Pair a device" button. With no children it SHALL show "No children yet". A given `error` string SHALL be shown.

#### Scenario: Children with controls
- **GIVEN** children `Minh` and `An`, no codes, no error and no `confirmDelete`
- **WHEN** a test renders `ChildrenList` (`children-list.test.ts`)
- **THEN** the markup contains `Minh`, `An`, one "Add child" button, two each of "Rename" buttons, "Rules & limits" links and "Delete" links, and two "Pair a device" buttons
- **AND** it does not contain "Block sites"
- **AND** every name input has `maxlength="50"` and `required`

#### Scenario: Empty state and error
- **GIVEN** no children and error `"Name must be 1 to 50 characters"`
- **WHEN** a test renders `ChildrenList` (`children-list.test.ts`)
- **THEN** the markup contains "No children yet" and "Name must be 1 to 50 characters"
- **AND** it contains the "Add child" button
