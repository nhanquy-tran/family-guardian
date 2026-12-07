# Notes

Docs to update:
- `docs/architecture.md`: new table `family_invites`, RPCs `accept_family_invite`, `pending_family_invite`, `family_parents`, `remove_family_parent`, `purge_family_invites` and the daily cron job `purge-family-invites`; a family can have several parents (ADR 0027).
- Parent help / FAQ (en, vi, zh): how to invite the other parent, what they see, how to remove a parent.

Verify on production after merge: the migration applies (ADR 0011), `select jobname from cron.job` lists `purge-family-invites`, a new Google user without an invite still gets their own family, and an invite e-mail arrives (needs `RESEND_API_KEY`, `ALERT_FROM_EMAIL`, `APP_URL` on Vercel, which the digest already uses).
