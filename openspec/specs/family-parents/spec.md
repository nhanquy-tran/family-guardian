# family-parents Specification

## Purpose
A family can have more than one parent with the same rights: a parent invites another adult by their Google e-mail, the invited person joins the family, and parents list and remove each other (ADR 0027).

## Requirements

### Requirement: Invites are stored per family
Table `family_invites` SHALL hold invites with `email` trimmed, lower-case, at most 254 characters and shaped `x@y.z`, and `expires_at` 14 days after creation. A family SHALL have at most one open invite per e-mail, at most 5 unexpired open invites, and none for an existing parent. RLS SHALL let a parent of the family select, insert (with `invited_by = auth.uid()`) and delete; nobody SHALL update from the client. The migration SHALL be additive.

#### Scenario: E-mail shape
File: `supabase/tests/family-invites.test.ts`
- **WHEN** a parent inserts `""`, `"Mixed@Example.com"`, `" a@b.co"`, `"no-at.example"`, `"a@b"` or a 255-character address
- **THEN** each insert fails, and `"lan@example.com"` succeeds

#### Scenario: One open invite per e-mail, five per family
File: `supabase/tests/family-invites.test.ts`
- **WHEN** a parent invites the same e-mail twice
- **THEN** the second insert fails with `23505`
- **AND** after 5 open invites a sixth fails with `23514`
- **AND** an expired open invite for the same e-mail does not block a new one

#### Scenario: Existing parent cannot be invited
File: `supabase/tests/family-invites.test.ts`
- **WHEN** a parent invites the e-mail of a parent of the same family (also with other letter case before normalising)
- **THEN** the insert fails with `23505`

#### Scenario: Family-scoped access
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** families A and B with one invite each
- **WHEN** parent A selects, deletes or inserts invites
- **THEN** A sees and deletes only A's invite, an insert into B or with another `invited_by` fails, updates fail with a permission error, and setting `expires_at` or `accepted_at` on insert fails
- **AND** `anon` sees nothing

### Requirement: An invited new user joins the inviting family
When a user is inserted into `auth.users` whose e-mail (case-insensitive) matches an open, unexpired invite, `handle_new_user()` SHALL add the user as a parent of that family (the newest invite wins) and mark the invite accepted, and SHALL NOT create a family. Without such an invite it SHALL behave as before.

#### Scenario: New user with an invite
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** family A invited `lan@example.com`
- **WHEN** a user with e-mail `Lan@Example.com` is inserted
- **THEN** the user's `parents` row has family A, the invite has `accepted_at` set, and no new family exists

#### Scenario: Expired invite is ignored
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** an invite whose `expires_at` has passed
- **WHEN** the invited user is inserted
- **THEN** the user gets a new family of their own

### Requirement: A signed-in user accepts an invite
`accept_family_invite()` SHALL match the caller's `auth.users` e-mail and return `joined`, `no_invite` or `family_not_empty`. It SHALL join only when the caller's family has no children (so no devices) and no other parent: it moves the caller, marks the invite accepted and deletes the empty family. `pending_family_invite()` SHALL return the inviting family's name exactly when a join would succeed.

#### Scenario: Joins from an empty family
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** user U with an empty family E and an open invite from family A
- **WHEN** U calls `pending_family_invite()` and then `accept_family_invite()`
- **THEN** the first returns A's name, the second returns `joined`, U is a parent of A, E no longer exists and the invite is accepted

#### Scenario: Family with data cannot join
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** U's family has a child, or another parent
- **WHEN** U calls both functions
- **THEN** `pending_family_invite()` returns no row and `accept_family_invite()` returns `family_not_empty` and nothing changes

#### Scenario: No invite
File: `supabase/tests/family-invites.test.ts`
- **WHEN** a user without an invite, or with only an expired invite, or without a session calls `accept_family_invite()`
- **THEN** it returns `no_invite`

### Requirement: Parents list and remove each other
`family_parents()` SHALL return `user_id`, `email` and `joined_at` for each parent of the caller's family only. `remove_family_parent(p_user_id)` SHALL return `removed` and move that parent of the caller's family into a new empty family of their own, `self` when called with the caller's own id, and `not_found` for anyone outside the family or without a session; in every case other than `removed` nothing changes.

#### Scenario: List
File: `supabase/tests/family-invites.test.ts`
- **WHEN** parent A1 of a family with parents A1 and A2 calls `family_parents()`
- **THEN** it returns both e-mails and no parent of another family; `anon` cannot execute it

