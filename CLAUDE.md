# jaxxedarchive2

## Version and update log ("What's new" window)

The site's version lives in `version.txt` (main folder), as Major.Minor.Patch like `1.4.2`. The menu's
update log reads it from there. Every commit that changes the site bumps it, in that same commit:

- **Major**: a big redesign of the site (`1.4.2` → `2.0.0`)
- **Minor**: a new game or feature (`1.4.2` → `1.5.0`)
- **Patch**: a fix, a small tweak, or an admin/mod panel-only change (`1.4.2` → `1.4.3`)

When the commit changes something players can see, also add an entry to the top of `UPDATES` in
`shared/changelog.js`:

- `version`: the same version as `version.txt`, as a string (`'1.5.0'`). It must be higher than the entry below it.
- `date` plus short lines under `added`, `changed` and `removed` (`[]` when there's nothing).
- Never list anything in the admin panel or the mod panel; the window is for players.
- Bump the `?v=` after `changelog.js` in `archive/index.html` so browsers load the new copy.

Commits with nothing players can see (admin or mod panel only, renaming files, etc.) bump `version.txt`
but don't get an entry.

The admin panel (Site tab) can also post a "Special" note to the top of the update log. It's stored in
the Firebase database at `changelog/public = {id, text}`, not in the repo.
