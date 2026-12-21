// Game names are untrusted. Only display tags for account IDs checked by Firebase rules.
(function () {
  'use strict';
  const style = document.createElement('style');
  style.textContent = '.jx-role:not(:empty){display:inline-block;vertical-align:middle;margin-inline-start:5px;padding:2px 6px;border-radius:6px;color:white;background:#0369a1;font:600 11px/1.3 "Segoe UI", -apple-system, system-ui, sans-serif;letter-spacing:normal;text-transform:none;white-space:nowrap;text-shadow:none}.jx-role[data-role=OWNER]{background:#7537cc}.jx-role[data-role=ADMIN]{background:#b33939}';
  style.textContent += '.jx-crown:not(:empty){display:inline-block;vertical-align:middle;background:linear-gradient(110deg,#ffe08b,#ffba46);color:#352008;font:600 11px/1.3 "Segoe UI", -apple-system, system-ui, sans-serif;white-space:nowrap;letter-spacing:normal;text-transform:none;border-radius:6px;padding:1px 6px;margin-inline-start:5px;box-shadow:0 0 12px #ffbf4040;text-shadow:none}';
  document.head.appendChild(style);
  const watchers = new Map();
  function paint(slot, label) {
    if (slot.dataset.role === label) return;
    slot.dataset.role = label;
    slot.textContent = label.slice(0, 1) + label.slice(1).toLowerCase();
  }
  function refresh() {
    const visible = new Map();
    for (const slot of document.querySelectorAll('[data-jx-uid]')) {
      const uid = slot.dataset.jxUid;
      const crown = slot.nextElementSibling;
      if (crown?.classList.contains('jx-crown')) {
        const badge = uid === window.jxRngChampion ? '♛ RNG #1' : '';
        if (crown.textContent !== badge) crown.textContent = badge;
      }
      if (uid === JXAccount.OWNER_UID) { paint(slot, 'OWNER'); continue; }
      if (!visible.has(uid)) visible.set(uid, []);
      visible.get(uid).push(slot);
    }
    for (const [uid, entry] of watchers) {
      if (!visible.has(uid)) {
        entry.stop.forEach(off => off());
        watchers.delete(uid);
      }
    }
    for (const [uid, slots] of visible) {
      const existing = watchers.get(uid);
      if (existing) {
        existing.slots = slots;
        existing.render();
        continue;
      }
      const entry = {slots, stop:[]};
      watchers.set(uid, entry);
      entry.render = () => entry.slots.forEach(s => paint(s, entry.admins ? 'ADMIN' : entry.staff ? 'MOD' : ''));
      for (const group of ['admins','staff']) {
        const ref = firebase.app('inkriot').database().ref(group + '/' + uid);
        const update = snap => { entry[group] = snap.val() === true; entry.render(); };
        ref.on('value', update, () => { entry[group] = false; entry.render(); });
        entry.stop.push(() => ref.off('value', update));
      }
    }
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; refresh(); });
  }
  window.jxRole = uid => {
    if (typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid) || uid === 'guest') return '';
    schedule();
    return '<span class="jx-role" data-jx-uid="' + uid + '"></span><span class="jx-crown"></span>';
  };
  window.addEventListener('jx-rng-leader', schedule);
  // A match can end without another name being drawn.
  setInterval(() => { if (watchers.size) schedule(); }, 15000);
})();
