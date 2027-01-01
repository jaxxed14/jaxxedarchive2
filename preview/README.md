# Private website updates

The owner's `/preview/` starts at the homepage with the site's normal navigation.
Guests and other accounts return to the public homepage.
The preview uses live accounts and services. Real admin actions still affect
the live site. The file preview is isolated under `/preview/run/` and requires
a browser that supports service workers.

In **Admin panel → Site → Private updates**, check one or more entries, open
**Preview selected**, then choose **Publish selected** and review the confirmation.
The owner’s GitHub upload key under Effects needs Contents read and write access
to jaxxed14/jaxxedarchive2. Only the owner’s browser sends the key to GitHub.
Publication writes a single commit to main. The panel checks original file
versions and records published IDs in `preview/published.json`.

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
The separate scheduled theme service runs independently of this queue.
