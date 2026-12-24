/* One floating panel in the site shell, even when a game has keyboard focus.
   The embedded admin page still performs its own role and password checks. */
(() => {
  'use strict';
  const account = window.JXAccount;
  if (!account || !window.__jxShell) return;

  let uid, role, stopWatching;
  let panel, previousFocus, position, drag;
  const margin = 10;

  function setRole(next) {
    if (role !== next) closePanel();
    role = next;
  }

  // Only subscribe to the signed-in user's own flags. Drop stale callbacks
  // and unload the panel immediately on logout, demotion or a staff lock.
  account.onChange(user => {
    stopWatching?.();
    stopWatching = null;
    setRole(null);
    if (!user || (uid && uid !== user.uid)) {
      try { sessionStorage.removeItem('jxAdminSession'); } catch (_) {}
    }
    uid = user?.uid;
    if (!uid) return;
    if (account.isOwner()) return setRole('owner');

    const db = window.firebase.app('inkriot').database();
    const subscriptions = [];
    let active = true, admin = false, mod = false, unlocked = false;
    stopWatching = () => {
      active = false;
      for (const stop of subscriptions) stop();
    };
    function watch(path, update) {
      const ref = db.ref(path);
      const change = snap => {
        if (!active) return;
        update(snap);
        setRole(unlocked && (admin || mod) ? (admin ? 'admin' : 'mod') : null);
      };
      ref.on('value', change, () => change(null));
      subscriptions.push(() => ref.off('value', change));
    }
    watch('admins/' + uid, snap => { admin = snap?.val() === true; });
    watch('staff/' + uid, snap => { mod = snap?.val() === true; });
    watch('adminPanelLocked', snap => { unlocked = !!snap && snap.val() !== true; });
  });

  function place(point) {
    const right = innerWidth - panel.offsetWidth - margin;
    const bottom = innerHeight - panel.offsetHeight - margin;
    const x = Math.max(margin, Math.min(right, point?.x ?? margin));
    const y = Math.max(margin, Math.min(bottom, point?.y ?? bottom));
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
    return { x, y };
  }

  function save() {
    try { localStorage.setItem('jxMiniAdmin:' + uid, JSON.stringify(position)); } catch (_) {}
  }

  function closePanel() {
    if (!panel) return;
    const restore = panel.contains(panel.ownerDocument.activeElement);
    panel.remove();
    panel = drag = null;
    if (restore && previousFocus?.isConnected) {
      previousFocus.ownerDocument.defaultView?.focus();
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
  }

  // Browsers make the shell inert when a child frame enters fullscreen.
  // Mount in the active document so the controls still receive clicks.
  function hostDocument() {
    let doc = document;
    while (doc.fullscreenElement?.contentDocument) doc = doc.fullscreenElement.contentDocument;
    return doc;
  }

  function openPanel(doc) {
    previousFocus = doc.activeElement;
    if (doc.pointerLockElement) doc.exitPointerLock();
    position = null;
    try {
      const saved = JSON.parse(localStorage.getItem('jxMiniAdmin:' + uid));
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) position = saved;
    } catch (_) {}

    panel = document.getElementById('mini-admin-template').content.firstElementChild.cloneNode(true);
    const handle = panel.querySelector('.mini-grip');
    panel.querySelector('.mini-close').onclick = closePanel;
    handle.onpointerdown = e => {
      if (e.button !== 0 || !e.isPrimary || drag) return;
      handle.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX - panel.offsetLeft, y: e.clientY - panel.offsetTop };
    };
    handle.onpointermove = e => {
      if (drag?.id !== e.pointerId) return;
      position = place({ x: e.clientX - drag.x, y: e.clientY - drag.y });
    };
    handle.onlostpointercapture = e => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      if (position) save();
    };
    handle.onkeydown = e => {
      const step = e.shiftKey ? 32 : 8;
      const dir = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[e.key];
      if (!dir) return;
      e.preventDefault();
      position = place({ x: panel.offsetLeft + step * dir[0], y: panel.offsetTop + step * dir[1] });
      save();
    };
    // Match the full panel's cache policy without reloading the game.
    panel.querySelector('iframe').src += '&v=' + Date.now();
    hostDocument().body.appendChild(panel);
    panel.showPopover?.();
    place(position);
    handle.focus({ preventScroll: true });
  }

  function shortcut(e) {
    if (!role || e.isComposing || e.ctrlKey || e.altKey || e.metaKey ||
        document.querySelector('dialog[data-ban]')) return;
    const doc = e.currentTarget.document;
    const target = e.composedPath()[0];
    if (e.key === '/') {
      if (target.isContentEditable || target.closest?.('input, textarea, select, [role="textbox"]') ||
          doc.designMode === 'on') return;
    } else if (e.key !== 'Escape' || !panel) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (panel) closePanel();
    else openPanel(doc);
  }

  // Key events don't bubble across frame boundaries. Bind each same-origin
  // document once, including nested games and replacements after navigation.
  const bound = new WeakSet();
  function bind(doc) {
    if (!doc?.defaultView || bound.has(doc)) return;
    bound.add(doc);
    doc.defaultView.addEventListener('keydown', shortcut, true);
    doc.addEventListener('load', e => {
      if (e.target.localName === 'iframe') bind(e.target.contentDocument);
    }, true);
    for (const frame of doc.querySelectorAll('iframe')) bind(frame.contentDocument);
  }
  window.__jxBindShortcuts = bind; // gate.js runs before each game initializes.
  bind(document);
  window.addEventListener('resize', () => { if (panel) place(position); });
  document.addEventListener('fullscreenchange', () => {
    if (panel && panel.ownerDocument !== hostDocument()) closePanel();
  });
  window.addEventListener('pagehide', closePanel);
})();
