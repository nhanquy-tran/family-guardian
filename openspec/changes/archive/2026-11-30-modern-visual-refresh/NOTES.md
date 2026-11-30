Built locally in the gate session from design proposal v1, which the owner chose on 30 Nov over a second option in the Zühlke style.

## Docs to update
- `docs/design/style-guide.md`: rewritten in this change (tokens, fonts, `PageHeader`, components).
- `docs/architecture.md`: the overview heading shows today's date in the family timezone and who is online now (`onlineSummary` in `src/lib/recent-activity.ts`).
- The factory control pane (in `nhanquy-tran/ai-factory`) deploys a copy of `tokens.css`; it now names Archivo and Source Code Pro first and falls back to system fonts until the pane links them.
