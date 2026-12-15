/*
 * cursors.js: everybody's mouse cursor, live, on the main games page only.
 *
 * Load it on archive/index.html AFTER settings.js (it reads the choices saved there):
 *     <script src="../shared/cursors.js"></script>
 *
 * What it does
 *   - Shows other visitors' cursors on the menu, with their name (if they set one) and a tag.
 *   - Shares your own cursor (name + colour from Settings > Your cursor) with everyone else.
 *   - Phones and tablets count too: a finger shows up as a coloured dot where it last touched (it follows
 *     the finger while it drags). Mouse users show up as the usual arrow.
 *   - Every tap (or mouse click) sends a ripple that everybody sees at that spot, you included. Only one at a time
 *     per person: a new tap replaces the last. A finger's dot (yours too) fades away a few seconds after the last tap.
 *   - Tap somebody's marker (or click it) to wave at them. Everyone sees a wave pop up there, and the
 *     person you waved at gets a little "<name> waved at you" note.
 *   - Settings: "Show other cursors", "Cursor opacity", "Show my cursor to others",
 *     "Your cursor" (name, colour).
 *
 * Tags (OWNER / MOD)
 *   A cursor only gets a tag if the person is signed in to the admin panel in this browser (the panel
 *   keeps the sign-in code in localStorage "adminSavedCode"). The code is tried on the same "ping" /
 *   "modping" nodes the panel uses: "ping" accepts only the admin code, "modping" the admin or the
 *   moderator code. The code is then written to cursorKeys/<id>, a node nobody can read, and the database
 *   rules (see the comment at the bottom of this file) only accept tag "owner" / "mod" on a cursor when that
 *   code matches. Nobody can give themselves a tag by editing the page.
 *
 * Data (Firebase Realtime Database)
 *   cursors/<id>     { x, y, t, n?, c?, g?, k?, s?, h? }
 *                                              x = across the page (0 to 1), y = pixels down the page,
 *                                              t = server time, n = name, c = colour, g = tag,
 *                                              k = 't' when it's a finger (left out for a mouse),
 *                                              s = tap counter (goes up by one on every tap/click: that's the ripple),
 *                                              h = id of the visitor that tap waved at (only with a wave)
 *   cursorKeys/<id>  { key }                   only written by people who are signed in to the panel
 *   Each cursor removes itself when the person leaves, goes idle for 20 seconds, or the tab is hidden.
 *
 * To keep the traffic small: at most 5 updates a second, only while the mouse/finger really moves, at most
 * one tap every 150 ms, only while the tab is open, and at most 40 cursors are listened to.
 *
 * The k / s / h fields need the extra rules at the bottom of this file. Until they are published the
 * cursors still work like before (a finger just shows as an arrow, with no ripples or waves).
 */
