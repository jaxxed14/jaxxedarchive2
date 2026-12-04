# jaxxedarchive2

## Update log ("What's new" window)

Every commit that changes something players can see also adds an entry to the top of `UPDATES` in
`shared/changelog.js`, in that same commit:

- `version`: the commit number this commit will be. On a full clone (not shallow), that's
  `git rev-list --count HEAD` + 1. It must be bigger than the entry below it.
- `date` plus short lines under `added`, `changed` and `removed` (`[]` when there's nothing).
- Never list anything in the admin panel or the mod panel; the window is for players.
- Bump the `?v=` after `changelog.js` in `archive/index.html` so browsers load the new copy.

Commits with nothing players can see (admin or mod panel only, renaming files, etc.) don't get an entry.