#### Scenario: Remove
File: `supabase/tests/family-invites.test.ts`
- **WHEN** A1 removes A2
- **THEN** it returns `removed`, A2 is a parent of a new family with no children, and A1 no longer sees A2's data in `family_parents()`
- **AND** A1 removing themselves returns `self`, and removing a parent of family B returns `not_found`, with no change

### Requirement: Accepted and expired invites are purged
`purge_family_invites()` SHALL delete accepted invites and invites past `expires_at`, and SHALL be executable only by the service role; a daily pg_cron job SHALL call it (guarded where pg_cron is missing).

#### Scenario: Purge
File: `supabase/tests/family-invites.test.ts`
- **GIVEN** an accepted, an expired and an open invite
- **WHEN** the service role calls `purge_family_invites()`
- **THEN** only the open invite remains, and a parent cannot call the function

### Requirement: Parents card on the Settings page
The Settings page SHALL show a "Parents" card listing each parent's e-mail and join date (the caller marked "you"), open unexpired invites with "Cancel", an invite form with one e-mail field, and "Remove" for each other parent, which first shows a confirmation naming the person. A read failure SHALL show "Could not load parents" and no list. Errors SHALL be readable messages.

#### Scenario: Card content
File: `apps/web/src/components/parents-card.test.ts`
- **GIVEN** parents `me@example.com` (the caller) and `other@example.com`, and an invite for `new@example.com`
- **WHEN** the card renders
- **THEN** it shows both e-mails, "you" next to the caller only, a Remove link for the other parent only, the invite with a Cancel form, and an invite form whose e-mail input is not `type="email"`

#### Scenario: Remove needs confirmation
File: `apps/web/src/components/parents-card.test.ts`
- **WHEN** the card renders with `confirmRemoveId` of the other parent
- **THEN** an alert dialog names `other@example.com` and holds the only form posting the remove action

#### Scenario: Load failure
File: `apps/web/src/components/parents-card.test.ts`
- **WHEN** the card renders with a failed load
- **THEN** it shows "Could not load parents" and no parent list

#### Scenario: Lib reads and writes
File: `apps/web/src/lib/family-parents.test.ts`
- **WHEN** the lib functions run against a fake client
- **THEN** `loadFamilyParents` calls `family_parents` and selects open, unexpired invites, and any error gives `{ ok: false }`
- **AND** `inviteParent` normalises the e-mail, rejects an invalid one before the database, inserts `{ family_id, email, invited_by }`, and maps `23505` to `already-invited`, `23514` to `too-many` and anything else to `failed`
- **AND** `cancelInvite` and `removeParent` report `failed` when nothing matched, and `removeParent` maps `self`

### Requirement: Invite e-mail
After an invite is saved, one e-mail SHALL be sent to the invited address with the subject "You were invited to Family Guardian" and the text "<inviter's e-mail> invited you to follow <family name> on Family Guardian. Sign in with Google as <invited e-mail> at <APP_URL>/login". When the mailer is not configured or sending fails, the invite SHALL stay and the page SHALL show the sign-in link for the parent to share.

#### Scenario: Mail sent
File: `apps/web/src/lib/family-parents.test.ts`
- **WHEN** `inviteParent` saves an invite with a working mailer
- **THEN** the mailer got one message with that text and the result is `{ ok: true, mailed: true }`

#### Scenario: Mail fails
File: `apps/web/src/lib/family-parents.test.ts`, `apps/web/src/app/dashboard/settings/actions.test.ts`
- **WHEN** the mailer fails or is missing
- **THEN** the result is `{ ok: true, mailed: false }`, no delete happens, and the action redirects to `?invited=nomail`, where the card shows the sign-in link

### Requirement: Invite banner on the overview
On the overview page, a user for whom `pending_family_invite()` returns a family SHALL see "You were invited to join <family name>" with a "Join" button posting `acceptInviteAction`, which calls `accept_family_invite()` and redirects to `/dashboard` on `joined` or shows a readable error otherwise.

#### Scenario: Banner
File: `apps/web/src/components/invite-banner.test.ts`, `apps/web/src/app/dashboard/pages.test.tsx`
- **WHEN** the overview renders with a pending invite from "Nguyen family"
- **THEN** it contains "You were invited to join Nguyen family" and a Join button; without an invite there is no banner

#### Scenario: Join action
File: `apps/web/src/app/dashboard/actions.test.ts`
- **WHEN** `acceptInviteAction` runs and the RPC returns `joined`, `family_not_empty`, `no_invite` or an error
- **THEN** it redirects to `/dashboard`, `/dashboard?invite_error=family_not_empty`, `/dashboard?invite_error=no_invite` and `/dashboard?invite_error=failed`
