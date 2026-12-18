# Site bans

The owner's Accounts tab writes the existing Firebase timestamp at bans/<uid>. Unban removes that value. No IP blacklist needs to be cleared. A separate active ban on the same network still applies.

Cloudflare Pages runs functions/_middleware.js on jaxxed.cc and jaxxedarchive.pages.dev. The production ACCESS binding points to jaxxed-site-access in Cloudflare D1. The schema is in schema.sql. Keep its randomly generated salt private and stable. The service verifies Firebase ID tokens through the project's accounts:lookup endpoint before associating accounts with the Cloudflare-provided address. It checks individual bans using the existing public single-UID read rule. Only the owner may change bans and use the link status API.

The site on GitHub Pages (jaxxedarchive.com) uses the cross-origin browser check. Static hosts cannot force clients to run JavaScript. For server protection there, move the domain to the same Cloudflare Pages project or proxy it through a trusted server. Backup mirrors have no dedicated server enforcement.

The visits table holds keyed hashes of public addresses, account IDs and last-seen times. Notify visitors about this processing. An address is blocked if linked within 30 days before the account was banned or while banned. Unban immediately releases the restriction on subsequent checks. The history remains until pruned. Periodically remove old inactive links for unbanned accounts. Signed-in clients check periodically and when signing in. Previously unseen addresses cannot be identified until a signed-in visit. A site block cannot stop someone signing up directly through Firebase's public API.

Test using Node 24 with node --test moderation/access.test.cjs. For live checks use a test account on a separate network from the owner. Check that the owner panel reports a link, ban the test player, verify private browsing on that network returns HTTP 403, then unban and reload. If you block your own shared network, use a different connection or remove the affected bans/<uid> value in the Firebase console.
