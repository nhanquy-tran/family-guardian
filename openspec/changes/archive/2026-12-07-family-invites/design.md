# Design: invite a second parent (#251)

Decision record: ADR 0027.

## Data
`family_invites (id, family_id, email, invited_by, created_at, expires_at, accepted_at)`:
- `email` is trimmed, lower-case, at most 254 characters and has the shape `x@y.z` (check constraint). The web lib normalises before insert.
- Open = `accepted_at is null`. A partial unique index on `(family_id, email) where accepted_at is null` allows one open invite per e-mail. Expired open rows would block a new invite, so the insert guard removes an expired open invite for the same family and e-mail first.
- Insert guard (`before insert` trigger, security definer, advisory lock per family): rejects an e-mail that already belongs to a parent of the family (`23505`), and a sixth unexpired open invite (`23514`).
- RLS: select, insert and delete for a parent of the family; insert also needs `invited_by = auth.uid()`. Grants: `select, delete` and `insert (family_id, email, invited_by)` only, so a client cannot set `expires_at` or `accepted_at`, and nothing can be updated from the client.
- `purge_family_invites()` deletes accepted and expired rows; pg_cron runs it daily (guarded for PGlite). An accepted invite's e-mail then lives only in `auth.users` and the `parents` row.

## Joining
All matching uses the e-mail from `auth.users` (Google-verified, ADR 0004), lower-cased. When several families invite the same e-mail, the newest open invite wins everywhere.
- `handle_new_user()` (`create or replace`): with an open, unexpired invite the new user gets a `parents` row in the inviting family and the invite is marked accepted (`for update` on the invite row). Otherwise it creates a family as before.
- `accept_family_invite()` returns `joined`, `no_invite` or `family_not_empty`. It locks the caller's current family row (`for update`, which also blocks concurrent inserts of children or parents through their foreign keys), joins only when that family has no children (devices belong to children, so none either) and no other parent, moves the `parents` row (`created_at = now()` so the join date is right), marks the invite accepted and deletes the empty family (its settings and categories go with it). Without a session it returns `no_invite`.
- `pending_family_invite()` returns the inviting family's name only when `accept_family_invite()` would join, so the banner never offers a join that fails.

## Parents
- `family_parents()` returns `user_id, email, joined_at` for the caller's family (`auth.users` is not readable through RLS).
- `remove_family_parent(p_user_id)` returns `removed`, `self` or `not_found`. It locks the family row, then re-checks that the caller is still in the family (two parents removing each other at once: the second call finds the caller gone and returns `not_found`, so the family always keeps a parent). The removed person gets a new empty family (named from their Google name, else "My family") so their next sign-in still works.
- Same rights (owner decision): any parent can invite, cancel and remove any other parent, including the one who invited them.

## Web
- `src/lib/family-parents.ts` takes the Supabase client (and a mailer) as parameters. Errors map to readable messages; any read failure shows "Could not load parents" instead of an empty list.
- E-mail: after a saved invite, one message through the existing Resend mailer: "<inviter> invited you to follow <family> on Family Guardian. Sign in with Google as <invited> at <APP_URL>/login". Missing `RESEND_API_KEY`/`ALERT_FROM_EMAIL` or a failed send keeps the invite and the page shows the link to share. `APP_URL` falls back to `SITE_URL`.
- The e-mail input is `type="text"` with `inputMode="email"`: `type="email"` is banned in the source by the no-password test (ADR 0004).
- Banner on the overview page, above the header; "Join" posts to `acceptInviteAction`.

## Risks
- An invited new user joins automatically at first sign-in, without a confirm step. That is the intent of the invite; the e-mail tells them.
- A parent can remove the parent who invited them. Accepted with "same rights".
