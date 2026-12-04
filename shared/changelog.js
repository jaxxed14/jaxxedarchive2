/*
 * changelog.js: the "What's new" window on the menu.
 *
 * It opens by itself once the loading screen is gone: the first time someone visits, after every update
 * (whenever the top entry in UPDATES below is newer than the last one this browser closed), and when the
 * admin posts a new "Special" note. Closing it is remembered in the browser, so each thing shows once.
 * The round button above the Settings button opens it again any time, with the older updates under it.
 *
 * VERSION NUMBER (Major.Minor.Patch, like 1.4.2): read from version.txt in the main folder of the repo,
 * so it's always the version the site is on right now. Change it in every update:
 *     Major  a big redesign of the site             1.4.2 -> 2.0.0
 *     Minor  a new game or feature                   1.4.2 -> 1.5.0
 *     Patch  a fix, a small tweak, admin-only stuff  1.4.2 -> 1.4.3
 * If version.txt can't be read, the top entry's version is shown instead.
 *
 * SPECIAL NOTE: written in the admin panel (Site tab > "Update log special"). It's saved in the database
 * at changelog/public = {id, text} and shows as a highlighted "Special" section above everything else.
 *
 * TO ADD AN UPDATE: copy the top entry in UPDATES, paste it above, and change it:
 *     version   the same version you put in version.txt, in quotes: '1.1.0'
 *               (it must be higher than the entry below it, or the window won't open for it)
 *     date      'YYYY-MM-DD'
 *     note      optional line under the title. Leave it out if you don't need it
 *     added / changed / removed   one short line each; [] when there's nothing.
 *               "Name: details" shows the name in bold.
 * Leave out anything in the admin panel or the mod panel: this window is for players.
 * Then change the ?v= after changelog.js in archive/index.html so browsers load the new copy.
 */
