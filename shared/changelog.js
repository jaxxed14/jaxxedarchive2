/*
 * changelog.js: the "What's new" window on the menu.
 *
 * It opens by itself once the loading screen is gone: the first time someone visits, and again after
 * every update (whenever the top entry in UPDATES below is newer than the last one this browser closed).
 * Closing it is remembered in the browser (localStorage "jxChangelogSeen"), so it shows once per update.
 *
 * VERSION NUMBER: the number of commits in the GitHub repo (the 113th commit = v113). It's read from
 * GitHub each time the window opens, so it's always the version the site is on right now. If GitHub
 * can't be reached, the last number this browser saw is used, or else the top entry's version.
 *
 * TO ADD AN UPDATE: copy the top entry in UPDATES, paste it above, and change it:
 *     version   the commit number this update will be: the repo's commit count + 1
 *               (it must be bigger than the entry below it, or the window won't open for it)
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
      version: 113,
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

  var REPO = 'jaxxed14/jaxxedarchive2';   // owner/name on GitHub, for the version number
  var SEEN_KEY = 'jxChangelogSeen';       // newest update this browser has closed
  var VERSION_KEY = 'jxVersion';          // last version number read from GitHub, and when
  var RECHECK_MS = 10 * 60 * 1000;        // ask GitHub at most this often (it allows about 60 asks an hour per network)
  var MAX_SHOWN = 5;                      // someone who missed several updates sees up to this many, merged together
  var Z = '2147483647';                   // the loading and lock screens use this z-index

  if (!UPDATES.length || !document.createElement('dialog').showModal) return;

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var newest = UPDATES[0];
  var seen = parseInt(read(SEEN_KEY), 10) || 0;
  if (seen >= newest.version) return;   // nothing new for this browser

  // first visit: just the latest update. Back after missing some: everything since their last one.
  var shown = seen ? UPDATES.filter(function (u) { return u.version > seen; }).slice(0, MAX_SHOWN) : [newest];

  // ── version number ──
  var saved = null;
  try { saved = JSON.parse(read(VERSION_KEY) || 'null'); } catch (e) {}
  var version = saved && saved.n > 0 ? saved.n : newest.version;

  function askGitHub(done) {
    if (saved && saved.n > 0 && Date.now() - saved.at < RECHECK_MS) return;
    if (!window.fetch) return;
    fetch('https://api.github.com/repos/' + REPO + '/commits?per_page=1', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('github ' + r.status);
      // one commit per page, so the number of the last page is the number of commits
      var m = /[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(r.headers.get('Link') || '');
      if (m) return parseInt(m[1], 10);
      return r.json().then(function (list) { return list.length; });
    }).then(function (n) {
      if (!(n > 0)) return;
      write(VERSION_KEY, JSON.stringify({ n: n, at: Date.now() }));
      done(n);
    }).catch(function () {});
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
    if (text != null) e.textContent = text;   // textContent: nothing in the lists can inject HTML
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

  var SECTIONS = [
    ['added', 'Added', 'M12 5v14M5 12h14', 'Nothing new added this update'],
    ['changed', 'Changed', 'M20 7h-9a4 4 0 0 0 0 8h1M17 4l3 3-3 3M4 17h9a4 4 0 0 0 0-8h-1', 'Nothing changed this update'],
    ['removed', 'Removed', 'M5 12h14', 'Nothing removed this update']
  ];

  var dialog, verEl;

  function build() {
    var style = make('style');
    style.textContent = css;
    document.head.appendChild(style);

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
    if (shown[0].note) titles.appendChild(make('p', 'jx-cl-note', shown[0].note));
    var x = make('button', 'jx-cl-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    head.appendChild(titles);
    head.appendChild(x);

    var body = make('div', 'jx-cl-body');
    var k = 0;
    SECTIONS.forEach(function (s) {
      var items = [];
      shown.forEach(function (u) { (u[s[0]] || []).forEach(function (line) { if (String(line).trim()) items.push(String(line).trim()); }); });

      var sec = make('section', 'jx-cl-sec');
      var h = make('h3');
      var ico = make('span', 'jx-cl-ico');
      ico.appendChild(svg(s[2]));
      h.appendChild(ico);
      h.appendChild(document.createTextNode(s[1]));
      if (items.length) h.appendChild(make('span', 'jx-cl-n', String(items.length)));
      sec.appendChild(h);

      var ul = make('ul');
      if (!items.length) {
        var none = make('li', 'jx-cl-none', s[3]);
        none.style.setProperty('--k', k++);
        ul.appendChild(none);
      }
      items.forEach(function (line) {
        var li = make('li');
        li.style.setProperty('--k', k++);
        var cut = line.indexOf(': ');
        if (cut > 0 && cut <= 32) {   // "Name: details" → the name in bold
          li.appendChild(make('b', null, line.slice(0, cut)));
          li.appendChild(document.createTextNode(' — ' + line.slice(cut + 2)));
        } else {
          li.textContent = line;
        }
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      body.appendChild(sec);
    });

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
    function done() { write(SEEN_KEY, String(newest.version)); if (dialog.open) dialog.close(); }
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

  function open() {
    if (!dialog) build();
    if (dialog.open) return;
    try { dialog.showModal(); } catch (e) { return; }
    try { dialog.focus({ preventScroll: true }); } catch (e) {}   // the window itself, so no button starts with a focus ring
  }

  askGitHub(function (n) { version = n; if (verEl) verEl.textContent = 'v' + n; });

  var clear = 0;
  var wait = setInterval(function () {
    if (covered() || document.querySelector('dialog[open]')) { clear = 0; return; }   // also waits if Settings is open
    if (++clear < 2) return;
    clearInterval(wait);
    setTimeout(open, 250);
  }, 200);
})();
