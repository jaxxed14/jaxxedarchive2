# Ink Riot music

Every song in this folder can play during a match. Each round gets a different one, picked
at random: it fades in when the countdown starts, loops until the round ends, then fades out.

- To add a song, upload it into this folder and save it to the `main` branch. There's no list to edit.
- Allowed types: mp3, m4a, aac, ogg, opus, wav, flac, webm. mp3 or m4a work on the most devices.
- A new song takes a minute or two to go live. Then reload the page.
- Keep each file under about 5 MB so it downloads before the fight starts (GitHub's upload page stops at 25 MB).
- Each song is measured and turned down until its loudest part hits the same level, so loud songs don't stick out.
- That level and the fade lengths are `MUSIC_LEVEL`, `MUSIC_IN` and `MUSIC_OUT` in `../index.html`.