(function () {
  'use strict';

  var UPDATES = [
    {
      version: '1.1.0',
      date: '2026-12-04',
      added: [
        'What\u2019s new button: the megaphone above the Settings button opens this update log again, with older updates under it'
      ],
      changed: [],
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
  var SEEN_KEY = 'jxUpdateSeen';          // newest update this browser has closed, like "1.0.0"
  var SPECIAL_SEEN_KEY = 'jxSpecialSeen'; // id of the newest special note this browser has closed
  var MAX_SHOWN = 5;                      // someone who missed several updates sees up to this many, merged together
  var MAX_HISTORY = 15;                   // older updates listed when the window is opened with the button
  var WAIT_MS = 4000;                     // longest wait for the special note before carrying on without it
  var Z = '2147483647';                   // the loading and lock screens use this z-index

  if (!UPDATES.length || !document.createElement('dialog').showModal) return;

  // where this file lives, so version.txt is found no matter which page loads it
  var here = (document.currentScript && document.currentScript.src) || location.href;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  try { localStorage.removeItem('jxChangelogSeen'); localStorage.removeItem('jxVersion'); } catch (e) {}   // the old commit-count version

  // "1.4.2" -> [1, 4, 2] (anything else counts as 0.0.0)
  function parts(v) {
    var m = /^\s*v?(\d+)\.(\d+)\.(\d+)\s*$/i.exec(String(v == null ? '' : v));
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function newer(a, b) {
    var x = parts(a) || [0, 0, 0], y = parts(b) || [0, 0, 0];
    for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  }

  var newest = UPDATES[0];
  var seen = read(SEEN_KEY);
  var newUpdate = !parts(seen) || newer(newest.version, seen);
  // first visit: just the latest update. Back after missing some: everything since their last one.
  var unseen = parts(seen) ? UPDATES.filter(function (u) { return newer(u.version, seen); }).slice(0, MAX_SHOWN) : [newest];

  var version = newest.version;   // replaced by version.txt as soon as it's read
  var special = null;             // {id, text} from the admin panel
  var dialog, verEl, styled = false;

  function fresh(url) { return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store' }); }

  function readVersion() {
    if (!window.fetch) return;
    fresh(new URL('../version.txt', here).href).then(function (r) {
      if (!r.ok) throw new Error('version.txt ' + r.status);
      return r.text();
    }).then(function (t) {
      var p = parts(t);
      if (!p) return;
      version = p.join('.');
      if (verEl) verEl.textContent = 'v' + version;
    }).catch(function () {});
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
      if (v && typeof v.text === 'string' && v.text.trim() && v.id != null) special = { id: String(v.id), text: v.text };
    }).catch(function () {}).then(finish);
  }

  // ── styles (the same look as the Settings window, so the themes recolor it too) ──
  var css = [
    '.jx-cl { width: min(100% - 24px, 460px); max-height: min(86vh, 720px); max-height: min(86dvh, 720px); padding: 0; overflow: hidden;',
    '  border: 1px solid var(--line, #303030); border-radius: 16px; background: var(--bg, #0f0f0f); color: var(--text, #f1f1f1); text-align: left; font: inherit; }',
    '.jx-cl:focus { outline: none; }',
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

    '.jx-cl-body { flex: 1; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; padding: 4px 20px 6px; }',
    '.jx-cl-sec h3 { display: flex; align-items: center; gap: 8px; margin: 18px 0 8px; font-size: 12px; font-weight: 500; letter-spacing: .08em;',
    '  text-transform: uppercase; color: var(--muted, #a0a0a0); }',
    '.jx-cl-ico { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--raised, #2a2a2a); color: var(--text, #f1f1f1); }',
    '.jx-cl-n { margin-left: auto; font-size: 11px; letter-spacing: 0; font-variant-numeric: tabular-nums; }',
    '.jx-cl-sec ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }',
    '.jx-cl-sec li { position: relative; padding: 9px 12px 9px 26px; border-radius: 10px; background: var(--surface, #1c1c1c);',
    '  font-size: 14px; line-height: 1.45; color: var(--muted, #a0a0a0); overflow-wrap: anywhere;',
    '  animation: jx-cl-item .5s cubic-bezier(.16, 1, .3, 1) calc(.12s + var(--k) * 45ms) backwards; }',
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

    /* older updates, only when opened with the button */
    '.jx-cl-earlier { margin: 26px 0 0; padding-top: 16px; border-top: 1px solid var(--line, #303030); font-size: 15px; font-weight: 500; color: var(--text, #f1f1f1); }',
    '.jx-cl-old-head { display: flex; align-items: center; gap: 8px; margin: 14px 0 -8px; font-size: 13px; color: var(--muted, #a0a0a0); }',
    '.jx-cl-old-head span { padding: 2px 8px; border-radius: 999px; background: var(--raised, #2a2a2a); color: var(--text, #f1f1f1); font-size: 12px; font-variant-numeric: tabular-nums; }',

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
    '  .jx-cl-title { font-size: 18px; } .jx-cl-sec li { font-size: 13.5px; } }'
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

  // manual: opened with the button (the latest update, then the older ones under it)
  function build(manual) {
    addStyles();
    if (dialog) { dialog.remove(); dialog = null; }   // built fresh each time: what's in it depends on why it opened

    // a new update shows everything since the last one they closed; a special note on its own
    // comes with the latest update underneath it
    var shown = !manual && newUpdate ? unseen : [newest];
    var older = manual ? UPDATES.slice(1, 1 + MAX_HISTORY) : [];

    dialog = make('dialog', 'jx-cl');
    dialog.setAttribute('aria-labelledby', 'jx-cl-title');
    dialog.tabIndex = -1;

    var head = make('div', 'jx-cl-head');
    var titles = make('div', 'jx-cl-titles');
    var title = make('h2', 'jx-cl-title');
    title.id = 'jx-cl-title';
    title.appendChild(document.createTextNode('What’s new'));
    verEl = make('span', 'jx-cl-ver', 'v' + version);
    title.appendChild(verEl);
    titles.appendChild(title);
    titles.appendChild(make('p', 'jx-cl-date', 'Updated ' + niceDate(newest.date)));
    if ((manual || newUpdate) && shown[0].note) titles.appendChild(make('p', 'jx-cl-note', shown[0].note));
    var x = make('button', 'jx-cl-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    head.appendChild(titles);
    head.appendChild(x);

    var body = make('div', 'jx-cl-body');
    var k = { n: 0 };
    if (special) body.appendChild(section('jx-cl-special', 'Special', STAR, lines(special.text.split('\n')), '', k));
    SECTIONS.forEach(function (s) {
      var items = [];
      shown.forEach(function (u) { items = items.concat(lines(u[s[0]])); });
      body.appendChild(section('', s[1], s[2], items, s[3], k));
    });
    if (older.length) {
      body.appendChild(make('h3', 'jx-cl-earlier', 'Earlier updates'));
      older.forEach(function (u) {
        var head = make('p', 'jx-cl-old-head');
        head.appendChild(make('span', null, 'v' + u.version));
        head.appendChild(document.createTextNode(niceDate(u.date)));
        body.appendChild(head);
        SECTIONS.forEach(function (s) {
          var items = lines(u[s[0]]);
          if (items.length) body.appendChild(section('', s[1], s[2], items, '', k));
        });
      });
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

  function open(manual) {
    if (dialog && dialog.open) return;
    build(manual);
    try { dialog.showModal(); } catch (e) { return; }
    try { dialog.focus({ preventScroll: true }); } catch (e) {}   // the window itself, so no button starts with a focus ring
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

  readVersion();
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
