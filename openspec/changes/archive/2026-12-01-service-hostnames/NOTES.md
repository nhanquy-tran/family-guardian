# Notes

Docs updated in this change: `docs/decisions/0005-privacy-domain-and-time.md` (amendment), `docs/decisions/README.md`, `docs/architecture.md`, `docs/chrome-web-store.md` (description text).

Owner steps: publish extension 0.4.0 to the Chrome Web Store (paste the updated description) and sign it on AMO. Until then devices keep sending registrable domains, which the server keeps accepting.

Known limit: a limit rule on a registrable domain excludes only seed hostnames of other categories; a hostname known only from a family override or today's usage is not excluded.
