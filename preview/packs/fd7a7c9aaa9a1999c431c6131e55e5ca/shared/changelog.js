/*
 * changelog.js: the "What's new" window on the menu.
 *
 * It opens by itself once the loading screen is gone: the first time someone visits, after every update
 * (whenever the top entry in UPDATES below is a different version from the last one this browser closed), and when the
 * admin posts a new "Special" note. Closing it is remembered in the browser, so each thing shows once.
 * The round button above the Settings button opens it again any time. The latest update is shown in full,
 * and every update before it is under "Earlier updates" as a version pill (v1.1.0, v1.0.0, ...) that opens
 * like a dropdown.
 *
 * VERSION NUMBER (Major.Minor.Patch, like 1.4.2): it is the `version` of the TOP entry in UPDATES below, and
 * nowhere else (there is no version.txt any more), so there is only one number to keep right.
 * It changes only when you decide to post a new update. Pushing, testing and small fixes do NOT change it:
 * add a line to the top entry instead (see below). When you do post a new update, pick the size:
 *     Major  a big redesign of the site             1.4.2 -> 2.0.0
 *     Minor  a new game or feature                   1.4.2 -> 1.5.0
 *     Patch  a fix or small tweak worth announcing   1.4.2 -> 1.4.3
 * The window opens by itself when the top version is DIFFERENT from the one this browser last closed (not
 * "bigger"), so merging updates together or renumbering can never hide a new one from anybody.
 * Want to look at the window without changing anything? The megaphone button opens it any time.
 *
 * SPECIAL NOTE: written in the admin panel (Site tab > "Update log special"). It's saved in the database
 * at changelog/public = {id, text} and shows as a highlighted "Special" section above everything else.
 *
 * TO ADD SOMETHING TO THE CURRENT UPDATE (the usual case): add one short line to `added`, `changed` or
 * `removed` of the TOP entry, and set its `date` to today. The number stays the same. Anyone who already closed
 * this version won't get the window again, but they will see the new line under the megaphone button.
 *
 * TO POST A NEW UPDATE (only when you want everybody to see the window again): copy the top entry in UPDATES,
 * paste it above, and change it:
 *     version   a new number in quotes: '1.1.0' (it just has to differ from the entry below it, but keep going up)
 *     date      'YYYY-MM-DD'
 *     note      optional line under the title. Leave it out if you don't need it
 *     added / changed / removed   one short line each; [] when there's nothing.
 *               "Name: details" shows the name in bold.
 *
 * TO COMBINE UPDATES: merge their lines into one entry and give it one version. A number nobody has closed
 * yet is safest: anyone whose last closed version is exactly that number won't get the window again.
 *
 * Leave out anything in the admin panel or the mod panel: this window is for players.
 * Whenever you change this file, also change the ?v= after changelog.js in archive/index.html so browsers load
 * the new copy.
 */
