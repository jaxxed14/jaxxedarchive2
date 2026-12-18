# Site bans

The owner's Accounts tab writes the existing Firebase Realtime Database timestamp at `bans/<uid>`. Unban removes it. The home page and shared account script listen for changes even without a backend. Browser checks can be bypassed. IP enforcement requires the setup below.

## Enable the shared service first

1. In the jaxxedarchive Firebase project, verify your existing Realtime Database rules. Only the owner should be able to write bans. Keep single-account reads for the account listener, including the existing guest check for a remembered ID. Deny all client reads and writes at `siteAccess`. Merge this entry inside the existing rules object, keeping the other rules. A parent grant overrides a child denial, so test with the rules simulator before enabling the service.

       "siteAccess": { ".read": false, ".write": false }

2. In the Vercel project serving jaxxedarchive.vercel.app use the repository root, Node 22 or newer and static site preset (Other). Set production secrets only in the hosting dashboard. Never commit or paste keys into chat.
   * JX_FIREBASE_JSON is the whole JSON key for a dedicated Firebase service account with Realtime Database read/write and Auth user lookup permissions. The backend uses Firebase Admin and bypasses client rules.
   * JX_IP_KEY is a random 32-byte secret encoded as hex. Keep it stable. Changing it disconnects all prior addresses.
   Redeploy with these two values first. Check a POST to https://jaxxedarchive.vercel.app/api/access returns 204 with X-JX-Access set to 1 from a clean IP. Verify the admin panel shows a linked IP after signing in with a test player. No historical IPs can be recovered.
3. Vercel returned MIDDLEWARE_INVOCATION_FAILED with the JavaScript middleware on this project. The middleware is disabled pending a preview test. Copy moderation/vercel.template to middleware.ts in the repo root on a preview branch. Verify both the homepage and /api/access work on Preview before deploying it to production. Check Vercel runtime logs if either returns 500. Set JX_EDGE_KEY to a separate random 32-byte secret encoded as hex on Vercel and redeploy. It enables the pre-request check. Use the identical JX_EDGE_KEY on Cloudflare Pages for jaxxedarchive.pages.dev and jaxxed.cc, then redeploy with Pages Functions enabled. The middleware files run on each request, including assets. Monitor quota and latency. When enabled, a service outage returns 503. Remove JX_EDGE_KEY on the affected front ends and redeploy to fall back to browser checks. Remove it on Vercel last.
4. For jaxxedarchive.com on GitHub Pages, proxy the domain through Cloudflare and deploy moderation/worker.mjs with its edge.mjs import as a Worker route covering jaxxedarchive.com/* (and www if used). Set the same JX_EDGE_KEY on that Worker. Verify HTTPS and GitHub custom-domain settings. GitHub Pages alone cannot run middleware.
5. jaxxedarchive.hostless.site uses the browser service. For server enforcement, the host must run a trusted reverse proxy like the Worker above. If this is unavailable, disable the public mirror for complete coverage. Check all alternate origins and deployment URLs too.

## Verify

Run `npm install` and `node --test moderation/access.test.cjs` locally. Tests use mocks. Test live with a separate account on a different network from the owner. Visit each host, ban the test player, then check the homepage, a direct game URL and a private window on that network. Protected hosts should return HTTP 403. Unban and reload to confirm access returns. A separate active ban on the same network still applies. If you lock yourself out on shared Wi-Fi, remove the relevant bans/<uid> value in Firebase or use the owner account on an unaffected network.

Exact public addresses are shared by many people and can change. A new address cannot be associated until the account is verified there. A site block cannot prevent direct signup via Firebase's public Auth API. Keep database rules enforcing game permissions. No IPs are displayed in the panel. Notify players about the address processing. The private siteAccess tree stores HMAC address keys and UID timestamps, not raw IPs. Links seen in the 30 days before a ban or while banned are effective until unban. Unban releases access without erasing the history. Periodically delete older inactive entries under networks and seen for unbanned accounts. There is no automatic deletion job.
