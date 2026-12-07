# 0027. A family can have more than one parent; invites store the invited e-mail for up to 14 days or until accepted

Date: 2026-12-07. Status: accepted (owner approved 2026-12-07, #251, "same rights" over a view-only role).

## Context
Every Google account that signs in gets its own family (`handle_new_user()`), so the other parent of a child cannot see the same reports or change the same rules. The schema already allows several `parents` rows per family, RLS is per family (`current_family_id()`) and digests already go to every parent of a family. What is missing is a way for a second adult to land in an existing family.

## Decision
- A parent invites another adult by their Google e-mail address. The invite is a row in `family_invites (family_id, email, invited_by, created_at, expires_at, accepted_at)`: one open invite per e-mail and family, at most 5 open per family, 14 days to accept, family-scoped RLS, no client updates.
- The invited person joins as a full parent with the same rights as every other parent: they see the same data, change the same rules, invite and remove parents. There are no roles.
- Joining matches the e-mail of the Google account (ADR 0004, Google-verified): a new user joins in `handle_new_user()`; a user who already signed in joins with `accept_family_invite()` only when their own family is empty (no child, no other parent), which is then deleted. A family with data is never merged.
- A parent removes another parent with `remove_family_parent()`; the removed person gets a new empty family. Nobody removes themselves.
- One invite e-mail is sent through Resend (already a processor for digests). If sending fails the invite stays and the parent shares the sign-in link.
- Retention: the invited e-mail is stored until the invite is accepted or for 14 days; a daily job (`purge_family_invites()`, pg_cron) deletes accepted and expired invites. After joining, the e-mail lives only where every parent's does (Supabase Auth, read through `family_parents()` for the family's parents).

## Consequences
- The privacy policy says that the invited parent's e-mail is stored and that every parent of a family sees the same data.
- Nothing new is collected from the child (ADR 0005 unchanged).
- Any parent can remove the parent who invited them; this is what "same rights" means. A view-only role would need a new decision.
- A new user with an open invite joins automatically at first sign-in, without a confirm step: the invite e-mail tells them which family they join.
