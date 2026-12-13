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
      version: '1.4.0',
      date: '2026-12-13',
      added: [
        'Skyward: a new game that does not work, on purpose. Warning: very loud, with flashing colors',
        'Favorites: tap the star in the top right of a game on the menu to favorite it. Favorites slide to the top of the list and the star turns yellow. Tap it again to put the game back',
        'Sort games: in Settings, list the games A–Z or by Recently updated (the game that changed most recently comes first). Favorites stay on top',
        'Space Invaders: shoot your way through waves of aliens, hide behind shields that chip away, and shoot the mystery ship for bonus points. You get 5 lives and up to 3 bullets in the air, and holding fire keeps shooting',
        'Ink Riot: animated stickman fighting. Invite someone who\u2019s online, or fight the Sketchbot, which learns how you play. Levels show next to names, and there are weapons, hats, colors, training, and trophy items for beating players. You pick a username once, and it is permanent unless you delete your account. Log in with a username and password (no email). Log out and change password are in the lobby. A leaderboard ranks players by level, players beaten and matches played. Abilities: pick the Crossbow (shoot a bolt across the arena) or Healing (bandage up mid-fight) in the Locker and press E in a fight. You can see it on your fighter, the crossbow on your back and the medkit on your hip, and a small meter under the health bar shows when it is ready. Tap a player\u2019s name in the lobby or on the leaderboard to see their profile: their character, stats and past usernames. You can change your username in the lobby once every 7 days. It costs \u22125 coins, so you actually get 5',
        'Ink Riot: the site owner glows purple, wears an OWNER tag and has a few cosmetics nobody else can get. The owner also floats: a hover above the ground, purple afterimages when moving fast, and a cross-legged float on every round won',
        'Ink Riot: the Sketchbot can now have an ability too (Healing, Ink Shield, Blink or Crossbow), and its name shows which one',
        'Ink Riot: two new abilities. Ink Shield soaks up the next hit completely, and Blink teleports you to the other side of your opponent so you can get out of a corner. Wet Paper (400 coins) soaks the paper so the other player slides around like they\u2019re on ice for a few seconds, while you keep your grip. New weapon: Twin Daggers (450 coins, level 5), the fastest weapon in the game, with lighter hits and a short reach',
        'Duel Wordle: a Players online list in the lobby, like Duel Chess. Search for someone and tap Invite, and you can see who is already in a match',
        'Poll results: when a poll ends, the results pop up showing how many votes each option got, even if you closed the poll earlier',
        'PolyTrack: a low-poly racing game like Trackmania. Race 13 tracks, build your own in the editor, and customize your car',
        'Drive Mad: a physics driving game. Race over hills, ramps and gaps without flipping your car and make it to the finish line. Use the arrow keys or W A S D, or the touch controls on a phone',
        'Auto-update: when the site gets an update while you have it open, a small notice appears and the page reloads by itself, then puts you back on the page you were on, so you always have the newest version'
      ],
      changed: [
        'Menu button: it now opens the newest menu, so new games show up without refreshing',
        'Auto-update: after the page reloads, the page you were on now comes back as the newest version, so new games show up in the menu right away instead of needing a manual refresh',
        'Ink Riot: the arena and lobby now fill your screen, including phones held sideways. Accounts are protected against tampering, so accounts made before this update need to be created again. The Sketchbot now matches your skill, getting harder when you win and easier when you lose, and fights against it give a lot more XP and coins, even when you lose. The camera now moves like in Smash Bros: it follows both fighters, zooms in when you\u2019re close, pulls back out as you spread apart, and swings in on a knockout. Trophy items now have their own Special section at the bottom of each Locker tab, so Gold Ink is with the inks and the Champion Crown is with the hats, and Pink Ink is a softer pink with a thin black outline so it\u2019s easy to see. Twin Daggers hit harder (light 5, heavy 11, up from 4 and 9) and now cost 600 coins instead of 450. Usernames are no longer permanent',
        'Ink Riot: abilities now cost coins in the Locker (Healing 250, Ink Shield 350, Blink 400, Crossbow 500), and you keep them once you buy them. Training now goes up to rank 10 instead of 5',
        'Ink Riot: matches are now best 3 out of 5 rounds. Between rounds you get 10 seconds to switch your weapon and ability, and the next round starts early once both players hit Ready',
        'Duel Wordle: the lobby is now two cards, Find a match on the left and Players online on the right. Typing a friend\u2019s username to invite them is gone',
        'Loading screen: it now shows real progress (page, fonts, site status and the menu\u2019s game pictures) and goes away as soon as everything is ready, instead of always waiting 3 seconds',
        'Jaxxed Type: typing is now as loud and annoying as possible, and there is no mute. Every key clacks out of a random side with an echo, wrong letters buzz, space rings a bell, backspace slides down, random keys quack, squeak or boing, every 30th key sets off an air horn, and finishing plays a sad trombone'
      ],
      removed: [
        'Tip button under \u201cGot an idea?\u201d on the menu'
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
  var seen = read(SEEN_KEY);
  var seenAt = -1;   // where in UPDATES the last closed version is; -1 = first visit, or a version that's no longer listed
  for (var i = 0; i < UPDATES.length; i++) if (same(UPDATES[i].version, seen)) { seenAt = i; break; }
  var newUpdate = seenAt !== 0;
  // the updates marked New: after missing some, everything above the last one they closed; otherwise just the latest
  function isNew(u) { var at = UPDATES.indexOf(u); return seenAt > 0 ? at < seenAt : at === 0; }

  var special = null;             // {id, text} from the admin panel
  var dialog, styled = false;

  function fresh(url) { return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store' }); }

  function readSpecial(done) {
    if (!window.fetch) return done();
    var finished = false;
    function finish() { if (!finished) { finished = true; done(); } }
    setTimeout(finish, WAIT_MS);
    fresh(DB_URL + '/changelog/public.json').then(function (r) {
      if (!r.ok) throw new Error('special ' + r.status);
      return r.json();
    }).then(function (v) {
      if (v && typeof v.text === 'string' && v.text.trim() && v.id != null) special = { id: String(v.id), text: v.text };
    }).catch(function () {}).then(finish);
  }

  // ── styles (the same look as the Settings window, so the themes recolor it too) ──
  var css = [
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

    var foot = make('div', 'jx-cl-foot');
    var ok = make('button', 'jx-cl-ok', 'Got it');
    ok.type = 'button';
    foot.appendChild(ok);

    dialog.appendChild(head);
    dialog.appendChild(body);
    dialog.appendChild(foot);
    document.body.appendChild(dialog);

    // Only closing it yourself counts as seen. (If the admin locks the page, lock.js closes every
    // open window; then it comes back next visit.)
    function done() {
      write(SEEN_KEY, String(newest.version));
      seen = String(newest.version);
      seenAt = 0;
      newUpdate = false;
      if (special) write(SPECIAL_SEEN_KEY, special.id);
      if (dialog.open) dialog.close();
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
