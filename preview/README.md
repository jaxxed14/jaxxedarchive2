# Private website updates

The owner's `/preview/` starts at the homepage with the site's normal navigation.
Guests and other accounts return to the public homepage.
The preview uses live accounts and services. Real admin actions still affect
the live site. The file preview is isolated under `/preview/run/` and requires
a browser that supports service workers.

In **Admin panel → Site → Private updates**, check one or more entries, open
**Preview selected**, then choose **Publish selected** and review the confirmation.

For a timed release, select **Next midnight** or enter a date and time, then
choose **Schedule selected** and confirm. Times use America/Chicago with
daylight saving. Choose **Cancel schedule** before the deadline to reschedule.
The calendar runs in Cloudflare even if the browser is closed.

The seasonal menu theme can be released directly without GitHub. Until the
owner publishes or schedules it, only the owner preview receives its artwork.
The public theme service checks the release calendar on every request.
For a theme-only schedule the server checks the exact deadline even if the
alarm runs late. In a combined release the theme waits for the file commit.

File publication requires a GitHub key saved under Effects with Contents read
and write access to jaxxed14/jaxxedarchive2. Immediate file publication sends it
directly to GitHub. Scheduling files sends it to the updates Worker, which keeps
an encrypted copy per job until completion, failure or cancellation. Use a
repository-scoped key valid through the scheduled date. Publication checks
the selected revisions and writes a single commit to main, including published
IDs in `preview/published.json`. GitHub Pages deployment may take extra time.
Check the calendar for failures before retrying.

## Staging a change with Codex

This is a public repository. Keep unreleased source commits local. The permanent
`preview` branch carries encrypted updates. Its history must never include the
unreleased source commits. Never merge that branch into main.

1. Fetch current main and preview using
   `git fetch origin refs/heads/main:refs/remotes/origin/main refs/heads/preview:refs/remotes/origin/preview`.
2. Start from origin/main. Make and test one **local** commit per selectable
   update. For a new game include its page, artwork, menu card and any update log
   edits in the same commit. Inspect the diff and exclude secrets, local files,
   server deployments, credentials and infrastructure. Regular website files
   up to 12 MiB each are supported. The publisher cannot update itself.
3. Run `npm ci --ignore-scripts --prefix preview/service`, then
   `node preview/service/stage.mjs HEAD "Update title"` from the repository.
   For stacked changes pass required earlier update IDs after the title. Changes
   to the same file must build on each other. Group related edits when practical.
4. Review the generated staged commit. Its only parent must be origin/preview
   and its changes must be limited to `preview/queue.json` and ciphertext under
   `preview/packs/`. Push **only** the generated staged branch to preview with
   the command printed by the script. Never force push. Fetch preview again before
   staging another update. Allow time for GitHub's raw file cache to refresh.
5. The owner can select and publish updates without assistance. If newer edits
   conflict, rebuild from current main and retire the superseded encrypted entry
   from the queue before retrying. Keep local source commits until published.

## Maintenance

The jaxxed-updates Worker verifies the Firebase account and decrypts the selected
files using a private Cloudflare secret. The public recipient key alone can seal
future drafts. Only changes to the Worker itself require a Worker deployment.
Keep its key while there are pending drafts. Run
`node --test preview/service/releases.test.mjs` after installing dependencies.
Keep the RELEASES Durable Object namespace and its migration history across
deployments. The seasonal Worker uses the UPDATES service binding. Its release
flag belongs to this artwork. Version the flag before replacing a live theme.
