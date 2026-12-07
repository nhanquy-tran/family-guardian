Depends on: none
Touches: digest-emails

# Family settings saves name the family

## Why
On production every save of the digest settings and the weekly report failed with "Could not save" (owner, 7 Dec): both sent an UPDATE on families without a filter, which Supabase refuses.

## What changes
Both saves read the caller's family id and update with `.eq("id", familyId)`.
