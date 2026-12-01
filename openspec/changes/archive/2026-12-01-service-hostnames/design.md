# Design: hostnames for multi-service sites (#240)

## Domain list
`SERVICE_DOMAINS` in `packages/shared/src/site.ts`: `apple.com`, `google.com`, `live.com`, `microsoft.com`, `office.com`, `yahoo.com`. Each hosts several unrelated services a child uses (Docs vs Search, Outlook vs OneDrive, Music vs Support, Mail vs News). `microsoftonline.com` (sign-in only) and `youtube.com` (one service) are left out. The list is short on purpose: every entry widens what is collected (ADR 0005 amendment), so additions need the owner.

## Reported site
`reportedSiteOfUrl(url)` parses the URL (http/https only, else null), lowercases the hostname and drops a trailing dot, then `reportedSite`:
1. `registrable = registrableDomain(host)` (unchanged rules: IPs, `localhost` and two-label hosts as they are).
2. If `registrable` is not in `SERVICE_DOMAINS`, or the host is the registrable domain, return `registrable`.
3. Otherwise take the label directly in front of the registrable domain; `www` gives `registrable`, anything else `label.registrable`.

`reportedSite(hostname)` runs the same on `https://<hostname>/`, so IDN input is reduced to punycode by the URL parser, like `registrableDomain`.

## Server validation
`keepEntry` adds `reportedSite(domain) === domain` to the existing pattern check. It accepts every registrable domain an installed 0.3.x extension sends and every one-label service hostname, and skips `www.google.com`, `a.docs.google.com` and `foo.example.com` (accepted today by the pattern alone; no extension ever sends them, so this only narrows what can be stored). Blocked attempts keep the pattern check only: the extension reports the parent's rule domain, which may be any host (for example `news.bbc.co.uk`).

## Categories
`categorize` already walks the host up to the registrable domain with overrides first (most specific override, even over a more specific seed entry), then the seed. So a family override on `google.com` covers every `google.com` hostname that has no override of its own, and `docs.google.com` falls back to `google.com` when nothing lists it. No signature change (keeps #239's merge small). New seed entries (seed stays within 140 to 170):

| Host | Category | Why |
|---|---|---|
| `gmail.com` | communication | same as `mail.google.com` |
| `chat.google.com` | communication | same as `meet.google.com` |
| `photos.google.com` | entertainment | browsing personal photos and videos is leisure, not schoolwork |
| `maps.google.com` | productivity | a tool, like Drive or Calendar |
| `translate.google.com` | education | language homework |
| `scholar.google.com` | education | academic search |
| `outlook.office.com` | communication | Outlook mail, like `outlook.live.com` |
| `music.apple.com` | entertainment | like `spotify.com` |

Existing seed entries already cover `mail`, `docs`, `drive`, `sheets`, `slides`, `calendar`, `meet`, `classroom` and `news.google.com`, `teams.microsoft.com`, `outlook.live.com`, `onedrive.live.com`, `mail.yahoo.com`.

## Blocking and limits
- Manual block rules are unchanged: DNR `requestDomains` matches subdomains, so a block on `google.com` blocks every Google hostname and a block on `docs.google.com` only that one. The rules contract does not change.
- Limits count each hostname under its own category (`addUsage` already calls `categorize` per entry).
- A limit rule on a registrable domain (for example `google.com` seen today as `other`) would block `classroom.google.com` too. `buildLimitRules` adds `excludedRequestDomains` with the seed hosts under that domain that are not limit-blocked themselves (supported by Chrome and Firefox DNR). Override-only or seen-only hostnames under it are not excluded (rare; accepted).

## Compatibility
Installed 0.3.x extensions keep sending registrable domains, which the server keeps accepting; the rules response is unchanged. Extension version 0.4.0. No migration: `usage_minutes.domain` and `block_events.domain` already hold any host.
