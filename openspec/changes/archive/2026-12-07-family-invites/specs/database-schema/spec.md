## MODIFIED Requirements

### Requirement: Family created on first sign-in
When a row is inserted into `auth.users`, the database SHALL create a new family and a `parents` row linking that user to it, unless the user's e-mail matches an open, unexpired family invite (then the user joins the inviting family, see the `family-parents` spec). The family name SHALL be the user's `full_name` metadata, or `My family` when missing.

#### Scenario: New user gets a family
- **WHEN** a user is inserted into `auth.users` with `raw_user_meta_data` `{"full_name": "Lan Nguyen"}`
- **THEN** exactly one `parents` row exists for that user
- **AND** its family exists with name `Lan Nguyen`

#### Scenario: Missing name
- **WHEN** a user is inserted with empty `raw_user_meta_data`
- **THEN** the user's family is named `My family`

#### Scenario: Two users get two families
- **WHEN** two users are inserted
- **THEN** their `parents` rows reference two different families

#### Scenario: Deleting the user removes the parent row
- **WHEN** a user is deleted from `auth.users`
- **THEN** no `parents` row for that user remains
