Depends on: none
Touches: domain-categories, activity-tracking, device-heartbeat, limit-enforcement, block-enforcement, category-overrides, privacy-policy, public-site

# Hostnames for multi-service sites like docs.google.com (#240)

## Why
Google, Microsoft, Apple and Yahoo run very different services under one registrable domain. Today Docs, Gmail, Classroom and Google search all arrive as `google.com`, so a parent cannot tell homework from anything else, the built-in categories for `docs.google.com` or `classroom.google.com` never apply to real usage, and a limit on `other` can count a child's schoolwork. The owner approved on 1 Dec 2026 (issue #240): "Hostnames for a short list".

## What changes
- ADR 0005 amendment: for the registrable domains in `SERVICE_DOMAINS` (`google.com`, `microsoft.com`, `live.com`, `office.com`, `apple.com`, `yahoo.com`) the extension sends the hostname reduced to one label in front of the registrable domain (`docs.google.com`, never `a.b.docs.google.com`); `www.` collapses to the registrable domain. Everything else stays the registrable domain. Never paths, URLs or titles.
- `@fg/shared`: `reportedSite(hostname)` and `reportedSiteOfUrl(url)`; built-in categories for common service hostnames (Gmail, Chat, Photos, Maps, Translate, Scholar, Outlook on office.com, Apple Music).
- Extension 0.4.0: the tracker reports `reportedSiteOfUrl`. Limit rules on a registrable domain leave out built-in hostnames under it that are in another category.
- Server: a usage entry is kept only when its domain is already a reported site (`reportedSite(domain) === domain`), so `docs.google.com` is accepted and `foo.example.com` or `a.docs.google.com` are skipped. Registrable domains from installed 0.3.x extensions keep working. Blocked attempts keep today's check (they carry the parent's rule domain).
- Privacy page and FAQ (en, vi, zh) say so.

## Out of scope
Grouping hostnames on dashboards or in the digest (each hostname is its own site), new tables or migrations, changes to the rules contract, other multi-service domains.
