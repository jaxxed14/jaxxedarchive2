# jaxxedarchive2

## Update log ("What's new" window)

The window lists `UPDATES` at the top of `shared/changelog.js`. The site's version number is the `version` of
the **top entry** there, and nowhere else (there is no `version.txt`). The owner can only test by pushing, so
the number must NOT go up on every commit or push. It only changes when the owner asks for a new update.

When a commit changes something players can see:

- **Default: fold it into the current update.** Add a short line under `added`, `changed` or `removed` of the
  top entry in `UPDATES` and set that entry's `date` to today. Do not change `version`. Players who already
  closed that version don't get the window again, but they find the new line under the megaphone button.
- **New update: only when the owner asks** ("new update", "release", "bump the version"). Copy the top entry,
  paste it above, and give it a new `version`, sized by the biggest thing in it:
  - **Major**: a big redesign of the site (`1.4.2` → `2.0.0`)
  - **Minor**: a new game or feature (`1.4.2` → `1.5.0`)
  - **Patch**: a fix or small tweak worth announcing (`1.4.2` → `1.4.3`)

  The window opens by itself when the top version is *different* from the one a browser last closed (not
  "bigger"), but keep numbers going up anyway.
- **Combining updates** when asked: merge their lines into one entry with one version.
- Keep each line short and in player words. `"Name: details"` shows the name in bold.
- Never list anything in the admin panel or the mod panel; the window is for players. A commit with nothing
  players can see doesn't touch the update log at all.
- Whenever `shared/changelog.js` changes, bump the `?v=` after `changelog.js` in `archive/index.html` so
  browsers load the new copy.

The admin panel (Site tab) can also post a "Special" note to the top of the update log. It's stored in
the Firebase database at `changelog/public = {id, text}`, not in the repo. It's the way to announce something
to everyone without touching the version number.

## Sort games ("Recently updated")

Settings has a "Sort games" choice (Default / A–Z / Recently updated); the sorting is in the favorites script in
`archive/index.html`. "Recently updated" is the date a game's folder last changed on GitHub. `shared/game-dates.json`
holds every game's date as of one commit, and visitors' browsers ask GitHub only for what changed after it, so the
file never has to be kept current. Refreshing it now and then just keeps those GitHub requests small. From a clone
with full history (`git fetch --depth=1000 origin main` in a shallow one), regenerate it with:

    head=$(git rev-parse HEAD); { printf '{\n  "sha": "%s",\n  "dates": {\n' "$head"; first=1; for d in $(grep -o 'class="card" href="\.\./[^/"]*' archive/index.html | sed 's#.*\.\./##'); do [ $first = 1 ] || printf ',\n'; first=0; printf '    "%s": "%s"' "$d" "$(git log -1 --format=%cI -- "$d/")"; done; printf '\n  }\n}\n'; } > shared/game-dates.json
