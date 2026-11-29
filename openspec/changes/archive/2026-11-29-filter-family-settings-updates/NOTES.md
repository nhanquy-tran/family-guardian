# Notes

## Docs to update
- `docs/platform-notes.md`: Supabase rejects UPDATE or DELETE without a WHERE clause through the API (`pg_safeupdate`); PGlite tests do not catch it, so always filter.