(function () {
  'use strict';

  var UPDATES = [
    {
      version: "2.1.0",
      date: "2027-01-01",
      added: [
        "Neon Havoc: Hold Space to shoot, tap Shift to dash and skim walls to recharge. Practice against seven bots. Get the most kills in a five-minute free-for-all with up to 20 players.",
        "Neon Havoc garage: Complete daily challenges and level up to unlock upgrades and colors."
      ],
      changed: [],
      removed: []
    },
    {
      version: "2.0.0",
      date: "2027-01-01",
      note: "MERRY CHRISTMAS! ENJOY THE NEW GAMES",
      added: [
        "Ink Riot: Random matchmaking, 2v2 and free-for-all. Practice both new modes with three Sketchbots.",
        "Hangman: Live multiplayer rounds, custom words, and fewest misses wins.",
        "Please Hold!: Survive 12 calls, a moving keypad, an interactive pigeon, shuffled hold music, and an improved layout.",
        "Checkers: Online multiplayer, friend invites, and three computer difficulties.",
        "jaxxed's pick: Featured game pinned to the top of the menu.",
        "Jumping Geometry: Customizable icons and colors, revamped Level 20 visuals and animations, sound effects, improved hitboxes and physics, personal best notifications, and account-saved progress.",
        "Slow Roads: Relaxed endless driving with changing scenery and automatic cache troubleshooting.",
        "RNG: Hourly rolls, rarity indicators, highest/lowest/most-roll leaderboards, personal bests, recent roll history, and timestamps. The highest roller receives an exclusive gold tag across supported games and the menu.",
        "Jaxxed AI: AI chatbot with account-based conversation history."
      ],
      changed: [
        "Ink Riot now updates the leaderboard while it’s open. Shadow Clones can chase opponents across platforms.",
        "Chess, Checkers, Duel Wordle and Ink Riot now use Cloudflare for live play.",
        "Notifications and polls: smoother entrances, exits and results.",
        "Jaxxed AI: Answers now show up by themselves, and the chat tells you when a reply may take a long time. Replies can now include working buttons and other interactive bits, and their text always stays readable.",
        "Snow: Interactive snow accumulation, throwable snowballs, and buildable snowmen.",
        "Chess: Custom 1–15 minute time limits and improved time-based bot behavior.",
        "Most Online: Sort games by active player count in Settings.",
        "RNG: Upgrades unlocked by your total rolls, including auto roll every hour at 25 rolls.",
        "Jumping Geometry: Jump orbs in levels 1-18 and Acheron. Tap while touching one to jump again.",
        "Jumping Geometry: Acheron has a harder ship section and a much harder ending that finishes with the song."
      ],
      removed: []
    },
    {
      version: '1.4.0',
      date: '2026-12-16',
      added: [
        'Chess and Duel Wordle: the owner can kick players',
        'Tidebreak: a new slingshot game. Smash war mech strongholds across 28 levels that get brutally hard, with iron armor and a random Ink Riot song each level',
        'Menu: a Refresh button, bottom left, in case an update didn’t load by itself',
        'Accounts: one login for Chess, Ink Riot and Duel Wordle. Log in from the menu button, bottom left. Ink Riot logins still work',
        'Guests: play without an account, but nothing is saved',
        'Matchmaking: Find a match in Ink Riot and Chess pairs you with someone near your skill',
        'Cursors: see everyone on the menu, with names, colors and OWNER / MOD tags. Set your own, change the opacity or turn them off in Settings',
        'Taps: phones show as a dot (you see yours too) that fades if you stop tapping, and tapping someone waves at them',
        'Player counts: looking at the menu in another tab no longer drops you from the game you have open',
        'Ink Riot: players who aren’t looking show as Away in the players list',
        'Water Blaster: fixed Heavy doing nothing in online fights',
        'Ink Riot: fixed profiles opening behind the leaderboard',
        'Ink Riot: deleting your account now always takes you off the leaderboard',
        'Water Blaster: the spray pushes back and slows, you can back away while spraying, Heavy knocks them away, more water, and the tank drains',
        'Ink Riot music: a different random song every round, all at an even volume',
        'Ink Riot: stickman fighting against online players or the Sketchbot, with weapons, abilities, cosmetics, levels, a leaderboard, and now a Water Blaster and a Poison ability',
        'Space Invaders: blast waves of aliens',
        'PolyTrack: low-poly racing with a track editor',
        'Drive Mad: physics driving without flipping your car',
        'Skyward: broken on purpose. Very loud',
        'Favorites: star a game to pin it to the top',
        'Sort games: A–Z, Recently updated or Most online, in Settings',
        'Duel Wordle: see who’s online and invite them',
        'Poll results: shown when a poll ends',
        'Player counts: each game on the menu shows how many people are in it',
        'Auto-update: the site reloads itself when there’s a new version'
      ],
      changed: [
        'Loading screen: the spinning star logo, instead of a plain circle, in your theme’s color',
        'Menu: every button in the bottom left menu now animates the same way',
        'Chess: Duel Chess is now just Chess',
        'Chess: the Medium bot is a lot easier to beat',
        'Duel Chess and Duel Wordle: fixed the “Setup needed” screen',
        'Menu: Account, What’s new, Settings and Info are now in one button, bottom left',
        'Account settings: change your username or password, log out or delete your account from the menu button, bottom left, or Account in Ink Riot',
        'Ink Riot: the Crossbow reloads slower, and Poison is harder to dodge',
        'iPad: the study page no longer shows above or below the games',
        'Ink Riot: fixed the Sketchbot and shadow clones facing the wrong way and missing',
        'Ink Riot: password and delete pop-ups no longer cover a match',
        'Duel Wordle: new two-card lobby, and invites by typed username are gone',
        'Loading screen: shows real progress and finishes sooner',
        'Jaxxed Type: much louder and more annoying, with no mute',
        'Menu button: new games show up without refreshing'
      ],
      removed: [
        'Tip button on the menu'
      ]
    },
    {
      version: '1.3.0',
      date: '2026-12-04',
      added: [
        'What\u2019s new button: the megaphone above the Settings button opens this update log again',
        'Update archive: earlier updates are listed by version, and each one opens like a dropdown'
      ],
      changed: [
        'Smoother on iPhone: the top of the menu (background, \u201cWelcome!\u201d and the clock) no longer lags',
        'The update log shows the newest update in full, and opening a dropdown no longer makes it jump',
        'Fixed the update log showing up empty on iPhone'
      ],
      removed: []
    },
    {
      version: '1.0.0',
      date: '2026-12-03',
      note: 'The first update log! Here’s everything from the past few days.',
      added: [
        'Typing Test: time and word modes, with WPM, accuracy and consistency',
        'Scratch-Off: a scratch card game where winning tickets pay out once you scratch the matching squares',
        'Settings button (bottom right): turn the notification bar, polls, sounds, snow, animations, clock and loading screen on or off, and pick a card size',
        'Themes in Settings that recolor the whole site, and some rename it too',
        'Rainbow theme that flashes through every color',
        'Leave a tip button under “Got an idea?”',
        'This update log, which pops up after each update'
      ],
      changed: [
        'New simpler look: black, white and gray, with plain game thumbnails',
        'The Settings window can be dragged around, and it wobbles like jelly',
        'Notifications are centered and no longer cover the Home and Fullscreen buttons on games'
      ],
      removed: []
    }
  ];

  var DB_URL = 'https://jaxxedarchive-default-rtdb.firebaseio.com';   // same as firebase-config.js
  var SEEN_KEY = 'jxUpdateSeen';          // the version of the update this browser last closed, like "1.0.0"
  var SPECIAL_SEEN_KEY = 'jxSpecialSeen'; // id of the newest special note this browser has closed
  var MAX_SHOWN = 5;                      // someone who missed several updates gets up to this many opened for them
  var WAIT_MS = 4000;                     // longest wait for the special note before carrying on without it
  var Z = '2147483647';                   // the loading and lock screens use this z-index

  if (!UPDATES.length || !document.createElement('dialog').showModal) return;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  try { localStorage.removeItem('jxChangelogSeen'); localStorage.removeItem('jxVersion'); } catch (e) {}   // the old commit-count version

  // "1.4.2" -> [1, 4, 2] (anything that isn't Major.Minor.Patch gives null)
  function parts(v) {
    var m = /^\s*v?(\d+)\.(\d+)\.(\d+)\s*$/i.exec(String(v == null ? '' : v));
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function same(a, b) { var x = parts(a), y = parts(b); return !!x && !!y && x.join('.') === y.join('.'); }

  // The window opens by itself when the top version is DIFFERENT from the one this browser last closed.
  // (Not "bigger": merging or renumbering updates can't hide a new one that way.)
  var newest = UPDATES[0];
  window.addEventListener('jx-season', function () {
    var season = window.jxSeason;
    if (!season || newest.version !== '2.0.0' || newest.note !== 'MERRY CHRISTMAS! ENJOY THE NEW GAMES') return;
    if (newest.date < season.date) newest.date = season.date;
    newest.note = season.note;
    if (dialog) {
      var date = dialog.querySelector('.jx-cl-date'), note = dialog.querySelector('.jx-cl-note');
      if (date) date.textContent = 'Updated ' + niceDate(newest.date);
      if (note) note.textContent = newest.note;
    }
  });
  var seen = read(SEEN_KEY);
  var seenAt = -1;   // where in UPDATES the last closed version is; -1 = first visit, or a version that's no longer listed
  for (var i = 0; i < UPDATES.length; i++) if (same(UPDATES[i].version, seen)) { seenAt = i; break; }
  var newUpdate = seenAt !== 0;
  // the updates marked New: after missing some, everything above the last one they closed; otherwise just the latest
  function isNew(u) { var at = UPDATES.indexOf(u); return seenAt > 0 ? at < seenAt : at === 0; }

  var footerNote = 'First person to say “spontaneous” then their Ink Riot name to me gets something.';
  var special = null;             // {id, text} from the admin panel
  var dialog, styled = false;

  function fresh(url) { return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store' }); }

  function renderFooterNote(el) {
    el.textContent = footerNote;
    el.hidden = !footerNote;
  }

  function readSpecial(done) {
    if (!window.fetch) return done();
    var finished = false;
    function finish() { if (!finished) { finished = true; done(); } }
    setTimeout(finish, WAIT_MS);
    fresh(DB_URL + '/changelog/public.json').then(function (r) {
      if (!r.ok) throw new Error('special ' + r.status);
      return r.json();
    }).then(function (v) {
      if (v && typeof v.footerNote === 'string') {
        footerNote = v.footerNote;
        if (dialog) renderFooterNote(dialog.querySelector('.jx-cl-footer-note'));
      }
      if (v && typeof v.text === 'string' && v.text.trim() && v.id != null) special = { id: String(v.id), text: v.text };
    }).catch(function () {}).then(finish);
  }

  // ── styles (the same look as the Settings window, so the themes recolor it too) ──
  var css = [
    '.jx-cl-foot { display:flex; gap:10px; } .jx-cl-foot .jx-cl-ok { flex:1; }',
    '.jx-share-action,.jx-share-later,.jx-share-never { font:inherit; font-size:14px; font-weight:500; cursor:pointer; color:inherit; border:0; background:none; padding:10px 16px; }',
    '.jx-share-action { border-radius:999px; border:1px solid var(--line,#303030); display:inline-flex; align-items:center; justify-content:center; gap:7px; min-height:42px; }',
    '.jx-share-action:hover { background:var(--surface,#1c1c1c); }',
    '.jx-cl.jx-share { margin:auto; width:min(410px,100% - 24px); text-align:center; overflow:auto; overscroll-behavior:contain; }',
    '.jx-share-content { position:relative; padding:26px 22px 14px; } .jx-share .jx-cl-x { position:absolute; top:10px; right:10px; }',
    '.jx-share-symbol { display:inline-grid; place-items:center; background:var(--surface,#1c1c1c); border:1px solid var(--line,#303030); width:48px; height:48px; border-radius:16px; }',
    '.jx-share-symbol svg { width:23px; height:23px; stroke-width:2; }',
    '.jx-share h2 { font-size:22px; font-weight:600; margin:14px 0 6px; }',
    '.jx-share p { font-size:15px; color:var(--muted,#aaa); line-height:1.45; margin:0 auto 20px; max-width:320px; }',
    '.jx-share-link { background:var(--surface,#1c1c1c); display:flex; align-items:center; padding:5px; border:1px solid var(--line,#303030); border-radius:14px; }',
    '.jx-share-link input { min-width:0; flex:1; color:inherit; font:inherit; font-size:14px; border:0; padding:6px; background:transparent; }',
    '.jx-share-link .jx-cl-ok { width:auto; border-radius:10px; padding:11px 13px; font-size:14px; }',
    '.jx-share-status { min-height:24px; line-height:24px; font-size:13px; }',
    '.jx-share-actions { display:flex; justify-content:center; gap:8px; } .jx-share-actions button { flex:1; padding:8px; }',
    '.jx-share-code img { display:block; margin:16px auto 8px; border-radius:10px; max-width:100%; height:auto; } .jx-share-code a { color:inherit; font-size:14px; text-underline-offset:3px; }',
    '@media (max-height:760px) { .jx-share.expanded .jx-share-symbol { display:none; } .jx-share.expanded .jx-share-content { padding:12px 16px 8px; } .jx-share.expanded h2 { font-size:19px; margin:8px 18px; } .jx-share.expanded p { margin-bottom:12px; font-size:14px; } .jx-share-code img { width:185px; margin-top:12px; } }',
    '.jx-mirrors { text-align:left; border-top:1px solid var(--line,#303030); margin-top:14px; font-size:14px; }',
    '.jx-mirrors summary { padding:13px 2px 7px; cursor:pointer; font-weight:500; }',
    '.jx-mirror-line { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 0; }',
    '.jx-mirror-line a { color:inherit; overflow-wrap:anywhere; text-underline-offset:3px; }',
    '.jx-mirror-line button { flex:none; font-size:13px; padding:7px 13px; min-height:36px; }',
    '.jx-mirror-feedback { color:var(--muted,#aaa); font-size:13px; overflow-wrap:anywhere; }',
    '.jx-share-later { margin-top:8px; } .jx-share-never { color:var(--muted,#aaa); font-size:13px; } .jx-share-never:hover,.jx-share-later:hover { text-decoration:underline; }',
    '.jx-cl { width: min(100% - 24px, 460px); max-height: min(86vh, 720px); max-height: min(86dvh, 720px); padding: 0; overflow: hidden;',
    '  border: 1px solid var(--line, #303030); border-radius: 16px; background: var(--bg, #0f0f0f); color: var(--text, #f1f1f1); text-align: left; font: inherit; }',
    '.jx-cl:focus { outline: none; }',
    '.jx-cl { margin: max(16px, 7vh) auto auto; }',   /* pinned near the top, so opening a pill only grows it downward */
    '.jx-cl[open] { display: flex; flex-direction: column; animation: jx-cl-in .45s cubic-bezier(.16, 1, .3, 1); }',
    '.jx-cl::backdrop { background: rgba(0, 0, 0, .65); animation: jx-cl-fade .3s ease; }',
    '@keyframes jx-cl-in { from { opacity: 0; transform: translateY(18px) scale(.96); } }',
    '@keyframes jx-cl-fade { from { opacity: 0; } }',

    '.jx-cl-head { flex: none; display: flex; align-items: flex-start; gap: 12px; padding: 16px 12px 14px 20px; border-bottom: 1px solid var(--line, #303030); }',
    '.jx-cl-titles { flex: 1; min-width: 0; }',
    '.jx-cl-title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0; font-size: 19px; font-weight: 500; line-height: 1.3; }',
    '.jx-cl-ver { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 500; letter-spacing: .03em;',
    '  color: var(--bg, #0f0f0f); background: var(--accent, var(--text, #f1f1f1)); font-variant-numeric: tabular-nums; }',
    '.jx-cl-date { margin: 4px 0 0; font-size: 13px; color: var(--muted, #a0a0a0); }',
    '.jx-cl-note { margin: 8px 0 0; font-size: 14px; line-height: 1.45; color: var(--text, #f1f1f1); }',
    '.jx-cl-x { flex: none; width: 36px; height: 36px; margin-top: -4px; border: 0; border-radius: 50%; background: transparent; color: var(--muted, #a0a0a0);',
    '  font: inherit; font-size: 22px; line-height: 1; cursor: pointer; }',
    '.jx-cl-x:hover { background: var(--surface, #1c1c1c); color: var(--text, #f1f1f1); }',

    '.jx-cl-body { flex: 1 1 auto; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; padding: 4px 20px 6px; }',
    '.jx-cl-sec h3 { display: flex; align-items: center; gap: 8px; margin: 18px 0 8px; font-size: 12px; font-weight: 500; letter-spacing: .08em;',
    '  text-transform: uppercase; color: var(--muted, #a0a0a0); }',
    '.jx-cl-ico { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--raised, #2a2a2a); color: var(--text, #f1f1f1); }',
    '.jx-cl-n { margin-left: auto; font-size: 11px; letter-spacing: 0; font-variant-numeric: tabular-nums; }',
    '.jx-cl-sec ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }',
    '.jx-cl-sec li { position: relative; padding: 9px 12px 9px 26px; border-radius: 10px; background: var(--surface, #1c1c1c);',
    '  font-size: 14px; line-height: 1.45; color: var(--muted, #a0a0a0); overflow-wrap: anywhere;',
    '}',
    '.jx-cl-special li, .jx-cl-latest li, .jx-cl-rel.open li { animation: jx-cl-item .5s cubic-bezier(.16, 1, .3, 1) calc(.1s + var(--k) * 45ms) backwards; }',
    '.jx-cl-sec li::before { content: ""; position: absolute; left: 12px; top: 1.05em; width: 6px; height: 6px; border-radius: 50%; background: var(--accent, var(--text, #f1f1f1)); opacity: .75; }',
    '.jx-cl-sec li b { font-weight: 500; color: var(--text, #f1f1f1); }',
    '.jx-cl-sec .jx-cl-none { padding-left: 12px; background: transparent; border: 1px dashed var(--line, #303030); font-size: 13px; }',
    '.jx-cl-sec .jx-cl-none::before { display: none; }',
    '@keyframes jx-cl-item { from { opacity: 0; transform: translateY(8px); } }',

    /* the admin's special note: a highlighted card with a slow shine across it */
    '.jx-cl-special h3 { color: var(--text, #f1f1f1); }',
    '.jx-cl-special .jx-cl-ico { color: var(--bg, #0f0f0f); background: var(--accent, var(--text, #f1f1f1)); }',
    '.jx-cl-special ul { position: relative; overflow: hidden; padding: 6px; border-radius: 14px;',
    '  border: 1px solid var(--accent, #8a8a8a); background: var(--surface, #1c1c1c); box-shadow: 0 0 24px -8px var(--accent, rgba(255, 255, 255, .35)); }',
    '.jx-cl-special ul::after { content: ""; position: absolute; inset: 0; pointer-events: none;',
    '  background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, .09) 50%, transparent 65%);',
    '  transform: translateX(-120%); animation: jx-cl-shine 3.6s ease-in-out .6s infinite; }',
    '.jx-cl-special li { background: var(--raised, #2a2a2a); color: var(--text, #f1f1f1); }',
    '@keyframes jx-cl-shine { 55%, 100% { transform: translateX(120%); } }',

    /* earlier updates: one pill per version that opens like a dropdown (an open pill turns solid) */
    '.jx-cl-earlier { display: flex; align-items: center; gap: 8px; margin: 26px 0 12px; padding-top: 18px; border-top: 1px solid var(--line, #303030);',
    '  font-size: 15px; font-weight: 500; color: var(--text, #f1f1f1); }',
    '.jx-cl-earlier .jx-cl-n { color: var(--muted, #a0a0a0); }',
    '.jx-cl-rels { display: grid; gap: 10px; padding-bottom: 8px; }',
    '.jx-cl-pill { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 16px 8px 20px; border: 1px solid var(--line, #303030);',
    '  border-radius: 999px; background: var(--surface, #1c1c1c); color: var(--text, #f1f1f1); font: inherit; text-align: left; cursor: pointer;',
    '  -webkit-tap-highlight-color: transparent; transition: background .25s ease, color .25s ease, border-color .25s ease, transform .1s ease; }',
    '.jx-cl-pill:hover { background: var(--raised, #2a2a2a); }',
    '.jx-cl-pill:active { transform: scale(.985); }',
    '.jx-cl-rel.open .jx-cl-pill { background: var(--text, #f1f1f1); border-color: var(--text, #f1f1f1); color: var(--bg, #0f0f0f); }',
    '.jx-cl-pv { font-size: 17px; font-weight: 500; letter-spacing: .01em; font-variant-numeric: tabular-nums; }',
    '.jx-cl-pd { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; opacity: .6; }',
    '.jx-cl-new { flex: none; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 500; letter-spacing: .08em; text-transform: uppercase;',
    '  color: var(--bg, #0f0f0f); background: var(--accent, var(--text, #f1f1f1)); }',
    '.jx-cl-rel.open .jx-cl-new { color: var(--text, #f1f1f1); background: var(--bg, #0f0f0f); }',
    '.jx-cl-chev { flex: none; margin-left: auto; transition: transform .4s cubic-bezier(.34, 1.56, .64, 1); }',
    '.jx-cl-rel.open .jx-cl-chev { transform: rotate(180deg); }',
    '.jx-cl-drop { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .4s cubic-bezier(.16, 1, .3, 1); }',
    '.jx-cl-rel.open .jx-cl-drop { grid-template-rows: 1fr; }',
    '.jx-cl-inner { min-height: 0; overflow: hidden; padding: 0 2px; opacity: 0; visibility: hidden; transition: opacity .2s ease, visibility 0s linear .4s; }',
    '.jx-cl-rel.open .jx-cl-inner { opacity: 1; visibility: visible; transition: opacity .3s ease .05s, visibility 0s; }',
    '.jx-cl-inner > :first-child { margin-top: 12px; }',
    '.jx-cl-inner > :last-child { margin-bottom: 4px; }',
    '.jx-cl-footer-note { white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.jx-cl-inner .jx-cl-note { padding: 0 2px; }',

    /* the button that opens it again: right above the Settings button, looking just like it */
    '.jx-cl-btn { position: fixed; z-index: 99999; right: 24px; bottom: 80px; width: 44px; height: 44px; padding: 0; display: grid; place-items: center;',
    '  border: 0; border-radius: 50%; background: #272727; box-shadow: 0 0 0 1px #3d3d3d; color: var(--text, #f1f1f1); cursor: pointer;',
    '  -webkit-tap-highlight-color: transparent; touch-action: manipulation; transition: filter .2s ease, transform .35s cubic-bezier(.34, 1.56, .64, 1); }',
    '.jx-cl-btn:hover { filter: brightness(1.3); transform: rotate(-10deg) scale(1.06); }',
    '.jx-cl-btn:active { transform: scale(.9); }',
    '.jx-cl-btn:focus-visible { outline: 2px solid var(--text, #f1f1f1); outline-offset: 2px; }',
    'html[data-jx-theme] .jx-cl-btn { background: var(--surface); box-shadow: 0 0 0 1px var(--line); color: var(--text); }',
    '@media (max-width: 480px) { .jx-cl-btn { right: 16px; bottom: 70px; } }',

    '.jx-cl-foot { flex: none; padding: 14px 20px 18px; border-top: 1px solid var(--line, #303030); }',
    '.jx-cl-ok { display: block; width: 100%; padding: 11px 16px; border: 0; border-radius: 999px; font: inherit; font-size: 15px; font-weight: 500;',
    '  color: var(--bg, #0f0f0f); background: var(--text, #f1f1f1); cursor: pointer; transition: filter .2s ease, transform .1s ease; }',
    '.jx-cl-ok:hover { filter: brightness(1.12); }',
    '.jx-cl-ok:active { transform: scale(.985); }',
    '.jx-cl button:focus-visible { outline: 2px solid var(--text, #f1f1f1); outline-offset: 2px; }',
    '@media (max-width: 480px) { .jx-cl-head { padding: 14px 8px 12px 16px; } .jx-cl-body { padding: 2px 16px 6px; } .jx-cl-foot { padding: 12px 16px 16px; }',
    '  .jx-cl-title { font-size: 18px; } .jx-cl-sec li { font-size: 13.5px; } .jx-cl-pill { padding-left: 18px; } .jx-cl-pv { font-size: 16px; } }'
  ].join('\n');

  // ── building the window ──
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;   // textContent: nothing in the lists (or the special note) can inject HTML
    return e;
  }
  function svg(path) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '13'); s.setAttribute('height', '13');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2.6');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', path);
    s.appendChild(p);
    return s;
  }
  function niceDate(iso) {
    var d = new Date(iso + 'T12:00:00');
    if (isNaN(d)) return iso;
    try { return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return iso; }
  }

  var STAR = 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z';
  var SECTIONS = [
    ['added', 'Added', 'M12 5v14M5 12h14', 'Nothing new added this update'],
    ['changed', 'Changed', 'M20 7h-9a4 4 0 0 0 0 8h1M17 4l3 3-3 3M4 17h9a4 4 0 0 0 0-8h-1', 'Nothing changed this update'],
    ['removed', 'Removed', 'M5 12h14', 'Nothing removed this update']
  ];

  function section(cls, label, icon, items, emptyText, k) {
    var sec = make('section', 'jx-cl-sec' + (cls ? ' ' + cls : ''));
    var h = make('h3');
    var ico = make('span', 'jx-cl-ico');
    ico.appendChild(svg(icon));
    h.appendChild(ico);
    h.appendChild(document.createTextNode(label));
    if (items.length && !cls) h.appendChild(make('span', 'jx-cl-n', String(items.length)));
    sec.appendChild(h);

    var ul = make('ul');
    if (!items.length) {
      var none = make('li', 'jx-cl-none', emptyText);
      none.style.setProperty('--k', k.n++);
      ul.appendChild(none);
    }
    items.forEach(function (line) {
      var li = make('li');
      li.style.setProperty('--k', k.n++);
      var cut = line.indexOf(': ');
      if (cut > 0 && cut <= 32) {   // "Name: details" -> the name in bold
        li.appendChild(make('b', null, line.slice(0, cut)));
        li.appendChild(document.createTextNode(' — ' + line.slice(cut + 2)));
      } else {
        li.textContent = line;
      }
      ul.appendChild(li);
    });
    sec.appendChild(ul);
    return sec;
  }

  function lines(list) {
    var out = [];
    (list || []).forEach(function (line) { line = String(line).trim(); if (line) out.push(line); });
    return out;
  }

  function addStyles() {
    if (styled) return;
    styled = true;
    var style = make('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  var CHEVRON = 'M6 9l6 6 6-6';

  // one version pill and its dropdown
  function release(u, i, startOpen) {
    var rel = make('div', 'jx-cl-rel' + (startOpen ? ' open' : ''));
    var pill = make('button', 'jx-cl-pill');
    pill.type = 'button';
    pill.setAttribute('aria-expanded', String(startOpen));
    pill.setAttribute('aria-controls', 'jx-cl-rel-' + i);
    pill.appendChild(make('span', 'jx-cl-pv', 'v' + u.version));
    pill.appendChild(make('span', 'jx-cl-pd', niceDate(u.date)));
    if (isNew(u)) pill.appendChild(make('span', 'jx-cl-new', 'New'));
    var chev = svg(CHEVRON);
    chev.setAttribute('class', 'jx-cl-chev');
    chev.setAttribute('width', '18'); chev.setAttribute('height', '18'); chev.setAttribute('stroke-width', '2.4');
    pill.appendChild(chev);

    var drop = make('div', 'jx-cl-drop');
    drop.id = 'jx-cl-rel-' + i;
    drop.setAttribute('role', 'region');
    drop.setAttribute('aria-label', 'Version ' + u.version);
    var inner = make('div', 'jx-cl-inner');
    if (u.note) inner.appendChild(make('p', 'jx-cl-note', u.note));
    var k = { n: 0 };   // the items slide in one after another each time it opens
    SECTIONS.forEach(function (s) { inner.appendChild(section('', s[1], s[2], lines(u[s[0]]), s[3], k)); });
    drop.appendChild(inner);

    pill.addEventListener('click', function () {
      var on = !rel.classList.contains('open');
      rel.classList.toggle('open', on);
      pill.setAttribute('aria-expanded', String(on));
    });
    rel.appendChild(pill);
    rel.appendChild(drop);
    return rel;
  }


  // Sharing is always available in What's new. Only automatic logs can trigger a reminder.
  var shareKey = 'jxShareShownAt';
  var shareDelay = 14 * 86400000;
  var shareURL = 'https://jaxxedarchive.com/';
  // Static QR for shareURL. No tracking or requests to a QR service.
  var sharePNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAbwAAAG8AQAAAACNyy1yAAACvklEQVR4nO2ca27rIBBGh1H/4x10/7uDFXA1M0Cwe01MGreCfkdWRGKOHKTRhGdcopeI/JpHBLEDxA4QO0DsALEDxA4QO0DsAPFG0VU2oqivitvk1rHCnG0ch19wFIh3ij4ZFp8pSMTWWxKfTYX3PHEYHlcMiKuJruTMlFJNsNTQJNVZ2zgIjwoFiHeIH18/cj6kuKUocZmik+udT2SI50Aci1XS4HRe+wMrtJEhLharqRY0oxopbs4n50NbYbY2MsSlYjU+MqgGZ3JN4VDhe09kiOdAfB6ru5xpfdQol3VZvyTVudrIEJcQKU9FBZ2n0hkquZpbUgj6uRZK/YnayBBXyquuvM/p1AeKm1yaUWWcZR/+5ldliH9bpJwn6yS/5tX81ku+za9as64IIK92gXhjrFKJzEdngPRW6RjkfkINV8RqD4j3xmqyUGxCNJXI3EUy8upzIP5ErKaaSIPetT6ABm29EKvPgHjvnJWrU6k2wqKmLOOsw2LrRG1kiKutscY8/Je41csis5bbD6dqI0NceH7VIKtQpgLQX70MX6+6B+KF+dWynGqrVLIBIG7kwy7Bap0J28gQ15uzonrZW9rlUoytLsPXq+6BOLAnMFkWtSUqH3LcNjuvJmwjQ1xCpLNFf7K7TTnfRX/1ORDvXWOtHNYF6LDqaiBWe0C8UXTNMVU5b/UpR65S0EOsNtrS44FvfOI4/IKjQFyrv+rzJoA88M+zATYzkHdb2dmW3/uqDPFvi5R/9+vYvxRSuwHQqNuu0Ad4AsSfmAcwbJWKfLCTVkJZz8K61QX4SqX/AXFMlDQbpbNaqX+9kjuuJ+I1GOI5EC+J+stOOSbztKoOr+xvWJoFgoM4CEM8B+LYOdbHAMrrUWvZ06JbsHYnrydqI0NcQnT4r+BzIHaA2AFiB4gdIHaA2AFiB4gdJhL/Ae0x4FvnhQxDAAAAAElFTkSuQmCC';
  var shareIcon = 'M12 15V3m-5 5 5-5 5 5M5 12H4v9h16v-9h-1';
  function shareArchive(requested) {
    if (document.hidden || covered() || document.querySelector('dialog[open]')) return;
    var last = Number(read(shareKey));
    if (!requested && (last < 0 || (last && Date.now() - last < shareDelay))) return;
    var box = make('dialog', 'jx-cl jx-share');
    box.setAttribute('aria-labelledby', 'jx-share-title');
    box.setAttribute('aria-describedby', 'jx-share-desc');
    var main = make('div', 'jx-share-content');
    function button(cls, label, action) {
      var b = make('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', action);
      return b;
    }
    // Keep the burst inside the modal's top layer, outside the focus order.
    var burst;
    function celebrate(source) {
      if (!box.open || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (burst) burst.remove();
      var canvas = burst = make('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:10';
      main.appendChild(canvas);
      var ctx = canvas.getContext('2d');
      if (!ctx) { canvas.remove(); return; }
      var ratio = Math.min(2, window.devicePixelRatio || 1);
      var w = main.clientWidth, h = main.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.scale(ratio, ratio);
      var bounds = main.getBoundingClientRect(), origin = source.getBoundingClientRect();
      var x = origin.left + origin.width / 2 - bounds.left;
      var y = origin.top + origin.height / 2 - bounds.top;
      var colors = ['#af8bff','#64eaca','#ffbc47','#ff759c','#5ecaff','#ffec85'];
      var pieces = Array.from({length:52}, function (_, i) {
        return {vx:(Math.random() - .5) * 540 + (w/2 - x) * .96,
          vy:-165 - Math.random()*340, spin:(Math.random()-.5)*26,
          offset:Math.random()*6, color:colors[i % colors.length]};
      });
      var start = performance.now();
      function frame(now) {
        var t = Math.max(0,(now-start)/1000);
        if (t >= 1.05 || !box.open || burst !== canvas) { canvas.remove(); return; }
        ctx.clearRect(0,0,w,h);
        ctx.globalAlpha = Math.min(1,(1.05-t)*4);
        pieces.forEach(function (p) {
          ctx.save();
          ctx.translate(x + p.vx*t + 9*Math.sin(p.offset+t*10), y + p.vy*t + 510*t*t);
          ctx.rotate(p.offset+p.spin*t);
          ctx.fillStyle = p.color;
          ctx.fillRect(-4,-2,8,4*Math.cos(t*17+p.offset));
          ctx.restore();
        });
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    function close() { box.close(); }
    var x = button('jx-cl-x', '×', close);
    x.setAttribute('aria-label', 'Close');
    var icon = make('span', 'jx-share-symbol');
    icon.appendChild(svg(shareIcon));
    var title = make('h2', '', 'Share jaxxed archive');
    title.id = 'jx-share-title';
    var desc = make('p', '', 'Know someone who’d enjoy the games? Please share the link so more people can play.');
    desc.id = 'jx-share-desc';
    var row = make('div', 'jx-share-link');
    var link = make('input');
    link.readOnly = true;
    link.value = shareURL;
    link.setAttribute('aria-label', 'Website link');
    link.addEventListener('click', function () { link.select(); });
    var status = make('div', 'jx-share-status');
    status.setAttribute('role', 'status');
    var copy = button('jx-cl-ok', 'Copy link', async function () {
      try {
        await navigator.clipboard.writeText(shareURL);
        status.textContent = 'Link copied!';
        celebrate(copy);
      } catch (_) {
        link.focus(); link.select();
        var copied = false;
        try { copied = document.execCommand('copy'); } catch (_) {}
        if (copied) celebrate(copy);
        status.textContent = copied ? 'Link copied!' : 'Use Copy on the selected link.';
      }
    });
    row.append(link, copy);
    var actions = make('div', 'jx-share-actions');
    var code = make('div', 'jx-share-code');
    code.id = 'jx-share-code';
    code.hidden = true;
    var img = make('img');
    img.width = img.height = 222;
    img.alt = 'Scan to open jaxxedarchive.com';
    img.src = sharePNG;
    var save = make('a', '', 'Save QR code');
    save.href = sharePNG;
    save.download = 'jaxxed-archive.png';
    save.addEventListener('click', function () { celebrate(save); });
    code.append(img, save);
    var toggle = button('jx-share-action', 'Show QR code', function () {
      code.hidden = !code.hidden;
      if (!code.hidden) mirrors.open = false;
      box.classList.toggle('expanded', !code.hidden);
      toggle.setAttribute('aria-expanded', String(!code.hidden));
      toggle.textContent = code.hidden ? 'Show QR code' : 'Hide QR code';
      if (!code.hidden) celebrate(toggle);
      if (!code.hidden && box.scrollHeight > box.clientHeight) code.scrollIntoView({block:'nearest'});
    });
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', code.id);
    actions.appendChild(toggle);
    var payload = {title:'jaxxed archive', url:shareURL};
    if (navigator.share && (!document.permissionsPolicy?.allowsFeature || document.permissionsPolicy.allowsFeature('web-share'))) {
      actions.appendChild(button('jx-share-action', 'Share…', async function (event) {
        var source = event.currentTarget;
        try { await navigator.share(payload); celebrate(source); }
        catch (err) { if (err.name !== 'AbortError') status.textContent = 'Try Copy link or the QR code.'; }
      }));
    }
    var later = button('jx-share-later', requested ? 'Done' : 'Not now', close);
    var mirrors = make('details', 'jx-mirrors');
    var summary = make('summary', '', 'Other links');
    var list = make('div');
    var feedback = make('div', 'jx-mirror-feedback');
    feedback.setAttribute('role', 'status');
    mirrors.append(summary, list, feedback);
    var loaded = false, loading = false;
    mirrors.addEventListener('toggle', async function () {
      if (!mirrors.open) return;
      if (!code.hidden) toggle.click();
      if (loaded || loading) return;
      loading = true;
      feedback.textContent = 'Loading links…';
      try {
        var r = await fetch('../shared/mirrors.json', {cache:'no-store'});
        if (!r.ok) throw Error();
        var hosts = await r.json();
        if (!Array.isArray(hosts)) throw Error();
        var unique = new Set(['jaxxedarchive.com']);
        hosts.forEach(function (host) {
          if (typeof host !== 'string' || host.length > 253 || unique.has(host) ||
              !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return;
          unique.add(host);
          var url = 'https://' + host + '/';
          var item = make('div', 'jx-mirror-line');
          var a = make('a', '', host);
          a.href = url;
          a.addEventListener('click', function () { celebrate(a); });
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          var btn = button('jx-share-action', 'Copy', async function () {
            try {
              await navigator.clipboard.writeText(url);
              feedback.textContent = 'Copied ' + host;
              celebrate(btn);
            } catch (_) {
              var range = document.createRange();
              range.selectNodeContents(a);
              var selection = window.getSelection();
              selection.removeAllRanges();
              selection.addRange(range);
              var copied = false;
              try { copied = document.execCommand('copy'); } catch (_) {}
              if (copied) celebrate(btn);
              feedback.textContent = copied ? 'Copied ' + host : 'Use Copy link on ' + host;
            }
          });
          btn.setAttribute('aria-label', 'Copy ' + host);
          item.append(a, btn);
          list.appendChild(item);
        });
        loaded = true;
        feedback.textContent = list.childElementCount ? '' : 'No other links right now.';
      } catch (_) {
        feedback.textContent = 'Couldn’t load links. Close and reopen Other links to retry.';
      } finally {
        loading = false;
        if (mirrors.open && box.scrollHeight > box.clientHeight) summary.scrollIntoView({block:'nearest'});
      }
    });
    main.append(x, icon, title, desc, row, status, actions, code, mirrors, later);
    if (!requested) main.appendChild(button('jx-share-never', 'Don’t ask again', function () {
      write(shareKey, '-1'); close();
    }));
    box.appendChild(main);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.addEventListener('close', function () { box.remove(); }, {once:true});
    document.body.appendChild(box);
    try { box.showModal(); } catch (_) { box.remove(); return; }
    if (last >= 0) write(shareKey, String(Date.now()));
    x.focus({preventScroll:true});
  }

  // manual: opened with the button (the earlier updates all start closed)
  function build(manual) {
    addStyles();
    if (dialog) { dialog.remove(); dialog = null; }   // built fresh each time: what's open depends on why it opened

    // opening by itself after missing a few updates: the earlier ones they haven't seen start open (up to MAX_SHOWN)
    var opened = !manual && newUpdate ? UPDATES.slice(1).filter(isNew).slice(0, MAX_SHOWN - 1) : [];

    dialog = make('dialog', 'jx-cl');
    dialog.setAttribute('aria-labelledby', 'jx-cl-title');
    dialog.tabIndex = -1;

    var head = make('div', 'jx-cl-head');
    var titles = make('div', 'jx-cl-titles');
    var title = make('h2', 'jx-cl-title');
    title.id = 'jx-cl-title';
    title.appendChild(document.createTextNode('What\u2019s new'));
    title.appendChild(make('span', 'jx-cl-ver', 'v' + newest.version));
    titles.appendChild(title);
    titles.appendChild(make('p', 'jx-cl-date', 'Updated ' + niceDate(newest.date)));
    if (newest.note) titles.appendChild(make('p', 'jx-cl-note', newest.note));
    var x = make('button', 'jx-cl-x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    head.appendChild(titles);
    head.appendChild(x);

    var body = make('div', 'jx-cl-body');
    if (special) body.appendChild(section('jx-cl-special', 'Special', STAR, lines(special.text.split('\n')), '', { n: 0 }));
    // the latest update, in full
    var latest = make('div', 'jx-cl-latest');
    var k = { n: 0 };
    SECTIONS.forEach(function (s) { latest.appendChild(section('', s[1], s[2], lines(newest[s[0]]), s[3], k)); });
    body.appendChild(latest);
    // every update before it, as dropdowns
    var older = UPDATES.slice(1);
    if (older.length) {
      var earlier = make('h3', 'jx-cl-earlier', 'Earlier updates');
      earlier.appendChild(make('span', 'jx-cl-n', String(older.length)));
      body.appendChild(earlier);
      var rels = make('div', 'jx-cl-rels');
      older.forEach(function (u, i) { rels.appendChild(release(u, i, opened.indexOf(u) >= 0)); });
      body.appendChild(rels);
    }

    var footer = make('p', 'jx-cl-note jx-cl-footer-note');
    renderFooterNote(footer);
    body.appendChild(footer);

    var foot = make('div', 'jx-cl-foot');
    var ok = make('button', 'jx-cl-ok', 'Got it');
    ok.type = 'button';
    var share = make('button', 'jx-share-action', 'Share & links');
    share.type = 'button';
    share.prepend(svg(shareIcon));
    share.setAttribute('aria-haspopup','dialog');
    share.addEventListener('click', function () { done(true); });
    foot.appendChild(share);
    foot.appendChild(ok);

    dialog.appendChild(head);
    dialog.appendChild(body);
    dialog.appendChild(foot);
    document.body.appendChild(dialog);

    // Only closing it yourself counts as seen. (If the admin locks the page, lock.js closes every
    // open window; then it comes back next visit.)
    function done(requested) {
      write(SEEN_KEY, String(newest.version));
      seen = String(newest.version);
      seenAt = 0;
      newUpdate = false;
      if (special) write(SPECIAL_SEEN_KEY, special.id);
      if (dialog.open) dialog.close();
      if (requested === true) shareArchive(true);
      else if (!manual) setTimeout(function () { shareArchive(false); }, 350);
    }
    x.addEventListener('click', done);
    ok.addEventListener('click', done);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); done(); });   // Esc
    dialog.addEventListener('click', function (e) { if (e.target === dialog) done(); });   // the dark area around it
  }

  // ── waiting for the loading screen (and the lock screen) to go away ──
  function covered() {
    var list = document.querySelectorAll('[role="status"], [role="alert"]');
    for (var i = 0; i < list.length; i++) {
      var cs = getComputedStyle(list[i]);
      if (cs.position === 'fixed' && cs.zIndex === Z && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05) return true;
    }
    return false;
  }

  // Some browsers (Safari on iPhone) can squash the middle of the window to nothing. If that happens,
  // give it a height by hand: the window's tallest size minus the top and bottom bars.
  function fitBody() {
    if (!dialog || !dialog.open) return;
    var body = dialog.querySelector('.jx-cl-body');
    if (!body.style.maxHeight && (body.clientHeight > 40 || body.scrollHeight <= 40)) return;   // fine as it is
    var head = dialog.querySelector('.jx-cl-head'), foot = dialog.querySelector('.jx-cl-foot');
    var tallest = Math.min(window.innerHeight * 0.86, 720);
    body.style.flex = 'none';
    body.style.height = 'auto';
    body.style.maxHeight = Math.max(120, Math.floor(tallest - head.offsetHeight - foot.offsetHeight - 2)) + 'px';
  }
  window.addEventListener('resize', fitBody);

  function open(manual) {
    if (dialog && dialog.open) return;
    build(manual);
    try { dialog.showModal(); } catch (e) { return; }
    try { dialog.focus({ preventScroll: true }); } catch (e) {}   // the window itself, so no button starts with a focus ring
    fitBody();
    setTimeout(fitBody, 60);
  }

  function addButton() {
    if (document.querySelector('.jx-cl-btn')) return;
    addStyles();
    var b = make('button', 'jx-cl-btn');
    b.type = 'button';
    b.title = 'What\u2019s new';
    b.setAttribute('aria-label', 'What\u2019s new (update log)');
    b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 11l18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';   // a megaphone
    b.addEventListener('click', function () { open(true); });
    document.body.appendChild(b);
  }

  if (document.body) addButton();
  else document.addEventListener('DOMContentLoaded', addButton);

  readSpecial(function () {
    var newSpecial = !!special && special.id !== read(SPECIAL_SEEN_KEY);
    if (!newUpdate && !newSpecial) return;   // nothing new for this browser
    var clear = 0;
    var wait = setInterval(function () {
      if (covered() || document.querySelector('dialog[open]')) { clear = 0; return; }   // also waits if Settings is open
      if (++clear < 2) return;
      clearInterval(wait);
      setTimeout(open, 250);
    }, 200);
  });
})();