(function () {
  'use strict';

  if (window.__jxCursors) return;
  window.__jxCursors = true;

  var S = window.jxSettings;
  if (!S || !document.body) return;

  var DB_URL = 'https://jaxxedarchive-default-rtdb.firebaseio.com';
  var PROJECT_ID = 'jaxxedarchive';
  var SDK_URL = 'https://www.gstatic.com/firebasejs/10.12.2/';

  var SEND_EVERY = 200;       // ms between updates while the mouse moves
  var SELF_IDLE = 20000;      // ms without moving before our cursor disappears for everyone
  var PEER_IDLE = 15000;      // ms without an update before we hide somebody else's cursor
  var TOUCH_IDLE = 8000;      // ms without a touch before our finger marker is removed for everyone
  var FINGER_HOLD = 3000;     // somebody else's finger marker stays this long after its last touch, then fades away
  var TAP_EVERY = 150;        // ms between two shared taps
  var HIT = 34;               // px: how close a tap has to be to somebody's marker to wave at them
  var MAX_SHOWN = 40;         // never listen to more cursors than this
  var NAME_MAX = 16;
  var SAVE_NAME = 'adminSavedCode';   // where shared/index.html (the admin panel) keeps its sign-in

  var COLORS = ['#ff5d5d', '#ff9a3c', '#f2c230', '#5ccf6a', '#2fc4b2', '#4aa8ff', '#7a7cff', '#b36cff', '#ff6cc0', '#9aa4b2'];

  var F = null, db = null;             // the Firebase functions and database, once loaded
  var loading = false, broken = false; // broken: the database refused even a plain cursor (rules not published)
  var roleChecked = false;
  var role = '';                       // '', 'owner' or 'mod': what the admin panel sign-in is worth
  var tagRejected = false;             // the database refused the tag: send the cursor without it
  var announced = false;               // our full cursor is in the database
  var sentAt = 0, last = null, sendTimer = null, idleTimer = null;
  var extrasRejected = false;          // the database refused k / s / h (rules not published yet): send plain cursors
  var mySeq = 0, tapAt = 0, sentKind = 'm';
  var toastEl = null, toastTimer = null;
  var mouse = { x: 0, y: 0, has: false, inside: false, touch: false };
  var peers = {};                      // id -> { el, d, seen }
  var stopFns = [];                    // unsubscribe functions for the cursor listeners
  var listening = false;
  var layer = null;

  /* ── helpers ── */
  function noop() {}
  function denied(e) { return String((e && (e.code || e.message)) || '').toUpperCase().indexOf('PERMISSION_DENIED') >= 0; }
  function num(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
  function validColor(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c); }
  function cleanName(v) { return String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX); }
  // names that would pass for a tag are not allowed
  function reserved(n) { var s = String(n || '').toLowerCase(); return /owner|admin|moderator/.test(s) || s === 'mod' || s === 'mods'; }
  function ink(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff';
  }
  function colorFor(id) {
    var h = 0, i;
    for (i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return COLORS[h % COLORS.length];
  }
  function docW() { return Math.max(1, document.documentElement.clientWidth || window.innerWidth || 1); }
  function docH() { return Math.max(1, document.body.offsetHeight || document.documentElement.scrollHeight || 1); }

  var myId = (function () {
    var id = null;
    try { id = sessionStorage.getItem('jxCursorId'); } catch (e) {}
    if (!id || !/^[a-z0-9]{6,20}$/.test(id)) {
      id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      try { sessionStorage.setItem('jxCursorId', id); } catch (e) {}
    }
    return id;
  })();

  function myColor() {
    var c = S.get('cursorColor');
    return validColor(c) ? c.toLowerCase() : colorFor(myId);
  }
  function myName() { var n = cleanName(S.get('cursorName')); return reserved(n) ? '' : n; }
  function myTag() { return role && !tagRejected ? role : ''; }

  /* ── what the page looks like ── */
  var css = [
    '#jx-cursors { position: absolute; inset: auto; left: 0; top: 0; width: 100%; height: 0; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; pointer-events: none; z-index: 99990; }',
    '.jx-cur { position: absolute; left: 0; top: 0; will-change: transform; transition: transform .2s linear; }',
    '.jx-cur svg { display: block; width: 16px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .55)); }',
    '.jx-cur-label { position: absolute; left: 13px; top: 17px; display: flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 99px;',
    '  font: 500 12px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; white-space: nowrap; box-shadow: 0 0 0 1px rgba(255, 255, 255, .3), 0 1px 4px rgba(0, 0, 0, .4); }',
    '.jx-cur-tag { padding: 0 6px; border-radius: 99px; font-size: 10px; font-weight: 700; letter-spacing: .06em; line-height: 1.5; }',
    '.jx-cur-tag.owner { background: #ffd54a; color: #2a2100; }',
    '.jx-cur-tag.mod { background: #58a6ff; color: #06182e; }',
    '.jx-cur-label.tagonly { padding: 2px 3px; }',
    /* a finger: a dot centred on the spot that was touched */
    '.jx-cur.touch { margin: -11px 0 0 -11px; transition: transform .2s linear, opacity .9s ease; }',
    '.jx-cur.touch.gone { opacity: 0; }',
    '.jx-dot { display: block; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; box-sizing: border-box;',
    '  box-shadow: 0 1px 4px rgba(0, 0, 0, .55); animation: jx-dot-in .25s ease-out; }',
    '.jx-cur.touch .jx-cur-label { left: 20px; top: 20px; }',
    /* a tap: a ring that grows and fades */
    '.jx-rip { position: absolute; width: 0; height: 0; pointer-events: none; }',
    '.jx-rip::before, .jx-rip::after { content: ""; position: absolute; left: -36px; top: -36px; width: 72px; height: 72px; border-radius: 50%;',
    '  border: 3px solid var(--jx-c, #fff); box-sizing: border-box; opacity: 0; animation: jx-rip .75s ease-out forwards;',
    '  box-shadow: 0 0 0 1px rgba(255, 255, 255, .45), inset 0 0 0 1px rgba(255, 255, 255, .45); }',
    '.jx-rip::after { animation-delay: .12s; border-width: 2px; }',
    '.jx-rip.wave::before, .jx-rip.wave::after { left: -52px; top: -52px; width: 104px; height: 104px; }',
    '.jx-pop { position: absolute; width: 0; height: 0; pointer-events: none; }',
    '.jx-pop span { position: absolute; left: -16px; top: -30px; font-size: 28px; line-height: 1; animation: jx-pop 1.4s ease-out forwards;',
    '  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, .5)); }',
    '@keyframes jx-rip { 0% { transform: scale(.15); opacity: .95; } 100% { transform: scale(1); opacity: 0; } }',
    '@keyframes jx-pop { 0% { transform: translateY(8px) scale(.3) rotate(-18deg); opacity: 0; } 15% { transform: translateY(-4px) scale(1.25) rotate(14deg); opacity: 1; }',
    '  30% { transform: translateY(-8px) scale(1) rotate(-12deg); } 45% { transform: translateY(-12px) scale(1) rotate(12deg); }',
    '  100% { transform: translateY(-46px) scale(1) rotate(0); opacity: 0; } }',
    '@keyframes jx-dot-in { 0% { transform: scale(.3); } 100% { transform: scale(1); } }',
    '#jx-toast { position: fixed; inset: auto; left: 50%; bottom: 22px; margin: 0; border: 0; transform: translate(-50%, 20px); max-width: calc(100vw - 32px); padding: 9px 16px; border-radius: 99px;',
    '  background: rgba(20, 20, 20, .92); color: #f1f1f1; box-shadow: 0 0 0 1px rgba(255, 255, 255, .18), 0 6px 20px rgba(0, 0, 0, .5);',
    '  font: 500 14px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
    '  opacity: 0; pointer-events: none; transition: opacity .2s ease, transform .2s ease; z-index: 99991; }',
    '#jx-toast.on { opacity: 1; transform: translate(-50%, 0); }',
    '@media (prefers-reduced-motion: reduce) { .jx-rip::after { display: none; } .jx-dot { animation: none; } }',
    '@media print { #jx-cursors, #jx-toast { display: none; } }'
  ].join('\n');

  function arrow(color) {
    return '<svg viewBox="0 0 16 22" aria-hidden="true"><path d="M1.5 1.5v15.2l3.9-3.7 2.8 6.3 2.6-1.2-2.8-6.2h5.3z" fill="' + color + '" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  }

  function buildLayer() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    layer = document.createElement('div');
    layer.id = 'jx-cursors';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    keepOnTop(layer);
    sizeLayer();
    applyOpacity();
    window.addEventListener('resize', function () { sizeLayer(); placeAll(); });
    if (window.ResizeObserver) new ResizeObserver(function () { sizeLayer(); placeAll(); }).observe(document.body);
  }
  // Pop-ups (the What's new window, Settings, ...) are modal dialogs, and a modal sits above everything on the page,
  // so a plain layer would end up hidden behind it. The top layer (popover) keeps the taps and cursors in front,
  // and it is raised again whenever a dialog opens. Browsers without it just use the plain layer.
  var topEls = [], raiseQueued = false;
  function raiseEl(el) {
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch (e) {}
  }
  function raise() {
    raiseQueued = false;
    topEls.forEach(raiseEl);
  }
  function keepOnTop(el) {
    if (!el.showPopover || !window.MutationObserver) return;
    try {
      el.setAttribute('popover', 'manual');
      el.showPopover();
    } catch (e) { el.removeAttribute('popover'); return; }
    topEls.push(el);
    if (topEls.length > 1) return;
    new MutationObserver(function (list) {
      if (raiseQueued) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].target.nodeName === 'DIALOG' && list[i].target.hasAttribute('open')) {
          raiseQueued = true;
          requestAnimationFrame(raise);
          return;
        }
      }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
  }

  function sizeLayer() { if (layer) layer.style.height = docH() + 'px'; }
  function applyOpacity() {
    var o = S.get('cursorOpacity');
    if (layer) layer.style.opacity = String(Math.max(0.1, Math.min(1, (typeof o === 'number' ? o : 90) / 100)));
  }

  function fillCursor(el, d) {
    var color = validColor(d.c) ? d.c : colorFor('x'), name = cleanName(d.n), tag = d.g === 'owner' || d.g === 'mod' ? d.g : '';
    var finger = d.k === 't';
    el.className = 'jx-cur' + (finger ? ' touch' : '');
    if (finger) el.innerHTML = '<span class="jx-dot" style="background:' + color + '"></span>';
    else el.innerHTML = arrow(color);
    if (name || tag) {
      var label = document.createElement('span');
      label.className = 'jx-cur-label' + (name ? '' : ' tagonly');
      label.style.background = color;
      label.style.color = ink(color);
      if (tag) {
        var t = document.createElement('b');
        t.className = 'jx-cur-tag ' + tag;
        t.textContent = tag === 'owner' ? 'OWNER' : 'MOD';
        label.appendChild(t);
      }
      if (name) label.appendChild(document.createTextNode(name));
      el.appendChild(label);
    }
  }
  function place(p) {
    p.el.style.transform = 'translate3d(' + pageX(p.d) + 'px,' + pageY(p.d) + 'px,0)';
  }
  function placeAll() { Object.keys(peers).forEach(function (id) { place(peers[id]); }); }

  /* ── taps: ripples, waves and the "waved at you" note ── */
  function pageX(d) { return Math.round(d.x * docW()); }
  function pageY(d) { return Math.max(0, Math.round(Math.min(d.y, docH() - 26))); }

  // One tap at a time per person: a new ripple or wave from the same person replaces their last one
  var rippleOf = {}, popOf = {};
  function put(map, key, el, ms) {
    if (map[key] && map[key].parentNode) map[key].parentNode.removeChild(map[key]);
    map[key] = el;
    layer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (map[key] === el) delete map[key];
    }, ms);
  }
  function ripple(owner, x, y, color, wave) {
    if (!layer) return;
    var r = document.createElement('div');
    r.className = 'jx-rip' + (wave ? ' wave' : '');
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    r.style.setProperty('--jx-c', validColor(color) ? color : '#ffffff');
    put(rippleOf, owner, r, 1100);
  }
  function popWave(owner, x, y) {
    if (!layer) return;
    var w = document.createElement('div'), s = document.createElement('span');
    w.className = 'jx-pop';
    w.style.left = x + 'px';
    w.style.top = y + 'px';
    s.textContent = '\uD83D\uDC4B';
    w.appendChild(s);
    put(popOf, owner, w, 1500);
  }
  function forget(owner) {
    [rippleOf, popOf].forEach(function (m) {
      if (m[owner] && m[owner].parentNode) m[owner].parentNode.removeChild(m[owner]);
      delete m[owner];
    });
  }

  // my own finger marker on a phone: the same dot everybody else sees, one at a time, fading if I don't tap again
  var me = null;
  function showSelf(pos) {
    if (!layer) return;
    // just the dot: your own name and OWNER / MOD tag are only for other people to see
    var d = { x: pos.x, y: pos.y, c: myColor(), k: 't' };
    if (!me) {
      me = { el: document.createElement('div'), d: d, sig: '', gone: false };
      me.el.className = 'jx-cur';
      me.el.style.transition = 'opacity .9s ease';   // a new tap jumps there instead of gliding over
      layer.appendChild(me.el);
    }
    me.d = d;
    var sig = [d.c, d.k].join('|');
    if (me.sig !== sig) { me.sig = sig; fillCursor(me.el, d); }
    me.el.style.display = '';
    place(me);
    wake(me, true);
  }

  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'jx-toast';
      toastEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(toastEl);
      keepOnTop(toastEl);
    }
    if (topEls.indexOf(toastEl) >= 0) raiseEl(toastEl);
    toastEl.textContent = text;
    // restart the fade so a second wave right after the first is noticed
    toastEl.classList.remove('on');
    void toastEl.offsetWidth;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }

  // somebody else's tap (the counter went up): ripple where they tapped, and a wave if they waved at someone
  function peerTapped(id, p, d) {
    var x = pageX(d), y = pageY(d), color = validColor(d.c) ? d.c : colorFor('x');
    var wave = typeof d.h === 'string' && d.h.length > 0;
    ripple(id, x, y, color, wave);
    if (!wave) return;
    if (d.h === myId) {
      // a wave at me lands on my own marker, so I can see it
      if (me && !me.gone) popWave('w' + id, pageX(me.d), pageY(me.d));
      else popWave('w' + id, x, y);
      var who = cleanName(d.n);
      toast('\uD83D\uDC4B ' + (who || 'Someone') + ' waved at you');
    } else popWave('w' + id, x, y);
  }

  // the visible marker closest to a tap (within HIT px), so a tap on somebody can wave at them
  function peerAt(x, y) {
    var best = null, bestD = HIT, id, p, px, py, dx, dy, dist, finger;
    for (id in peers) {
      p = peers[id];
      if (p.el.style.display === 'none' || p.gone) continue;
      finger = p.d.k === 't';
      px = pageX(p.d) + (finger ? 0 : 6);   // the arrow's tip is its top-left corner
      py = pageY(p.d) + (finger ? 0 : 9);
      dx = x - px; dy = y - py;
      dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= bestD) { bestD = dist; best = id; }
    }
    return best;
  }

  // a finger marker is only there while the finger is: it fades out a few seconds after the last touch
  function wake(p, finger) {
    clearTimeout(p.fadeT);
    p.gone = false;
    p.el.classList.remove('gone');
    if (!finger) return;
    p.fadeT = setTimeout(function () { p.gone = true; p.el.classList.add('gone'); }, FINGER_HOLD);
  }

  function showPeer(id, d) {
    if (id === myId || !layer || !d || !num(d.x, 0, 1.5) || !num(d.y, 0, 200000)) return;
    var p = peers[id], sig = [d.c, d.n, d.g, d.k].join('|'), before = null;
    if (!p) {
      p = peers[id] = { el: document.createElement('div'), d: d, seen: Date.now(), sig: '' };
      p.el.className = 'jx-cur';
      p.el.style.transition = 'none';   // a new marker appears where it is, instead of gliding in from the corner
      layer.appendChild(p.el);
    } else before = p.d;
    p.d = d;
    p.seen = Date.now();
    if (p.sig !== sig) { p.sig = sig; fillCursor(p.el, d); }
    p.el.style.display = '';
    place(p);
    if (!before) { void p.el.offsetWidth; p.el.style.transition = ''; }
    wake(p, d.k === 't');
    // only a change counts: somebody who was already there when we arrived doesn't ripple
    if (before && typeof d.s === 'number' && d.s !== before.s && !document.hidden) peerTapped(id, p, d);
  }
  function dropPeer(id) {
    var p = peers[id];
    if (!p) return;
    clearTimeout(p.fadeT);
    forget(id); forget('w' + id);
    if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
    delete peers[id];
  }
  function dropAllPeers() { Object.keys(peers).forEach(dropPeer); }
  setInterval(function () {
    var now = Date.now();
    Object.keys(peers).forEach(function (id) {
      var p = peers[id];
      if (now - p.seen > (p.d.k === 't' ? TOUCH_IDLE : PEER_IDLE)) p.el.style.display = 'none';
    });
  }, 2000);

  /* ── the database ── */
  function wantOthers() { return S.get('cursors') && !document.hidden && !broken; }
  function wantShare() { return S.get('cursorShare') && !document.hidden && !broken; }

  function loadFirebase() {
    if (F || loading) return;
    var imp;
    try { imp = new Function('u', 'return import(u)'); } catch (e) { broken = true; return; }   // a browser too old for this
    loading = true;
    Promise.all([imp(SDK_URL + 'firebase-app.js'), imp(SDK_URL + 'firebase-database.js')]).then(function (m) {
      var cfg = { databaseURL: DB_URL, projectId: PROJECT_ID }, app;
      // the same app name as lock.js, so the whole page shares ONE connection to the database
      try { app = m[0].initializeApp(cfg, 'site-notice'); } catch (e) { app = m[0].getApp('site-notice'); }
      F = m[1];
      db = F.getDatabase(app);
      loading = false;
      checkRole().then(function () { roleChecked = true; sync(); queue(); });
    }).catch(function () { loading = false; broken = true; });
  }

  function savedCode() {
    var stores = ['localStorage', 'sessionStorage'], i, s;
    for (i = 0; i < stores.length; i++) {
      try {
        s = JSON.parse(window[stores[i]].getItem(SAVE_NAME) || 'null');
        if (s && typeof s.code === 'string' && s.code && s.exp > Date.now()) return s.code;
      } catch (e) {}
    }
    return null;
  }

  // Works out the tag the same way the admin panel decides its access, then files the code for the rules.
  function checkRole() {
    var code = savedCode();
    role = '';
    tagRejected = false;
    if (!code) return Promise.resolve();
    var probe = function (node) { return F.set(F.ref(db, node), { key: code, t: Date.now() }); };
    return probe('ping').then(function () { role = 'owner'; }, function (e) {
      if (!denied(e)) throw e;
      return probe('modping').then(function () { role = 'mod'; });
    }).then(function () {
      var keyRef = F.ref(db, 'cursorKeys/' + myId);
      F.onDisconnect(keyRef).remove().catch(noop);
      return F.set(keyRef, { key: code });
    }).catch(function () { role = ''; }).then(function () {
      window.jxCursorTag = role;
      window.dispatchEvent(new Event('jx-cursor-tag'));
    });
  }

  function profile() {
    var d = { c: myColor() }, n = myName(), g = myTag();
    if (n) d.n = n;
    if (g) d.g = g;
    return d;
  }

  // extras: the write carried k / s / h, which need the newer rules; if only those are refused we drop them
  function failed(e, extras) {
    announced = false;
    if (!denied(e)) return;
    // plain cursors still work without them (a tap sends two writes, so the second refusal lands here too)
    if (extras) { extrasRejected = true; last = null; queue(); return; }
    if (myTag()) { tagRejected = true; window.jxCursorTag = ''; window.dispatchEvent(new Event('jx-cursor-tag')); queue(); }   // try again without the tag
    else broken = true;   // the cursor rules are not published (see the bottom of this file)
  }

  function kindNow() { return mouse.touch ? 't' : 'm'; }

  // pulse (optional): { s, h } = this write is a tap (and a wave at visitor h, if there is one)
  function send(p, pulse) {
    if (!F || !roleChecked) return;
    sentAt = Date.now();
    last = p;
    var r = F.ref(db, 'cursors/' + myId), kind = kindNow(), extras = false;
    if (extrasRejected) pulse = null;
    if (!announced) {
      announced = true;
      var data = profile();
      data.x = p.x; data.y = p.y; data.t = F.serverTimestamp();
      if (!extrasRejected && kind === 't') { data.k = 't'; extras = true; }
      sentKind = kind;
      F.onDisconnect(r).remove().catch(noop);
      F.set(r, data).catch(function (e) { failed(e, extras); });
      // the tap goes in a second write so people already watching see the counter change (that's what draws the ripple)
      if (pulse) F.update(r, { s: pulse.s, h: pulse.h || null }).catch(function (e) { failed(e, true); });
    } else {
      var u = { x: p.x, y: p.y, t: F.serverTimestamp() };
      if (!extrasRejected && kind !== sentKind) { u.k = kind === 't' ? 't' : null; sentKind = kind; extras = true; }
      if (pulse) { u.s = pulse.s; u.h = pulse.h || null; extras = true; }
      F.update(r, u).catch(function (e) { failed(e, extras); });
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(removeOwn, kind === 't' ? TOUCH_IDLE : SELF_IDLE);
  }
  function removeOwn() {
    clearTimeout(idleTimer);
    clearTimeout(sendTimer); sendTimer = null;
    if (announced && F) F.remove(F.ref(db, 'cursors/' + myId)).catch(noop);
    announced = false;
    last = null;
  }
  // name, colour or tag changed while our cursor is up
  function pushProfile() {
    if (!announced || !F) return;
    var d = profile();
    F.update(F.ref(db, 'cursors/' + myId), { n: d.n || null, c: d.c, g: d.g || null }).catch(failed);
  }

  function position() { return { x: Math.round(mouse.x / docW() * 10000) / 10000, y: Math.round(mouse.y + (window.pageYOffset || 0)) }; }

  // a tap or click: ripple for everyone, and a wave if it landed on somebody's marker
  function tapped() {
    if (!layer || document.hidden) return;
    var sharing = S.get('cursorShare') && !broken;
    // a phone always shows you your own tap; a mouse only when it is being shared (the real pointer is right there)
    if (!sharing && !mouse.touch) return;
    var now = Date.now();
    if (now - tapAt < TAP_EVERY) return;
    tapAt = now;
    var pos = position(), x = Math.round(pos.x * docW()), y = pos.y;
    var target = sharing && !extrasRejected ? peerAt(x, y) : null;
    ripple('me', x, y, myColor(), !!target);
    if (target) popWave('me', x, y);
    if (mouse.touch) showSelf(pos);
    if (!sharing) return;
    if (!F || !roleChecked) return;
    mySeq = mySeq >= 999999999 ? 1 : mySeq + 1;
    clearTimeout(sendTimer); sendTimer = null;
    send(pos, { s: mySeq, h: target });
  }
  function queue() {
    if (sendTimer || !mouse.has || !mouse.inside || !wantShare() || !F || !roleChecked) return;
    sendTimer = setTimeout(function () {
      sendTimer = null;
      if (!mouse.inside || !wantShare()) return;
      var p = position();
      if (last && Math.abs(p.x - last.x) * docW() < 2 && Math.abs(p.y - last.y) < 2) return;
      send(p);
    }, Math.max(0, SEND_EVERY - (Date.now() - sentAt)));
  }

  function listen() {
    if (listening || !F) return;
    listening = true;
    var q = F.query(F.ref(db, 'cursors'), F.orderByChild('t'), F.limitToLast(MAX_SHOWN));
    var seen = function (snap) { showPeer(snap.key, snap.val()); };
    stopFns = [
      F.onChildAdded(q, seen, noop),
      F.onChildChanged(q, seen, noop),
      F.onChildRemoved(q, function (snap) { dropPeer(snap.key); }, noop)
    ];
  }
  function unlisten() {
    stopFns.forEach(function (fn) { try { fn(); } catch (e) {} });
    stopFns = [];
    listening = false;
    dropAllPeers();
  }

  // starts or stops the listening and the sharing to match the settings and whether this tab is showing
  function sync() {
    if (layer) layer.style.display = S.get('cursors') ? '' : 'none';
    if (wantOthers() || wantShare()) loadFirebase();
    if (!F) return;
    if (wantOthers()) listen(); else unlisten();
    if (!wantShare()) removeOwn();
  }

  /* ── start ── */
  function start() {
    buildLayer();
    function note(e) {
      if (e.pointerType && !e.isPrimary) return false;
      mouse.touch = e.pointerType === 'touch';
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true; mouse.inside = true;
      return true;
    }
    document.addEventListener('pointermove', function (e) {
      if (note(e)) { if (mouse.touch && me) showSelf(position()); queue(); }
    }, { passive: true });
    document.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (note(e)) tapped();
    }, { passive: true });
    // scrolling moves a mouse over the page, but a finger isn't resting anywhere, so only a mouse follows the scroll
    window.addEventListener('scroll', function () { if (mouse.has && !mouse.touch) queue(); }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { if (mouse.touch) return; mouse.inside = false; removeOwn(); });
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', removeOwn);

    var lastProfile = '';
    window.addEventListener('jx-settings', function () {
      applyOpacity();
      sync();
      var sig = [myName(), myColor()].join('|');
      if (sig !== lastProfile) { lastProfile = sig; pushProfile(); }
    });
    lastProfile = [myName(), myColor()].join('|');

    // signing in to (or out of) the admin panel in another part of the site changes the tag
    window.addEventListener('storage', function (e) {
      if (e.key !== SAVE_NAME || !F) return;
      checkRole().then(pushProfile);
    });

    window.jxCursors = { reserved: reserved, cleanName: cleanName, colors: COLORS, nameMax: NAME_MAX };
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* ── database rules ──
   * Add these two blocks next to your other nodes in Firebase console > Realtime Database > Rules, then Publish.
   * (Already have them? Only add the three lines for "k", "s" and "h" inside "$id". Without them the cursors still
   * work, but fingers show as arrows and there are no tap ripples or waves.)
   * A tag is only accepted when the code filed in cursorKeys/<id> is the admin code (adminKey, the same one "ping"
   * checks) for "owner", or the moderator code for "mod" (written out the same way your modping rule writes it:
   * replace YOUR_MOD_CODE; keep the real code out of this file, the repo is public).
   *
   *   "cursors": {
   *     ".read": true,
   *     ".indexOn": ["t"],
   *     "$id": {
   *       ".write": true,
   *       ".validate": "newData.hasChildren(['x', 'y', 't'])",
   *       "x": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 1.5" },
   *       "y": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 200000" },
   *       "t": { ".validate": "newData.isNumber() && newData.val() <= now + 60000" },
   *       "n": { ".validate": "newData.isString() && newData.val().length <= 16" },
   *       "c": { ".validate": "newData.isString() && newData.val().matches(/^#[0-9a-fA-F]{6}$/)" },
   *       "k": { ".validate": "newData.val() === 't'" },
   *       "s": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 1000000000" },
   *       "h": { ".validate": "newData.isString() && newData.val().length >= 6 && newData.val().length <= 20" },
   *       "g": { ".validate": "(newData.val() === 'owner' && root.child('adminKey').exists() && root.child('cursorKeys').child($id).child('key').val() === root.child('adminKey').val()) || (newData.val() === 'mod' && root.child('cursorKeys').child($id).child('key').val() === 'YOUR_MOD_CODE')" },
   *       "$other": { ".validate": false }
   *     }
   *   },
   *   "cursorKeys": {
   *     ".read": false,
   *     "$id": {
   *       ".write": true,
   *       ".validate": "newData.hasChildren(['key']) && newData.child('key').isString() && newData.child('key').val().length < 100",
   *       "key": { ".validate": "newData.isString()" },
   *       "$other": { ".validate": false }
   *     }
   *   }
   */
})();
