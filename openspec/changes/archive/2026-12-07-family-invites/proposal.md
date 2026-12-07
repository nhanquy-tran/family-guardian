Depends on: none
Touches: family-parents, database-schema, privacy-policy

# Invite a second parent to the family (#251)

## Why
Today every Google account that signs in gets its own family, so the other parent of a child cannot see the same reports or change the same rules. The owner approved on 7 Dec 2026 that a parent can invite a second adult by their Google e-mail address, and that the invited person joins as a full parent with the same rights (not a view-only role).

## What changes
- Database: a new table `family_invites` (invited e-mail, 14-day expiry, family-scoped RLS, at most one open invite per e-mail and 5 per family). `handle_new_user()` is replaced: a new user with an open invite joins the inviting family instead of getting a new one. New RPCs `accept_family_invite()`, `pending_family_invite()`, `family_parents()` and `remove_family_parent(user_id)`; a daily purge removes accepted and expired invites.
- Settings page: a "Parents" card lists the parents (the caller marked "you"), open invites with "Cancel", an invite form and "Remove" with a confirmation step.
- After an invite is saved, one e-mail goes through Resend with the sign-in link. If it fails, the invite stays and the page asks the parent to share the link.
- Overview page: a user whose own family is empty and who has an open invite sees "You were invited to join <family name>" with a "Join" button.
- Privacy: ADR 0027 and the privacy policy say that the invited e-mail is stored for up to 14 days or until accepted, and that every parent of a family sees the same data.

## Out of scope
Roles or view-only parents. Leaving a family on your own (another parent removes you). Moving a family with children into another family (a parent whose family has data cannot join; they get `family_not_empty`). Changes to digests: they already go to every parent of the family. Nothing new is collected from the child (ADR 0005 unchanged). The privacy policy exists only in English.
