/*
 * cursors.js: everybody's mouse cursor, live, on the main games page only.
 *
 * Load it on archive/index.html AFTER settings.js (it reads the choices saved there):
 *     <script src="../shared/cursors.js"></script>
 *
 * What it does
 *   - Shows other visitors' cursors on the menu, with their name (if they set one) and a tag.
 *   - Shares your own cursor (name + colour from Settings > Your cursor) with everyone else.
 *   - Only a real mouse counts: phones and tablets don't send a cursor.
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
 *   cursors/<id>     { x, y, t, n?, c?, g? }   x = across the page (0 to 1), y = pixels down the page,
 *                                              t = server time, n = name, c = colour, g = tag
 *   cursorKeys/<id>  { key }                   only written by people who are signed in to the panel
 *   Each cursor removes itself when the person leaves, goes idle for 20 seconds, or the tab is hidden.
 *
 * To keep the traffic small: at most 5 updates a second, only while the mouse really moves, only while
 * the tab is open, and at most 40 cursors are listened to.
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
  var mouse = { x: 0, y: 0, has: false, inside: false };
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
    '#jx-cursors { position: absolute; left: 0; top: 0; width: 100%; height: 0; overflow: hidden; pointer-events: none; z-index: 99990; }',
    '.jx-cur { position: absolute; left: 0; top: 0; will-change: transform; transition: transform .2s linear; }',
    '.jx-cur svg { display: block; width: 16px; height: 22px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .55)); }',
    '.jx-cur-label { position: absolute; left: 13px; top: 17px; display: flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 99px;',
    '  font: 500 12px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; white-space: nowrap; box-shadow: 0 0 0 1px rgba(255, 255, 255, .3), 0 1px 4px rgba(0, 0, 0, .4); }',
    '.jx-cur-tag { padding: 0 6px; border-radius: 99px; font-size: 10px; font-weight: 700; letter-spacing: .06em; line-height: 1.5; }',
    '.jx-cur-tag.owner { background: #ffd54a; color: #2a2100; }',
    '.jx-cur-tag.mod { background: #58a6ff; color: #06182e; }',
    '.jx-cur-label.tagonly { padding: 2px 3px; }',
    '@media print { #jx-cursors { display: none; } }'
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
    sizeLayer();
    applyOpacity();
    window.addEventListener('resize', function () { sizeLayer(); placeAll(); });
    if (window.ResizeObserver) new ResizeObserver(function () { sizeLayer(); placeAll(); }).observe(document.body);
  }
  function sizeLayer() { if (layer) layer.style.height = docH() + 'px'; }
  function applyOpacity() {
    var o = S.get('cursorOpacity');
    if (layer) layer.style.opacity = String(Math.max(0.1, Math.min(1, (typeof o === 'number' ? o : 90) / 100)));
  }

  function fillCursor(el, d) {
    var color = validColor(d.c) ? d.c : colorFor('x'), name = cleanName(d.n), tag = d.g === 'owner' || d.g === 'mod' ? d.g : '';
    el.innerHTML = arrow(color);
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
    var x = p.d.x * docW(), y = Math.min(p.d.y, docH() - 26);
    p.el.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.max(0, Math.round(y)) + 'px,0)';
  }
  function placeAll() { Object.keys(peers).forEach(function (id) { place(peers[id]); }); }

  function showPeer(id, d) {
    if (id === myId || !layer || !d || !num(d.x, 0, 1.5) || !num(d.y, 0, 200000)) return;
    var p = peers[id], sig = [d.c, d.n, d.g].join('|');
    if (!p) {
      p = peers[id] = { el: document.createElement('div'), d: d, seen: Date.now(), sig: '' };
      p.el.className = 'jx-cur';
      layer.appendChild(p.el);
    }
    p.d = d;
    p.seen = Date.now();
    if (p.sig !== sig) { p.sig = sig; fillCursor(p.el, d); }
    p.el.style.display = '';
    place(p);
  }
  function dropPeer(id) {
    var p = peers[id];
    if (!p) return;
    if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
    delete peers[id];
  }
  function dropAllPeers() { Object.keys(peers).forEach(dropPeer); }
  setInterval(function () {
    var now = Date.now();
    Object.keys(peers).forEach(function (id) { if (now - peers[id].seen > PEER_IDLE) peers[id].el.style.display = 'none'; });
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

  function failed(e) {
    announced = false;
    if (!denied(e)) return;
    if (myTag()) { tagRejected = true; window.jxCursorTag = ''; window.dispatchEvent(new Event('jx-cursor-tag')); queue(); }   // try again without the tag
    else broken = true;   // the cursor rules are not published (see the bottom of this file)
  }

  function send(p) {
    if (!F || !roleChecked) return;
    sentAt = Date.now();
    last = p;
    var r = F.ref(db, 'cursors/' + myId);
    if (!announced) {
      announced = true;
      var data = profile();
      data.x = p.x; data.y = p.y; data.t = F.serverTimestamp();
      F.onDisconnect(r).remove().catch(noop);
      F.set(r, data).catch(failed);
    } else {
      F.update(r, { x: p.x, y: p.y, t: F.serverTimestamp() }).catch(failed);
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(removeOwn, SELF_IDLE);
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
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true; mouse.inside = true;
      queue();
    }, { passive: true });
    window.addEventListener('scroll', function () { if (mouse.has) queue(); }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { mouse.inside = false; removeOwn(); });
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
