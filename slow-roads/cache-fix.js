/*
 * cache-fix.js: Slow Roads' "it keeps refreshing" rescue.
 *
 * When Slow Roads breaks (usually after changing the world or the vehicle), the page just refreshes over and
 * over. This notices that (4 loads within 45 seconds) and shows a box offering to clear Slow Roads' saved data.
 *
 * Slow Roads shares the browser's storage with the rest of the site, so "clear" only removes what Slow Roads
 * itself saved, never the site's settings, logins or favorites. It knows which keys are Slow Roads' two ways:
 * the names the game is known to use (KNOWN below), and any key the game's own scripts wrote while running
 * here (remembered in "jxSlowRoadsKeys"). Needs to be loaded BEFORE the game's scripts (it is, in <head>).
 */
(function () {
  'use strict';
  var LOADS = 'jxSlowRoadsLoads', KEYS = 'jxSlowRoadsKeys';
  var NEED = 4, WITHIN_MS = 45000;
  var KNOWN = /^(config-|records_|speed-control_|seen-|achievement-|no_prompt_)|^(seed|seed_failed|start-node|reloading|restore-progress|force-allow-mobile|has-autodrive|barrier-fix|unsent-feedback|AudioLevel|Units|AutoPause|DoubleTap|ShowWorm|Barriers)$/;
  var ls, set0, remove0;
  try { ls = window.localStorage; set0 = Storage.prototype.setItem; remove0 = Storage.prototype.removeItem; } catch (e) { return; }

  function readList(key) {
    try { var v = JSON.parse(ls.getItem(key)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function writeList(key, list) { try { set0.call(ls, key, JSON.stringify(list)); } catch (e) {} }

  // remember every key the game's own scripts save (checked by where the call came from)
  var mine = {};
  readList(KEYS).forEach(function (k) { mine[k] = 1; });
  var seen = {};
  try {
    Storage.prototype.setItem = function (k, v) {
      try {
        if (this === ls && typeof k === 'string' && !seen[k]) {
          seen[k] = 1;
          if (!mine[k] && /\/slow-roads\/static\/js\//.test(new Error().stack || '')) {
            mine[k] = 1;
            writeList(KEYS, Object.keys(mine));
          }
        }
      } catch (e) {}
      return set0.apply(this, arguments);
    };
  } catch (e) {}

  // count this load
  var now = Date.now();
  var loads = readList(LOADS).filter(function (t) { return typeof t === 'number' && now - t < WITHIN_MS; });
  loads.push(now);
  writeList(LOADS, loads);
  if (loads.length < NEED) return;

  function clearSlowRoads() {
    var names = Object.keys(mine);
    for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && KNOWN.test(k)) names.push(k); }
    names.forEach(function (k) { if (k !== LOADS) try { remove0.call(ls, k); } catch (e) {} });
    try { remove0.call(ls, KEYS); remove0.call(ls, LOADS); } catch (e) {}
  }

  function show() {
    var d = document, box = d.createElement('div');
    box.setAttribute('popover', 'manual');
    box.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(420px,calc(100vw - 32px));height:fit-content;box-sizing:border-box;padding:22px;border:1px solid rgba(255,255,255,.18);border-radius:14px;background:#151515;color:#eee;font:15px/1.45 system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6)';
    box.innerHTML = '<div style="font-size:18px;font-weight:600;margin-bottom:8px">Slow Roads keeps refreshing</div>' +
      '<div style="color:#bbb;margin-bottom:16px">It looks like the page has restarted several times in a row. That usually means its saved world or vehicle settings are broken. Clearing the Slow Roads cache fixes it. It only removes Slow Roads\u2019 saved settings and records, nothing else on the site.</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"></div>';
    var row = box.lastChild;
    function btn(label, main, fn) {
      var b = d.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'flex:1;min-width:140px;padding:10px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.2);font:inherit;cursor:pointer;color:' + (main ? '#111' : '#eee') + ';background:' + (main ? '#fff' : 'transparent');
      b.addEventListener('click', fn); row.appendChild(b);
    }
    btn('Clear Slow Roads cache', true, function () { clearSlowRoads(); location.reload(); });
    btn('Not now', false, function () { writeList(LOADS, []); try { box.hidePopover(); } catch (e) {} box.remove(); });
    (d.body || d.documentElement).appendChild(box);
    try { box.showPopover(); } catch (e) {}   // top layer, so nothing the game or lock.js draws can cover it
    // keep it on top if something else grabs the top layer after it
    var t = null;
    new MutationObserver(function () {
      clearTimeout(t);
      t = setTimeout(function () { try { if (box.isConnected) { box.hidePopover(); box.showPopover(); } } catch (e) {} }, 100);
    }).observe(d.documentElement, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
