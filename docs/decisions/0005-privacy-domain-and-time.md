# 0005. Collect only domain and time

Date: 2026-11-17. Status: accepted.

## Decision
The extension sends only the registrable domain (e.g. `youtube.com`), active seconds per minute, blocked attempts (domain only) and browser/OS name. Never full URLs, page titles, content, searches, keystrokes or screenshots.

## Consequences
- Simpler privacy story for parents, kids and the Chrome Web Store review.
- Category is derived from the domain only, so e.g. YouTube homework vs. entertainment cannot be told apart. Acceptable for MVP.

## Amendment 2026-11-17
The extension may also send its own version string (`extensionVersion`, at most 32 characters) next to the browser and OS name. It describes the installed software, not the child or their activity, and the devices page shows it so parents and support can see outdated extensions. Everything else in this ADR is unchanged.

## Amendment 2026-12-01: hostnames for a short list (owner approved 1 Dec 2026, #240)
For the registrable domains in `SERVICE_DOMAINS` (`packages/shared/src/site.ts`: `google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com`, `yahoo.com`), the extension sends the hostname reduced to one label in front of the registrable domain (`docs.google.com`, not `a.b.docs.google.com`; `www.google.com` is sent as `google.com`). Every other site is still sent as its registrable domain. Never paths, full URLs, titles or anything else.

Why: these domains host unrelated services (Docs, Gmail, Classroom, Search; Outlook, OneDrive; Music, Support), so parents could not tell schoolwork from the rest and the built-in categories for those services never applied. The list is short on purpose; adding a domain widens what is collected and needs the owner. The server stores a usage entry only when its domain is already in this reduced form, so it never keeps a deeper hostname. The privacy policy page and the FAQ state it.
