/*
 * lock.js  -  build 2026-12-07-e
 *
 * ONE script that does everything on a page: the loading screen, the purple notification bar, polls, the
 * sounds, the jumpscare (with its fade-out), the silent screen glitch, the blink, the image flash, the blur and disco toggles and the black lock screen.
 * It also reports the page's name to the "Live traffic" list in the admin panel, and saves one
 * "visit" per person per page (shown in the admin's "Recent traffic" list). Refreshing or switching
 * pages doesn't count again until the person has been away from the site for 30 minutes.
 *
 * This file lives in the site's "shared" folder. Each page only needs ONE line,
 * anywhere in the page (as near the top as you can, so the loading screen appears right away). Change "Crates" to the name you want to see in Live traffic:
 *
 *     <script src="../shared/lock.js" data-name="Crates"></script>
 *
 * (The home page uses src="shared/lock.js" data-name="Menu".)
 *
 * Because every page loads this one file, changing it updates every page the next time
 * it is opened or reloaded.
 * Nothing inside the pages ever needs to be edited again.
 *
 * Optional extras on that same line:
 *     data-cover="true"   the notification covers the whole page (tap the X to dismiss)
 *                         instead of being a bar across the top
 *     data-lock="off"     this page never gets locked, jumpscared, glitched, blinked, blurred, disco'd or flashed (every other
 *                         page does, the menu included)
 *     data-loading="off"  no loading screen on this page (the menu has one too, unless you turn it off like this)
 *     data-loading-catalog  track all game thumbnails on the games menu, including decoding
 *     data-loading-seconds="1"  shortest time the loading screen stays up (default 1, up to 15). It stays
 *                         longer until the page, its fonts, the site's lock/notification status and the
 *                         menu's pictures have really loaded, so this is only the floor, not a wait
 *     data-style="site"     the flat look (no shadow) for the notification and polls
 *     data-debug="1"      shows a little green status box (you can also add ?debug=1 to
 *                         the page's address) - handy to see why something isn't working
 *
 * Keep these files in the same folder as this file:
 *     jumpscare.png, jumpscare.mp3, firebase-config.js, index.html, and the "sounds" folder (the soundboard sounds)
 */
/* Only runs inside the main page's frame (see gate.js). Anywhere else: back to the main page. */
(function () {
  try { if (window.top !== window && window.top.__jxShell === true) return; } catch (e) {}
  document.documentElement.style.display = "none";
  location.replace("/");
})();

(function () {
  "use strict";

  // If the page includes this script twice, only the first copy runs.
  if (window.__siteNoticeLoaded) return;
  window.__siteNoticeLoaded = true;

  // Load motion alongside Firebase. Notices still work if the animation file is unavailable.
  function showNoticeCard(card, display, id, items) {
    if (window.jxNoticeMotion) window.jxNoticeMotion(card, display, id, items, cover && card === box);
    else card.style.display = display || "none";
  }

  var BUILD = "2026-12-07-e";

  // The Menu button gets a new ?v= on every press. With the same address the browser can reuse the copy of the
  // menu it saved earlier, which is missing any games added since.
  function freshMenu(e) {
    var home = e.target && e.target.closest && e.target.closest("#jx-home");
    if (home) home.href = "../archive/?v=" + Date.now();
  }
  document.addEventListener("click", freshMenu, true);
  document.addEventListener("auxclick", freshMenu, true);

  // ===========================================================================
  // SETTINGS (same values as your firebase-config.js)
  // ===========================================================================
  var DB_URL = "https://jaxxedarchive-default-rtdb.firebaseio.com";
  var PROJECT_ID = "jaxxedarchive";
  var FALLBACK_SITE = location.origin + "/shared/";   // used only if this script's own address can't be read
  var SDK_URL = "https://www.gstatic.com/firebasejs/10.12.2/";

  var JS_AUDIO = "jumpscare.mp3";
  var JS_IMAGE = "jumpscare.png";
  var JS_FADE_S = 1;            // the jumpscare fades out into the page over the last this-many seconds of its audio
  var JS_FALLBACK_S = 3;        // how long to show it if the audio's length can't be read
  var JS_MAX_S = 60;            // safety net so it can never get stuck on screen
  var GLITCH_SIGNAL = "__glitch__.mp3";  // sent like a sound, but means "glitch the screen" (no such file; must match index.html)
  var BLINK_SIGNAL = "__blink__.mp3";    // same idea, means "blink the screen"
  var FLASH_SIGNAL = "__flash__/";       // silent picture controls (must match index.html)
  var FLASH_TYPES = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;
  var SOUND_MAX_AGE_MS = 45000; // ignore a sound older than this (a device that just woke up)
  var CHECK_MS = 5000;          // plain-web-request check, in case the live connection quietly drops (iPads do that)

  var LOAD_MIN_S = 1;           // the loading screen stays up at least this long (so it never just flashes)...
  var LOAD_MAX_S = 15;          // ...and never longer than this, even if the page is still loading
  var LOAD_READ_MS = 1500;      // shortest time a sentence is on screen, so it can be read
  var LOAD_WAIT_MS = 1500;      // how long to wait for the newest sentence list before using the saved copy
  var LOAD_THUMBS_MAX = 30;     // cap speculative lazy-image downloads on non-catalog pages

  var Z = 2147483647;
  var FONT = "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  // ===========================================================================
  // This script's own <script> tag: gives us its folder and the options
  // ===========================================================================
  var thisScript = document.currentScript;
  if (!thisScript) {
    var tags = document.getElementsByTagName("script");
    for (var ti = tags.length - 1; ti >= 0; ti--) {
      if (/(^|\/)lock\.js([?#]|$)/.test(tags[ti].getAttribute("src") || "")) { thisScript = tags[ti]; break; }
    }
  }
  var selfUrl = null;
  try { selfUrl = new URL(thisScript.src); } catch (e) {}

  // Files (jumpscare.png, sounds...) are looked for in the same folder this script came from.
  var base = FALLBACK_SITE;
  try { if (selfUrl && /^https?:$/.test(selfUrl.protocol)) base = new URL(".", selfUrl.href).href; } catch (e) {}
  var baseOrigin = "";
  try { baseOrigin = new URL(base).origin; } catch (e) {}
  function assetUrl(name) { try { return new URL(name, base).href; } catch (e) { return name; } }
  var motionScript = document.createElement("script");
  motionScript.src = assetUrl("notice-motion.js");
  motionScript.async = true;
  (document.head || document.documentElement).appendChild(motionScript);

  // Options come from data-xxx="..." on the script tag (or ?xxx=... on its address)
  function opt(name) {
    var v = null;
    try { if (thisScript && thisScript.hasAttribute("data-" + name)) v = thisScript.getAttribute("data-" + name); } catch (e) {}
    if (v === null) { try { if (selfUrl && selfUrl.searchParams.has(name)) v = selfUrl.searchParams.get(name); } catch (e) {} }
    return v === null ? "" : String(v).replace(/^\s+|\s+$/g, "");
  }
  function flag(name) {
    var v = null;
    try { if (thisScript && thisScript.hasAttribute("data-" + name)) v = thisScript.getAttribute("data-" + name); } catch (e) {}
    if (v === null) { try { if (selfUrl && selfUrl.searchParams.has(name)) v = selfUrl.searchParams.get(name); } catch (e) {} }
    return v !== null && !/^(0|false|no|off)$/i.test(String(v).replace(/^\s+|\s+$/g, ""));
  }
  var pageParams = null;
  try { pageParams = new URLSearchParams(location.search); } catch (e) {}
  function pageParam(n) { try { return pageParams ? String(pageParams.get(n) || "").replace(/^\s+|\s+$/g, "") : ""; } catch (e) { return ""; } }

  var cover = flag("cover");
  var siteStyle = opt("style") === "site";
  var DEBUG = flag("debug") || pageParam("debug") === "1";

  // Firebase doesn't allow . $ # [ ] / in names, so those are swapped for dashes
  function cleanName(s) {
    return String(s || "").replace(/[.$#\[\]\/\u0000-\u001f\u007f]/g, "-").replace(/^\s+|\s+$/g, "").slice(0, 60);
  }
  // The name shown in the admin's Live traffic list
  function pageName() {
    return cleanName(opt("name") || document.title) || "Unknown page";
  }
  // The admin buttons (lock, jumpscare, glitch, blink, blur, disco) reach every page unless it says data-lock="off"
  function isExempt() { return /^(off|false|no|0)$/i.test(opt("lock")); }
  // The menu is the one page with a way into the admin panel, so its lock screen keeps one (see buildLock)
  var MENU_RE = /^([a-z]+[ _-]?)?menu$/i;
  function isMenu() { return MENU_RE.test(pageName()); }

  // ===========================================================================
  // Small helpers
  // ===========================================================================
  function el(tag, css) { var e = document.createElement(tag); if (css) e.style.cssText = css; return e; }
  function root() { return document.documentElement; }   // not <body>: pages that replace the body can't remove our stuff
  function onReady(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn();
  }
  function stopEvent(e) { e.preventDefault(); e.stopPropagation(); }
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, ms); })]);
  }
  // Firebase hands back a list like ["yes","no"] as an array (or sometimes as {0:"yes",1:"no"}).
  function toArr(v) {
    if (Array.isArray(v)) return v.map(String);
    if (v && typeof v === "object") return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return String(v[k]); });
    return [];
  }
  // A page in full screen hides everything we draw, so leave full screen first
  function leaveFullscreen() {
    try {
      var d = document;
      if (d.fullscreenElement || d.webkitFullscreenElement) {
        var p = (d.exitFullscreen || d.webkitExitFullscreen).call(d);
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
    try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
  }
  function pauseMedia() {
    try {
      var m = document.querySelectorAll("audio,video");
      for (var i = 0; i < m.length; i++) if (!m[i].paused) m[i].pause();
    } catch (e) {}
  }

  // ===========================================================================
  // Debug box (only with data-debug="1" or ?debug=1)
  // ===========================================================================
  var dbgEl = null, dbgData = {}, dbgOrder = [];
  function dbg(k, v) {
    if (!DEBUG) return;
    if (!Object.prototype.hasOwnProperty.call(dbgData, k)) dbgOrder.push(k);
    dbgData[k] = v;
    if (!dbgEl) {
      dbgEl = el("div", "position:fixed;left:4px;bottom:4px;max-width:96%;z-index:" + Z + ";padding:6px 8px;background:rgba(0,0,0,.85);" +
        "color:#7CFC00;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all;" +
        "pointer-events:none;border-radius:6px;");
    }
    dbgEl.textContent = dbgOrder.map(function (x) { return x + ": " + dbgData[x]; }).join("\n");
    if (!dbgEl.parentNode) root().appendChild(dbgEl);
  }

  // The visitor's own choices from the menu's Settings button (saved by settings.js)
  function pref(name) {
    try { var v = JSON.parse(localStorage.getItem("jxSettings")); return v ? v[name] : undefined; } catch (e) { return undefined; }
  }
  function wants(name) { return pref(name) !== false; }   // everything is on until it's switched off

  // ===========================================================================
  // State shared by the parts below
  // ===========================================================================
  var live = null;          // the Firebase live connection (null until loaded, or if the page blocks it)
  var liveAt = {};          // when the live connection last reported each node, so an older plain request can't undo it
  var serverOffset = 0;     // server clock minus this device's clock
  var msg = null;           // latest message/public: {text, id, locked, blur, disco}
  var locked = false;
  var pollData = null;      // latest poll/public
  var lockEl = null, lockLabel = null, prevOverflow = null;
  var jsBox = null, jsTimer = null, jsRun = 0, jsRaf = 0, jsEndAt = null, jsDetach = null, jsStyle = null, jsWarm = null;
  var stack = null, box = null, uiBuilt = false;
  var loadEl = null;        // the loading screen, while it's up
  var loadSig = {};         // real work that has finished ("status", "live"): the parts below set these, the loading screen reads them
  function loadSignal(name) { loadSig[name] = true; }

  var audio = new Audio();
  audio.preload = "auto";
  var unlocked = false, unlocking = false, soundActive = false, silentUrl = null;
  audio.addEventListener("ended", function () { soundActive = false; });
  audio.addEventListener("error", function () { soundActive = false; });

  // ===========================================================================
  // LOCK SCREEN
  // ===========================================================================
  function buildLock() {
    lockEl = el("div",
      "position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;z-index:" + Z + ";" +
      "background:#000;color:#fff;display:flex;align-items:center;justify-content:center;" +
      "text-align:center;padding:16px;box-sizing:border-box;" +
      "font:600 24px/1.3 -apple-system,system-ui,'Segoe UI',Roboto,sans-serif;" +
      "-webkit-user-select:none;user-select:none;touch-action:none;");
    lockEl.setAttribute("role", "alert");
    lockLabel = el("span", "max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;");
    lockEl.appendChild(lockLabel);
    // Stop taps from reaching the page underneath
    ["touchstart", "touchmove", "mousedown", "mouseup", "click", "contextmenu", "wheel"].forEach(function (t) {
      lockEl.addEventListener(t, stopEvent, { passive: false });
    });
    if (isMenu()) addAdminCorner(lockEl);
  }

  // Without this, locking all pages would also shut the admin out of the button that unlocks them:
  // on the locked menu, press and hold the bottom left corner (where the menu button is) for 1 second
  // to open the admin panel. It's invisible, and the panel still asks for the code.
  function addAdminCorner(screen) {
    var corner = el("div", "position:absolute;left:0;bottom:0;width:90px;height:90px;touch-action:none;" +
      "-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;");
    corner.setAttribute("data-sn-admin", "");
    var timer = null;
    function cancel() { clearTimeout(timer); timer = null; }
    corner.addEventListener("pointerdown", function (e) {
      cancel();
      if (!e.isPrimary || e.button !== 0) return;
      timer = setTimeout(function () { location.href = new URL("../admin/", base).href; }, 1000);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { corner.addEventListener(t, cancel); });
    screen.appendChild(corner);
  }

  // An open pop-up window (such as Settings) is drawn above everything else, so it has to close
  function closeDialogs() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll("dialog[open]"), function (d) { d.close(); });
    } catch (e) {}
  }

  function attachLock() {
    var r = root();
    // keep a jumpscare that is on screen right now above the lock screen
    if (jsBox && jsBox.parentNode === r && jsBox.style.display === "flex") r.insertBefore(lockEl, jsBox);
    else r.appendChild(lockEl);
    if (dbgEl && dbgEl.parentNode === r) r.appendChild(dbgEl);
  }

  function ours(n) { return !!n && (n === lockEl || n === jsBox || n === stack || n === box || n === dbgEl || n === blurEl || n === discoEl); }

  // Called every second while locked: put the lock screen back if the page removed it or covered it
  function keepLock() {
    if (!lockEl) return;
    closeDialogs();
    var r = root();
    if (lockEl.parentNode !== r || !ours(r.lastElementChild)) attachLock();
  }

  function showLock() {
    loadRemove();
    glitchStop();
    blinkStop();
    flashStop();
    closeDialogs();
    attachLock();
    if (prevOverflow === null) { prevOverflow = root().style.overflow; root().style.overflow = "hidden"; }
    leaveFullscreen();
    pauseMedia();
  }

  function hideLock() {
    if (lockEl && lockEl.parentNode) lockEl.parentNode.removeChild(lockEl);
    if (prevOverflow !== null) { root().style.overflow = prevOverflow; prevOverflow = null; }
  }

  function setLocked(on) {
    on = !!on && !isExempt();
    dbg("locked", on ? "YES" : (isExempt() ? "no (this page is exempt)" : "no"));
    if (on) {
      if (!lockEl) buildLock();
      var custom = msg && typeof msg.lockMessage === "string" && msg.lockMessage.trim().slice(0, 160);
      var label = custom || "This device has been locked.";
      if (lockLabel.textContent !== label) lockLabel.textContent = label;
    }
    if (on === locked) { if (on) keepLock(); return; }
    locked = on;
    if (on) showLock(); else hideLock();
    renderNotice();
    renderPoll();
  }

  // While locked or loading, plain keys don't reach the page (browser shortcuts like Ctrl+R and F5 still work)
  function blockKey(e) {
    if (!locked && !loadEl) return;
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key || "")) return;
    e.preventDefault(); e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  }

  // ===========================================================================
  // LOADING SCREEN: the site's spinning star logo, "Loading...", a progress bar and a random sentence from the admin's list
  // (loading/public = {id, text}, one sentence per line). The last list seen is saved on the
  // device, so a sentence still shows if the newest one can't be fetched quickly.
  //
  // The screen does real work: it stays up until the things below have actually loaded, then leaves
  // (at least LOAD_MIN_S after it appeared, at most LOAD_MAX_S). The bar fills as each one finishes.
  //   page      the page and everything it uses (the browser's "load" event)
  //   fonts     the page's fonts, so the text doesn't jump when they arrive
  //   status    the first answer about the site's lock, notice and poll, so a locked page is already
  //             locked when the screen goes away (no flash of the page first)
  //   live      the live connection (notifications and the Live traffic list)
  //   pictures  the page's lazy-loaded pictures (the menu's game thumbnails), downloaded ahead of time
  // A task that is blocked or very slow (a school network that blocks something) only holds the
  // screen for its "soft" number of seconds; the page task is held back only by LOAD_MAX_S.
  // ===========================================================================
  var loadTimer = null;

  function loadRemove() {
    clearInterval(loadTimer);
    if (loadEl && loadEl.parentNode) loadEl.parentNode.removeChild(loadEl);
    loadEl = null;
  }

  function toSentences(text) {
    return String(text || "").split("\n").map(function (s) { return s.replace(/^\s+|\s+$/g, ""); }).filter(Boolean);
  }

  // A random sentence, but not the same one twice in a row
  function randomSentence(list) {
    var last = null;
    try { last = localStorage.getItem("siteLoadingLast"); } catch (e) {}
    var choices = list.filter(function (s) { return s !== last; });
    if (!choices.length) choices = list;
    var s = choices.length ? choices[Math.floor(Math.random() * choices.length)] : "";
    try { localStorage.setItem("siteLoadingLast", s); } catch (e) {}
    return s;
  }

  // The site's logo (the four-point star in favicon.gif), drawn here so it needs no download. It rests,
  // whips round once and settles, with two faded copies trailing it and a glow that swells on each turn.
  var LOGO_SVG = "<svg viewBox='0 0 100 100' width='100%' height='100%' aria-hidden='true' style='display:block;overflow:visible'>" +
    "<path fill='#9b30f8' d='M50 6L38 38L6 50L38 62L50 94Z'/><path fill='#c57dff' d='M50 6L62 38L94 50L62 62L50 94Z'/></svg>";
  var LOGO_CSS =
    "@keyframes jxSpin{0%,12%{transform:rotate(0) scale(1)}50%{transform:rotate(180deg) scale(.82)}88%,100%{transform:rotate(360deg) scale(1)}}" +
    "@keyframes jxGlow{0%,12%,88%,100%{opacity:.35;transform:scale(.85)}50%{opacity:.9;transform:scale(1.2)}}" +
    ".jx-star{position:absolute;top:0;left:0;width:100%;height:100%;animation:jxSpin 1.9s cubic-bezier(.65,0,.35,1) infinite}" +
    "@media (prefers-reduced-motion:reduce){.jx-star{animation:none}}";

  // The theme's colours for the logo. settings.js saves the theme as the filter for the home button,
  // "hue-rotate(Ndeg) saturate(S)", N counted from the logo's purple (276). Working the colours out from that
  // keeps them as bright as the recoloured logo on the menu (a CSS filter would turn orange and yellow muddy).
  function logoColors() {
    var m = /^hue-rotate\((-?[\d.]+)deg\) saturate\(([\d.]+)\)$/.exec(pref("iconFilter") || "");
    var h = m ? (276 + parseFloat(m[1])) % 360 : 272, k = m ? parseFloat(m[2]) : 1;
    function c(sat, light, alpha) { return "hsla(" + h + "," + Math.min(100, Math.round(sat * k)) + "%," + light + "%," + alpha + ")"; }
    return { dark: c(92, 58, 1), light: c(100, 74, 1), bar: c(100, 68, 1), glow: c(100, 62, .55), none: c(100, 62, 0) };
  }

  function loadLogo(colors) {
    var box = el("div", "flex:none;position:relative;width:84px;height:84px;");
    box.appendChild(el("div", "position:absolute;top:-30px;left:-30px;right:-30px;bottom:-30px;border-radius:50%;" +
      "background:radial-gradient(circle," + colors.glow + "," + colors.none + " 68%);animation:jxGlow 1.9s ease-in-out infinite;"));
    [[".14s", ".16"], [".07s", ".32"], ["0s", "1"]].forEach(function (t) {   // trails first, the real star on top
      var star = el("div", "opacity:" + t[1] + ";animation-delay:" + t[0] + ";");
      star.className = "jx-star";
      star.innerHTML = LOGO_SVG.replace("#9b30f8", colors.dark).replace("#c57dff", colors.light);
      box.appendChild(star);
    });
    return box;
  }

  function loadStart() {
    if (/^(off|false|no|0)$/i.test(opt("loading")) || !wants("loading")) return;

    var font = el("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap";
    var style = el("style");
    style.textContent = LOGO_CSS;
    (document.head || root()).appendChild(font);
    (document.head || root()).appendChild(style);

    var text = "margin:0;padding:0;color:#fff;font-family:Roboto," + FONT + ";letter-spacing:normal;text-transform:none;text-shadow:none;";
    loadEl = el("div",
      "position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;z-index:" + Z + ";box-sizing:border-box;padding:24px;" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;overflow:hidden;" +
      "background:" + (/^hsl\([\d ,.%-]+\)$/.test(pref("loadBg") || "") ? pref("loadBg") : "#0f0f0f") + ";" +
      "-webkit-user-select:none;user-select:none;touch-action:none;opacity:1;transition:opacity .4s ease;");
    loadEl.setAttribute("role", "status");
    var colors = logoColors(), logo = loadLogo(colors);
    var title = el("div", text + "margin-top:30px;font-size:22px;font-weight:500;line-height:1.2;");
    title.textContent = "Loading...";
    // progress bar: fills as the real loading tasks (see above) finish
    var bar = el("div", "flex:none;width:220px;max-width:70%;height:4px;margin-top:18px;border-radius:2px;overflow:hidden;" +
      "background:rgba(255,255,255,.12);");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-valuenow", "0");
    var fill = el("div", "width:0%;height:100%;border-radius:2px;background:" + colors.bar + ";transition:width .35s ease;");
    bar.appendChild(fill);
    if (pref("iconFilter") === "rainbow" && wants("motion")) [logo, bar].forEach(function (e) {   // Rainbow theme: cycle like the menu
      if (e.animate) e.animate([{ filter: "hue-rotate(0deg)" }, { filter: "hue-rotate(360deg)" }], { duration: 1000, iterations: Infinity, easing: "steps(12)" });
    });
    var what = el("div", text + "margin-top:10px;min-height:1.3em;font-size:13px;font-weight:400;line-height:1.3;color:#7d7d7d;");
    var line = el("div", text + "margin-top:16px;max-width:560px;min-height:3em;font-size:16px;font-weight:400;line-height:1.5;" +
      "color:#a0a0a0;overflow-wrap:anywhere;word-wrap:break-word;opacity:0;transition:opacity .3s ease;");
    loadEl.appendChild(logo); loadEl.appendChild(title); loadEl.appendChild(bar); loadEl.appendChild(what); loadEl.appendChild(line);
    // Stop taps from reaching the page underneath
    ["touchstart", "touchmove", "mousedown", "mouseup", "click", "contextmenu", "wheel"].forEach(function (t) {
      loadEl.addEventListener(t, stopEvent, { passive: false });
    });
    root().appendChild(loadEl);

    var began = Date.now(), picked = false, shownAt = null;
    function show(list) {
      if (picked) return;                 // one sentence per load: it never swaps while being read
      picked = true;
      var s = randomSentence(list);
      if (!s) return;
      line.textContent = s;               // textContent: sentences can't inject HTML
      line.style.opacity = "1";
      shownAt = Date.now();
    }
    function showSaved() {
      var saved = "";
      try { saved = localStorage.getItem("siteLoadingList") || ""; } catch (e) {}
      show(toSentences(saved));
    }
    setTimeout(showSaved, LOAD_WAIT_MS);
    try {
      fetch(DB_URL + "/loading/public.json?t=" + began, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status + (r.status === 401 ? " (database rules don't allow reading this)" : ""));
        return r.json();
      }).then(function (v) {
        var all = v && typeof v.text === "string" ? v.text : "";
        try { localStorage.setItem("siteLoadingList", all); } catch (e) {}
        dbg("loading sentences", String(toSentences(all).length));
        show(toSentences(all));
      }).catch(function (e) {
        dbg("loading sentences", "FAILED: " + ((e && e.message) || e));
        showSaved();
      });
    } catch (e) { showSaved(); }

    var min = parseFloat(opt("loading-seconds"));
    min = (min >= 0 && min <= LOAD_MAX_S ? min : LOAD_MIN_S) * 1000;

    // ---- the real work the screen waits for ----
    var pageLoaded = document.readyState === "complete";
    var fontsDone = false;
    function waitFonts() {
      try {
        if (!document.fonts || !document.fonts.ready) { fontsDone = true; return; }
        document.fonts.ready.then(function () { fontsDone = true; }, function () { fontsDone = true; });
      } catch (e) { fontsDone = true; }
    }
    if (pageLoaded) waitFonts();
    window.addEventListener("load", function () { pageLoaded = true; waitFonts(); });   // fonts the page uses are known once it has loaded

    // Pictures that wait to be scrolled to (loading="lazy") would only show up after the screen is gone,
    // so download them now. They land in the browser's cache and appear instantly afterwards.
    var picGot = 0, picTotal = 0, picScanned = false;
    var catalog = flag("loading-catalog");
    onReady(function () {
      if (catalog) {
        // Use the actual card images so the browser can paint every row on the
        // first scroll. A failed image leaves the card's existing fallback.
        var thumbs = document.querySelectorAll("#catalog .card-media img");
        picTotal = thumbs.length;
        picScanned = true;
        function finished() { picGot++; }
        Array.prototype.forEach.call(thumbs, function (img) {
          if (img.decode) img.decode().then(finished, finished);
          else if (img.complete) finished();
          else {
            img.addEventListener("load", finished, { once: true });
            img.addEventListener("error", finished, { once: true });
          }
        });
        return;
      }
      var urls = [];
      try {
        var imgs = document.querySelectorAll('img[loading="lazy"]');
        for (var i = 0; i < imgs.length && urls.length < LOAD_THUMBS_MAX; i++) {
          var u = imgs[i].currentSrc || imgs[i].src;
          if (u && urls.indexOf(u) < 0) urls.push(u);
        }
      } catch (e) {}
      picTotal = urls.length;
      picScanned = true;
      urls.forEach(function (u) {
        var im = new Image();
        im.onload = im.onerror = function () { im.onload = im.onerror = null; picGot++; };   // a missing picture still counts: the page hides it
        im.src = u;
      });
    });

    // label shown under the bar, how much it counts for, and how many seconds it may hold the screen (0 = until LOAD_MAX_S)
    var tasks = [
      { id: "page",     label: "Loading the page",              w: 3, soft: 0,   done: function () { return pageLoaded; } },
      { id: "fonts",    label: "Loading fonts",                 w: 1, soft: 4,   done: function () { return fontsDone; } },
      { id: "status",   label: "Checking the site's status",    w: 2, soft: 4,   done: function () { return !!loadSig.status; } },
      { id: "live",     label: "Connecting",                    w: 1, soft: 2.5, done: function () { return !!loadSig.live; } },
      { id: "pictures", label: "Getting the pictures ready",    w: 2, soft: catalog ? 0 : 5,
        done: function () { return picScanned && picGot >= picTotal; },
        part: function () { return picScanned && picTotal ? picGot / picTotal : 0; },
        note: function () { return picScanned && picTotal ? " (" + picGot + "/" + picTotal + ")" : ""; } }
    ];
    var shownFrac = 0;   // the bar only ever moves forward
    // Checks every task. Returns {all: everything is done, text: what is still loading}.
    function loadWork(now) {
      var total = 0, got = 0, label = "";
      for (var i = 0; i < tasks.length; i++) {
        var t = tasks[i];
        if (!t.ok) {
          var d = false;
          try { d = !!t.done(); } catch (e) { d = true; }
          if (!d && t.soft && now - began >= t.soft * 1000) d = true;   // blocked or slow: stop waiting for it
          if (d) { t.ok = true; dbg("loading: " + t.id, "done after " + (now - began) + " ms"); }
        }
        total += t.w;
        if (t.ok) got += t.w;
        else {
          var part = 0;
          try { part = t.part ? t.part() : 0; } catch (e) {}
          got += t.w * Math.min(1, Math.max(0, part));
          if (!label) label = t.label + (t.note ? t.note() : "") + "...";
        }
      }
      var frac = total ? got / total : 1;
      if (frac > shownFrac) shownFrac = frac;
      var pct = Math.round(shownFrac * 100);
      fill.style.width = pct + "%";
      bar.setAttribute("aria-valuenow", String(pct));
      what.textContent = label || "Ready";
      return !label;
    }

    loadTimer = setInterval(function () {
      if (!loadEl) return;
      if (loadEl.parentNode !== root()) root().appendChild(loadEl);   // the page removed it
      var now = Date.now(), workDone = loadWork(now);
      var ready = workDone && now - began >= min && (shownAt === null || now - shownAt >= LOAD_READ_MS);
      if (!ready && now - began < LOAD_MAX_S * 1000) return;
      fill.style.width = "100%";
      // fade out, then remove
      clearInterval(loadTimer);
      var leaving = loadEl;
      leaving.style.opacity = "0";
      leaving.style.pointerEvents = "none";
      setTimeout(function () { if (loadEl === leaving) loadRemove(); }, 450);
    }, 100);
  }

  // ===========================================================================
  // SOUND (plays whatever the admin picks) + audio permission
  // ===========================================================================
  // A tiny silent sound, used to get the browser's permission to play audio (iPads/iPhones need it)
  function makeSilentWav() {
    var n = 80, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  }

  function unlock() {
    if (unlocked || unlocking || soundActive || document.hidden) return;
    unlocking = true;
    if (!silentUrl) silentUrl = makeSilentWav();
    audio.src = silentUrl;
    var p;
    try { p = audio.play(); } catch (e) {}
    Promise.resolve(p).then(function () { unlocked = true; unlocking = false; dbg("sound allowed by browser", "yes"); },
      function () { unlocking = false; dbg("sound allowed by browser", "not yet (needs a tap or click on the page)"); });
  }
  // Any click, tap or key press on the page lets sound play. These are registered first so they
  // still run while the page is locked.
  ["pointerdown", "click", "touchend", "keydown"].forEach(function (t) { window.addEventListener(t, unlock, true); });
  window.addEventListener("keydown", blockKey, true);
  window.addEventListener("keyup", blockKey, true);
  window.addEventListener("keypress", blockKey, true);
  // If the page is inside another frame, clicks on it never reach this page,
  // so keep quietly retrying; the browser says yes once the player has touched the page.
  window.addEventListener("blur", function () { setTimeout(unlock, 50); });
  setInterval(function () { if (!unlocked) unlock(); }, 2000);

  function soundUrl(file) {
    if (typeof file !== "string" || !file.replace(/\s/g, "")) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(file) || file.indexOf("//") === 0) return null;   // relative paths only
    try {
      var u = new URL(file.replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/"), base);
      return u.origin === baseOrigin ? u.href : null;
    } catch (e) { return null; }
  }
  function isScareFile(f) { return typeof f === "string" && f.replace(/^\s+|\s+$/g, "").toLowerCase() === JS_AUDIO; }

  // Opaque addresses let the panel target sessions without broadcasting login IDs.
  var fxAddress="", fxGuestName="", fxGuestId="", fxGuestRef=null, fxVersion=0;
  function hexId(bytes) {
    return Array.from(bytes,function(n){ return ("0"+n.toString(16)).slice(-2); }).join("");
  }
  function fxIncludes(list) {
    return !!fxAddress && typeof list==="string" && list.split(",").includes(fxAddress);
  }
  function fxEnabled(data,kind) {
    return !!data && (data[kind+"For"]!=null ? fxIncludes(data[kind+"For"]) : data[kind]===true);
  }
  function fxIdentity(u) {
    var version=++fxVersion;
    function ready(id) {
      if(version!==fxVersion)return;
      fxAddress=id;
      window.jxFxAddress=id;
      try {sessionStorage.setItem("jxFxCurrent",id);} catch(_){}
      if(msg)gotMessage(msg);
      fxReport();
      if(u && who.want)whoSend();
    }
    if(u) {
      ready("");
      crypto.subtle.digest("SHA-256",new TextEncoder().encode("jx-effects/"+u.uid)).then(function(hash){
        ready("u"+hexId(new Uint8Array(hash,0,16)));
      }).catch(function(){});
    } else {
      try {
        fxGuestName=sessionStorage.getItem("jxGuest");
        fxGuestId=sessionStorage.getItem("jxFxGuest");
      } catch(_){}
      if(!/^Guest_[0-9]{4}$/.test(fxGuestName))fxGuestName="Guest_"+(1000+Math.floor(Math.random()*9000));
      if(!/^g[a-f0-9]{32}$/.test(fxGuestId))fxGuestId="g"+hexId(crypto.getRandomValues(new Uint8Array(16)));
      try {sessionStorage.setItem("jxGuest",fxGuestName);sessionStorage.setItem("jxFxGuest",fxGuestId);} catch(_){}
      ready(fxGuestId);
    }
  }
  function fxReport() {
    if(!fxGuestRef || !live)return;
    var ref=fxGuestRef;
    if(!who.want || fxAddress[0]!=="g") {
      if(fxGuestListed)live.set(ref,null).catch(function(){});
      fxGuestListed=false;
      return;
    }
    fxGuestListed=true;
    live.onDisconnect(ref).remove().then(function(){
      if(!who.want || fxAddress[0]!=="g" || document.hidden)return;
      return live.set(ref,{fx:fxAddress,n:fxGuestName,p:pageName().slice(0,60),t:{".sv":"timestamp"}});
    }).catch(function(){});
  }
  var fxGuestListed=false;
  var soundBaseline = false, lastSoundId = null;

  // Admins use the existing audience-aware effect channel. Moderators have
  // a separate timestamp-only signal so they never need general sound access.
  var bangSeen=null, bangReady=false, bangOverlay=null;
  function gotBang(value) {
    if (!bangReady) { bangReady=true; bangSeen=value; return; }
    if (typeof value!=="number" || value<=bangSeen) return;
    bangSeen=value;
    if (Math.abs(Date.now()+serverOffset-value)<10000) showBang();
  }
  function hideBang() {
    var node=bangOverlay;
    bangOverlay=null;
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  function showBang() {
    if (isExempt() || locked || document.hidden || (jsBox && jsBox.style.display==="flex")) return;
    // One silent fade. Overlapping events never stack or restart it.
    if (bangOverlay) return;
    var node=bangOverlay=el("sn-flashbang","position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#fff;opacity:0;pointer-events:none;z-index:"+Z+";");
    node.setAttribute("aria-hidden","true");
    root().appendChild(node);
    try { node.setAttribute("popover","manual"); node.showPopover(); } catch(e) { node.removeAttribute("popover"); }
    function done(){ if (bangOverlay===node) hideBang(); }
    setTimeout(done,1700);
    if (!node.animate) { done();return; }
    var fade=node.animate([{opacity:.86},{opacity:0}],{duration:1350,easing:"linear"});
    fade.onfinish=done;fade.oncancel=done;
  }

  function gotSound(v) {
    var id = v && typeof v === "object" && typeof v.id === "number" ? v.id : null;
    dbg("sound", v ? JSON.stringify(v) : "(none)");
    // The first value we see is whatever was already there when the page opened: don't play it.
    if (!soundBaseline) { soundBaseline = true; lastSoundId = id; return; }
    if (id === null || id === lastSoundId) return;
    lastSoundId = id;
    if(v.audience!=null || v.selectedFile!=null){
      if(!fxIncludes(v.audience) || !v.selectedFile)return;
      v=Object.assign({},v,{file:v.selectedFile});
    }
    if (!v.file) { stopSound(); return; }                                   // "Stop sound" was pressed
    if (Date.now() - id > SOUND_MAX_AGE_MS) { dbg("last sound", "skipped (too old)"); return; }
    if (v.file === GLITCH_SIGNAL) { glitchStart(id); return; }              // silent: a sound that's playing carries on
    if (v.file === "__flashbang__.mp3") { showBang(); return; }
    if (v.file === BLINK_SIGNAL) { blinkStart(); return; }                  // silent too
    if (String(v.file).indexOf(FLASH_SIGNAL) === 0) { flashStart(String(v.file)); return; }   // silent too
    playSound(v.file);
  }

  function stopSound() {
    hideBang();
    jsStop();                                                               // also pauses the audio
    glitchStop();
    blinkStop();
    flashStop();
  }

  function playSound(file) {
    var scare = isScareFile(file);
    // An exempt page gets neither the jumpscare picture nor its sound. Other sounds still play there.
    if (scare && isExempt()) { dbg("last sound", "jumpscare skipped (this page is exempt)"); return; }
    if (!scare && !wants("sounds")) { jsStop(); dbg("last sound", "muted in Settings"); return; }
    var url = scare ? assetUrl(JS_AUDIO) : soundUrl(file);
    if (!url) { dbg("last sound", "skipped (bad file path)"); return; }
    var token = 0;
    if (scare) token = jsStart(); else jsStop();   // a different sound replaces the jumpscare, picture and all
    soundActive = true;
    audio.src = url;
    var p;
    try { p = audio.play(); } catch (e) { p = Promise.reject(e); }
    if (p && p.then) {
      p.then(function () {
        unlocked = true;
        dbg("last sound", "playing " + file);
      }, function (e) {
        var aborted = e && e.name === "AbortError";   // replaced by another sound: not a real failure
        if (!aborted) { soundActive = false; unlocked = false; }   // next tap on the page re-enables sound
        if (scare && !aborted) jsAudioFailed(token);  // blocked or missing: still show the picture
        dbg("last sound", aborted ? "replaced" : "blocked by the browser (" + ((e && e.name) || "error") + ")");
      });
    }
  }

  // ===========================================================================
  // JUMPSCARE: the picture jumps at the screen and flickers for as long as the audio lasts,
  // then fades away over the last JS_FADE_S seconds, revealing the page (or the lock screen).
  // ===========================================================================
  function jsBuild() {
    if (jsBox) return;
    jsStyle = el("style");
    jsStyle.textContent =
      "@keyframes snJsJump{0%{transform:scale(.15);opacity:0}60%{transform:scale(1.35);opacity:1}100%{transform:scale(1.12);opacity:1}}" +
      "@keyframes snJsShake{0%{transform:translate(0,0) rotate(0)}25%{transform:translate(-1.2%,.8%) rotate(-.8deg)}" +
      "50%{transform:translate(1%,-1%) rotate(.7deg)}75%{transform:translate(-.8%,-.6%) rotate(-.5deg)}100%{transform:translate(0,0) rotate(0)}}" +
      // 3 quick dips every 1.5 seconds = 2 flickers a second, under the "no more than 3 flashes
      // per second" guideline for people who are sensitive to flashing
      "@keyframes snJsFlicker{0%,10%,36%,46%,70%,79%,100%{opacity:1}5%{opacity:.2}41%{opacity:.3}74%{opacity:.15}}";
    (document.head || root()).appendChild(jsStyle);

    jsBox = el("div",
      "display:none;position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;z-index:" + Z + ";" +
      "background:#000;overflow:hidden;align-items:center;justify-content:center;" +
      "-webkit-user-select:none;user-select:none;touch-action:none;");
    jsBox.setAttribute("aria-hidden", "true");
    var shake = el("div", "width:100%;height:100%;animation:snJsShake .1s linear infinite,snJsFlicker 1.5s linear infinite;");
    var img = el("img", "display:block;width:100%;height:100%;object-fit:contain;animation:snJsJump .18s cubic-bezier(.2,1.6,.4,1) both;");
    img.alt = "";
    img.draggable = false;
    img.onerror = function () { img.style.visibility = "hidden"; };   // picture not found: black screen + sound
    img.onload = function () { img.style.visibility = ""; };
    img.src = assetUrl(JS_IMAGE);
    shake.appendChild(img);
    jsBox.appendChild(shake);
    // Stop taps from reaching the page underneath
    ["touchstart", "touchmove", "mousedown", "mouseup", "click", "contextmenu"].forEach(function (t) {
      jsBox.addEventListener(t, stopEvent, { passive: false });
    });

    // Download the sound ahead of time so the scare is instant later
    try { jsWarm = new Audio(); jsWarm.preload = "auto"; jsWarm.src = assetUrl(JS_AUDIO); } catch (e) {}
  }

  function jsStop() {
    jsRun++;
    clearTimeout(jsTimer);
    jsTimer = null;
    if (jsRaf) { cancelAnimationFrame(jsRaf); jsRaf = 0; }
    jsEndAt = null;
    if (jsDetach) { jsDetach(); jsDetach = null; }
    if (jsBox) { jsBox.style.opacity = ""; jsBox.style.display = "none"; }
    try { audio.pause(); } catch (e) {}
    soundActive = false;
  }

  function jsEnd(mine) { if (jsRun === mine) jsStop(); }

  // Runs every frame while a jumpscare is up. In the last JS_FADE_S seconds of the audio the whole
  // jumpscare (picture and black backdrop) fades away. It follows the audio's own clock, so it stays
  // in sync even if the sound started late. If the audio couldn't play, it follows the fallback timer.
  function jsFadeTick(mine) {
    if (jsRun !== mine || !jsBox) return;
    var left = null;
    if (jsEndAt !== null) {
      left = (jsEndAt - Date.now()) / 1000;
    } else if (!audio.paused && isFinite(audio.duration) && audio.duration > 0) {
      left = Math.min(audio.duration, JS_MAX_S) - audio.currentTime;
    }
    if (left !== null && left <= -0.5) { jsStop(); return; }          // safety net: it has faded out but never ended
    if (left !== null && left < JS_FADE_S) jsBox.style.opacity = String(Math.max(0, left / JS_FADE_S));
    jsRaf = requestAnimationFrame(function () { jsFadeTick(mine); });
  }

  // Shows the picture; it goes away when the audio ends. Returns a token for jsAudioFailed().
  function jsStart() {
    jsBuild();
    jsStop();
    glitchStop();
    blinkStop();
    flashStop();
    closeDialogs();
    leaveFullscreen();
    var mine = jsRun;
    function onEnded() { jsEnd(mine); }
    audio.addEventListener("ended", onEnded);
    jsDetach = function () { audio.removeEventListener("ended", onEnded); };
    jsTimer = setTimeout(function () { jsEnd(mine); }, JS_MAX_S * 1000);
    root().appendChild(jsBox);                              // last in the page = on top
    jsRaf = requestAnimationFrame(function () { jsFadeTick(mine); });
    jsBox.style.display = "flex";                           // showing it restarts the animations
    return mine;
  }

  // The browser wouldn't play the audio (it needs a tap first, or the file is missing).
  // Still show the picture (and fade it) for as long as the audio would have lasted.
  function jsAudioFailed(mine) {
    if (jsRun !== mine) return;
    var armed = false;
    function arm() {
      if (armed || jsRun !== mine) return;
      armed = true;
      var d = audio.duration;
      var sec = (isFinite(d) && d > 0) ? Math.min(d, JS_MAX_S) : JS_FALLBACK_S;
      clearTimeout(jsTimer);
      jsEndAt = Date.now() + sec * 1000;
      jsTimer = setTimeout(function () { jsEnd(mine); }, sec * 1000);
    }
    function onMeta() { audio.removeEventListener("loadedmetadata", onMeta); arm(); }
    if (audio.readyState >= 1) arm();
    else { audio.addEventListener("loadedmetadata", onMeta); setTimeout(arm, 1500); }
  }

  // ===========================================================================
  // GLITCH: a short, silent, purely visual hiccup that looks like the page itself stumbled.
  // Every glitch is put together at random: which effects, how many, their order, shapes, places,
  // strength and timing. The page keeps running underneath and taps / keys still reach it.
  //   - canvas pages: the damage is drawn on a temporary copy laid over the canvas (the page's
  //     own drawing is never touched)
  //   - everything else (page-built screens, content in a frame from another site): the page jolts or
  //     stretches, blurry unloaded-looking patches appear, parts drop out or slip out of place
  // ===========================================================================
  var glitchRun = 0;        // goes up when a glitch starts or stops, so late timers know they're out of date
  var glitchTimers = [];
  var glitchUndo = [];      // everything that has to be put back to normal
  var GLITCH_MARK = "data-sn-glitch";   // marks a canvas in use, so a second copy of this script leaves it alone
  var GLITCH_DONE = "data-sn-glitched"; // which glitch a canvas last showed, so that copy can't repeat it
  var COPY_STYLES = ["padding-top", "padding-right", "padding-bottom", "padding-left",
    "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-radius",
    "object-fit", "object-position", "image-rendering", "transform", "transform-origin", "translate", "rotate", "scale",
    "filter", "mix-blend-mode", "opacity", "z-index",
    "background-color", "background-image", "background-size", "background-position", "background-repeat"];

  function between(a, b) { return a + Math.random() * (b - a); }
  function either() { return Math.random() < 0.5 ? -1 : 1; }
  function whole(a, b) { return Math.floor(between(a, b + 1)); }       // a whole number from a to b
  function pick(list) { return list[whole(0, list.length - 1)]; }
  function someOf(list, n) {                                           // up to n different items
    var rest = list.slice(), out = [];
    while (rest.length && out.length < n) out.push(rest.splice(whole(0, rest.length - 1), 1)[0]);
    return out;
  }

  // Puts a new glitch together: 2 to 7 effects picked at random, each lasting a random while, with
  // random gaps (sometimes back to back, sometimes long enough for the page to look fine again).
  // kinds = [[effect, shortest ms, longest ms, only once?], ...]
  function randomPlan(kinds) {
    var pool = kinds.slice(), steps = [], at = 0, last = null;
    function notLast(k) { return k !== last; }
    for (var n = whole(2, 7); n > 0; n--) {
      var choices = pool.filter(notLast);
      if (!choices.length) break;
      last = pick(choices);
      if (last[3]) pool.splice(pool.indexOf(last), 1);
      if (steps.length) at += Math.random() < 0.35 ? whole(0, 40) : whole(70, 480);
      var hold = whole(last[1], last[2]);
      steps.push({ at: at, hold: hold, effect: last[0] });
      at += hold;
    }
    return { steps: steps, end: at + 150 };
  }

  function later(mine, ms, fn) {
    glitchTimers.push(setTimeout(function () { if (glitchRun === mine) fn(); }, ms));
  }

  // Changes one style for a moment. Returns a function that puts it back (safe to call twice).
  function swapStyle(e, name, value) {
    var old = e.style.getPropertyValue(name), pri = e.style.getPropertyPriority(name), done = false;
    e.style.setProperty(name, value, "important");
    return function () {
      if (done) return;
      done = true;
      if (old) e.style.setProperty(name, old, pri); else e.style.removeProperty(name);
    };
  }

  function glitchStop() {
    glitchRun++;
    glitchTimers.forEach(clearTimeout);
    glitchTimers = [];
    var undo = glitchUndo;
    glitchUndo = [];
    for (var i = undo.length - 1; i >= 0; i--) { try { undo[i](); } catch (e) {} }
  }

  // How much of an element is on screen, in square pixels (0 if it's hidden)
  function visibleArea(e) {
    try {
      var w = e.ownerDocument.defaultView, cs = w.getComputedStyle(e), r = e.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return 0;
      return Math.max(0, Math.min(r.right, w.innerWidth) - Math.max(r.left, 0)) *
             Math.max(0, Math.min(r.bottom, w.innerHeight) - Math.max(r.top, 0));
    } catch (e2) { return 0; }
  }

  // Every canvas on the page, including ones inside frames from this site and inside web
  // components (Flash players such as Ruffle draw inside one)
  function findCanvases(doc, out, depth) {
    var all = doc.querySelectorAll("*");
    for (var i = 0; i < all.length && i < 5000; i++) {
      var n = all[i];
      if (String(n.tagName).toLowerCase() === "canvas") out.push(n);
      if (depth >= 4) continue;
      if (n.shadowRoot) findCanvases(n.shadowRoot, out, depth + 1);
      if (n.tagName === "IFRAME") { try { if (n.contentDocument) findCanvases(n.contentDocument, out, depth + 1); } catch (e) {} }
    }
    return out;
  }

  // A copy of what the canvas is showing right now, or null if there's nothing to copy
  function grabFrame(src) {
    try {
      var c = el("canvas");
      c.width = src.width; c.height = src.height;
      c.getContext("2d").drawImage(src, 0, 0);
      var t = el("canvas");
      t.width = t.height = 32;
      var g = t.getContext("2d");
      g.drawImage(c, 0, 0, 32, 32);
      var p;
      try { p = g.getImageData(0, 0, 32, 32).data; }
      catch (e) { return c; }          // holds pictures from another site: can't be checked, but can still be shown
      for (var i = 4; i < p.length; i++) if (p[i] !== p[i % 4]) return c;
      return null;                     // one flat colour: usually a 3D canvas that couldn't be read
    } catch (e2) { return null; }
  }

  // ---- canvas damage. Each maker returns a freshly randomised drawing function:
  //      g draws on the copy, now = this frame, old = a stale frame ----
  function makeHang() { return function (g, now) { g.drawImage(now, 0, 0); }; }

  // jumps back to an earlier picture for a moment
  function makeRewind() { return function (g, now, old) { g.drawImage(old, 0, 0, now.width, now.height); }; }

  function makeTear() {
    var bands = [];
    for (var n = whole(1, 4); n > 0; n--) {
      bands.push({ y: between(0.02, 0.9), h: between(0.008, 0.18), dx: either() * between(0.008, 0.08) });
    }
    return function (g, now) {
      var W = now.width, H = now.height;
      g.drawImage(now, 0, 0);
      bands.forEach(function (b) {
        var y = Math.floor(b.y * H), h = Math.min(H - y, Math.max(2, Math.round(b.h * H)));
        var dx = Math.round(b.dx * W) || 1;
        g.clearRect(0, y, W, h);
        g.drawImage(now, 0, y, W, h, dx, y, W, h);
        g.drawImage(now, 0, y, W, h, dx > 0 ? dx - W : dx + W, y, W, h);   // wraps round to the other side
      });
    };
  }

  function makeBlocks() {
    var blocks = [], grid = whole(24, 70);
    for (var c = whole(1, 3); c > 0; c--) {
      var cx = between(0, 0.9), cy = between(0, 0.9), spread = between(0.04, 0.22), shape = whole(0, 2);
      for (var n = whole(2, 9); n > 0; n--) {
        blocks.push({
          x: cx + between(-spread, spread), y: cy + between(-spread, spread),
          w: shape === 1 ? between(0.1, 0.38) : between(0.025, 0.13),                               // 1 = long strips
          h: shape === 1 ? between(0.008, 0.03) : shape === 2 ? between(0.08, 0.2) : between(0.025, 0.09),  // 2 = tall
          ox: either() * between(0.02, 0.15), oy: either() * between(0.01, 0.1)
        });
      }
    }
    return function (g, now, old) {
      var W = now.width, H = now.height, tile = Math.max(6, Math.round(Math.max(W, H) / grid));
      function snap(v) { return Math.round(v / tile) * tile; }
      g.drawImage(now, 0, 0);
      blocks.forEach(function (b) {
        var w = Math.min(W, Math.max(tile, snap(b.w * W))), h = Math.min(H, Math.max(tile, snap(b.h * H)));
        var x = Math.max(0, Math.min(W - w, snap(b.x * W))), y = Math.max(0, Math.min(H - h, snap(b.y * H)));
        var sx = Math.max(0, Math.min(W - w, x + snap(b.ox * W))), sy = Math.max(0, Math.min(H - h, y + snap(b.oy * H)));
        g.clearRect(x, y, w, h);
        g.drawImage(old, sx * old.width / W, sy * old.height / H, w * old.width / W, h * old.height / H, x, y, w, h);
      });
    };
  }

  // drawn at the wrong size, like a page that miscalculated the screen
  function makeWrongSize() {
    var sx = 1 + either() * between(0.025, 0.08), sy = Math.random() < 0.6 ? sx : 1 + either() * between(0.02, 0.07);
    var ax = pick([0, 0.5, 1]), ay = pick([0, 0.5, 1]);     // the point that stays put
    return function (g, now) {
      g.drawImage(now, now.width * ax * (1 - sx), now.height * ay * (1 - sy), now.width * sx, now.height * sy);
    };
  }

  // earlier pictures left behind, like a page that forgot to clear the screen
  function makeSmear() {
    var angle = between(0, Math.PI * 2), gap = between(0.006, 0.022), copies = whole(3, 6);
    return function (g, now) {
      for (var i = 0; i < copies; i++) {
        g.drawImage(now, Math.round(Math.cos(angle) * gap * i * now.width), Math.round(Math.sin(angle) * gap * i * now.height));
      }
    };
  }

  // one line of pixels stretched across a patch, like a broken texture
  function makeStreak() {
    var flat = Math.random() < 0.65, at = between(0.05, 0.75), len = between(0.04, 0.22);
    var from = between(0, 0.5), span = between(0.25, 0.5);
    return function (g, now) {
      var W = now.width, H = now.height;
      var x = Math.floor((flat ? from : at) * W), y = Math.floor((flat ? at : from) * H);
      var w = Math.max(1, Math.floor((flat ? span : len) * W)), h = Math.max(1, Math.floor((flat ? len : span) * H));
      g.drawImage(now, 0, 0);
      g.clearRect(x, y, w, h);
      g.drawImage(now, x, y, flat ? w : 1, flat ? 1 : h, x, y, w, h);
    };
  }

  // the whole picture slips sideways or up / down and wraps round
  function makeRoll() {
    var upDown = Math.random() < 0.5, part = either() * between(0.015, 0.09);
    return function (g, now) {
      var dx = upDown ? 0 : Math.round(part * now.width), dy = upDown ? Math.round(part * now.height) : 0;
      var back = part > 0 ? 1 : -1;
      g.drawImage(now, dx, dy);
      g.drawImage(now, dx - (upDown ? 0 : back * now.width), dy - (upDown ? back * now.height : 0));
    };
  }

  // Lays the damaged copy exactly over the canvas for "hold" milliseconds. It goes right after the
  // canvas in the page, so score counters and buttons drawn above the page stay above it.
  function showCopy(mine, layer, hold, draw) {
    var src = layer.src;
    if (layer.clear) layer.clear();      // the previous effect, if it's still up
    if (!src.parentNode) return;
    var frame = grabFrame(src);
    if (frame) layer.last = frame;
    var cs = src.ownerDocument.defaultView.getComputedStyle(src);
    var copy = src.ownerDocument.createElement("canvas");
    copy.width = layer.last.width;
    copy.height = layer.last.height;
    function set(n, v) { copy.style.setProperty(n, v, "important"); }
    COPY_STYLES.forEach(function (n) { set(n, cs.getPropertyValue(n)); });
    set("position", cs.position === "fixed" ? "fixed" : "absolute");
    set("left", src.offsetLeft + "px"); set("top", src.offsetTop + "px"); set("right", "auto"); set("bottom", "auto");
    set("width", src.offsetWidth + "px"); set("height", src.offsetHeight + "px");
    set("min-width", "0"); set("min-height", "0"); set("max-width", "none"); set("max-height", "none");
    set("box-sizing", "border-box"); set("border-style", "solid"); set("border-color", "transparent");
    set("margin", "0"); set("display", "block"); set("visibility", "visible");
    set("transition", "none"); set("animation", "none"); set("pointer-events", "none");
    draw(copy.getContext("2d"), layer.last, layer.first);
    src.parentNode.insertBefore(copy, src.nextSibling);
    // nudge it into place if the page's layout put it somewhere slightly different
    var a = src.getBoundingClientRect(), b = copy.getBoundingClientRect();
    if (Math.abs(a.left - b.left) > 0.5) set("left", (src.offsetLeft + a.left - b.left) + "px");
    if (Math.abs(a.top - b.top) > 0.5) set("top", (src.offsetTop + a.top - b.top) + "px");
    // Hide the real canvas meanwhile (see-through pages would otherwise show double). It still gets taps.
    var noFade = swapStyle(src, "transition-property", "none");
    var unhide = swapStyle(src, "opacity", "0");
    function remove() {
      if (copy.parentNode) copy.parentNode.removeChild(copy);
      unhide();
      void src.offsetWidth;      // apply that before the page's own fade settings come back
      noFade();
    }
    layer.clear = remove;
    glitchUndo.push(remove);
    later(mine, hold, remove);
  }

  function playCanvasGlitch(mine, layers) {
    var plan = randomPlan([
      [makeHang, 90, 550], [makeRewind, 40, 170], [makeTear, 40, 200], [makeBlocks, 60, 300],
      [makeWrongSize, 35, 120], [makeSmear, 40, 160], [makeStreak, 50, 220], [makeRoll, 30, 100]
    ]);
    plan.steps.forEach(function (s) {
      var draw = s.effect();
      later(mine, s.at, function () {
        layers.forEach(function (layer) {
          // drawn inside the canvas's own animation frame, which is when 3D pages can be copied
          layer.src.ownerDocument.defaultView.requestAnimationFrame(function () {
            if (glitchRun !== mine) return;
            try { showCopy(mine, layer, s.hold, draw); } catch (e) { dbg("last glitch", "error: " + ((e && e.message) || e)); }
          });
        });
      });
    });
    later(mine, plan.end, finishGlitch);
    dbg("last glitch", "canvas (" + layers.length + "), " + plan.steps.length + " effects");
  }

  // Take a first copy of each canvas. If none can be copied, use the page version instead.
  function probeCanvases(mine, layers, tries) {
    var waiting = layers.length;
    layers.forEach(function (layer) {
      layer.src.ownerDocument.defaultView.requestAnimationFrame(function () {
        if (glitchRun !== mine) return;
        if (!layer.first) layer.first = layer.last = grabFrame(layer.src);
        if (--waiting) return;
        var ready = layers.filter(function (x) { return x.first; });
        if (ready.length) playCanvasGlitch(mine, ready);
        else if (tries > 1) probeCanvases(mine, layers, tries - 1);
        else playPageGlitch(mine);
      });
    });
  }

  // The big things on the page, or failing that, everything on it
  function pageTargets() {
    var min = window.innerWidth * window.innerHeight * 0.15;
    var found = Array.prototype.filter.call(document.querySelectorAll("iframe,canvas,video,embed,object,ruffle-player"),
      function (e) { return !ours(e) && e.id !== "jx-snow" && visibleArea(e) >= min; });
    if (!found.length && document.body) {
      found = Array.prototype.filter.call(document.body.children,
        function (e) { return !ours(e) && !/^(SCRIPT|STYLE|LINK|TEMPLATE|NOSCRIPT)$/.test(e.tagName) && visibleArea(e) > 0; });
    }
    return found.slice(0, 40);
  }

  // Smaller things inside the page (buttons, pieces, labels) that can go missing or slip out of place
  function pagePieces() {
    if (!document.body) return [];
    var max = window.innerWidth * window.innerHeight * 0.2, all = document.body.querySelectorAll("*"), found = [];
    for (var i = 0; i < all.length && i < 1500; i++) {
      var a = visibleArea(all[i]);
      if (a > 150 && a < max) found.push(all[i]);
    }
    return found;
  }

  // Changes one style on one element for a moment, snapping there and back rather than fading
  function touch(mine, t, hold, name, value) {
    // leave alone anything that's mid-change or already uses this style itself
    if (t.__snBusy) return;
    var cur = t.ownerDocument.defaultView.getComputedStyle(t).getPropertyValue(name);
    if (cur && cur !== "none") return;
    t.__snBusy = true;
    var noFade = swapStyle(t, "transition-property", "none"), change = swapStyle(t, name, value), done = false;
    function undo() {
      if (done) return;
      done = true;
      change();
      void t.offsetWidth;
      noFade();
      t.__snBusy = false;
    }
    glitchUndo.push(undo);
    later(mine, hold, undo);
  }

  // Where the blurry patches go: 1 to 3 groups, each a jagged clump, thin strips or loose boxes
  function randomPatches(W, H) {
    var out = [];
    for (var group = whole(1, 3); group > 0; group--) {
      var shape = whole(0, 2), x = between(0, 0.85) * W, y = between(0, 0.85) * H, size = whole(32, 130), n;
      if (shape === 0) {
        for (n = whole(2, 7); n > 0; n--) {
          out.push([x, y, size, size]);
          if (Math.random() < 0.5) x += either() * size; else y += either() * size;
        }
      } else if (shape === 1) {
        for (n = whole(1, 4); n > 0; n--) out.push([x + between(-90, 90), y + between(-80, 80), between(0.15, 0.6) * W, between(6, 34)]);
      } else {
        for (n = whole(1, 4); n > 0; n--) out.push([x + between(-140, 140), y + between(-110, 110), between(30, 220), between(24, 160)]);
      }
    }
    return out;
  }

  // blurry patches, like parts of the screen that haven't loaded in
  function showPatches(mine, shapes, hold) {
    var full = document.fullscreenElement || document.webkitFullscreenElement;
    var host = full && !/^(CANVAS|IFRAME|VIDEO)$/.test(full.tagName) ? full : root();
    var blur = "blur(" + whole(2, 9) + "px)", shade = between(0.08, 0.28).toFixed(2);
    shapes.forEach(function (p) {
      var d = el("div", "position:fixed;pointer-events:none;z-index:" + (Z - 2) + ";left:" + Math.round(p[0]) + "px;top:" +
        Math.round(p[1]) + "px;width:" + Math.round(p[2]) + "px;height:" + Math.round(p[3]) + "px;background:rgba(0,0,0," +
        shade + ");-webkit-backdrop-filter:" + blur + ";backdrop-filter:" + blur + ";");
      d.setAttribute(GLITCH_MARK, "tile");
      host.appendChild(d);
      function remove() { if (d.parentNode) d.parentNode.removeChild(d); }
      glitchUndo.push(remove);
      later(mine, hold, remove);
    });
  }

  function playPageGlitch(mine) {
    var targets = pageTargets(), pieces = pagePieces();
    // Each effect picks its random details, then returns what to do for "hold" milliseconds
    function change(list, name, value) {
      return function (hold) {
        list.forEach(function (t) { touch(mine, t, hold, name, typeof value === "function" ? value() : value); });
      };
    }
    function jolt() {
      var x = Math.random() < 0.75 ? either() * whole(3, 22) : 0;
      var y = !x || Math.random() < 0.35 ? either() * whole(3, 16) : 0;
      return change(targets, "translate", x + "px " + y + "px");
    }
    function stretch() {
      var x = 1 + either() * between(0.012, 0.05), y = Math.random() < 0.5 ? x : 1 + either() * between(0.006, 0.03);
      return change(targets, "scale", x.toFixed(3) + " " + y.toFixed(3));
    }
    function dropOut() {       // one side, or a band across the middle, isn't drawn
      var a = whole(15, 55), b = a + whole(8, 30);
      return change(targets, "clip-path", pick([
        "inset(" + a + "% 0 0 0)", "inset(0 0 " + a + "% 0)", "inset(0 " + a + "% 0 0)", "inset(0 0 0 " + a + "%)",
        "polygon(0 0,100% 0,100% " + a + "%,0 " + a + "%,0 " + b + "%,100% " + b + "%,100% 100%,0 100%)"
      ]));
    }
    function patches() {
      var shapes = randomPatches(window.innerWidth, window.innerHeight);
      return function (hold) { showPatches(mine, shapes, hold); };
    }
    function missing() { return change(someOf(pieces, whole(1, 8)), "filter", "opacity(0)"); }
    function slipped() {
      return change(someOf(pieces, whole(2, 10)), "translate",
        function () { return either() * whole(4, 28) + "px " + either() * whole(0, 14) + "px"; });
    }

    var kinds = [[jolt, 30, 140], [stretch, 40, 150], [dropOut, 40, 160, true], [patches, 90, 600]];
    if (pieces.length >= 4) kinds.push([missing, 70, 400], [slipped, 60, 320]);
    var plan = randomPlan(kinds);
    plan.steps.forEach(function (s) {
      var run = s.effect();
      later(mine, s.at, function () { run(s.hold); });
    });
    later(mine, plan.end, finishGlitch);
    dbg("last glitch", "page (" + targets.length + "), " + plan.steps.length + " effects");
  }

  var glitchInterval = null, loopRun = null, resumeGlitch = null;
  function finishGlitch() {
    glitchStop();
    if (resumeGlitch) resumeGlitch();
  }
  function setGlitchLoop(on) {
    if (!on) {
      resumeGlitch = null;
      clearInterval(glitchInterval);
      glitchInterval = null;
      if (loopRun === glitchRun) glitchStop();
      loopRun = null;
      return;
    }
    if (glitchInterval !== null || isExempt()) return;
    function repeat() {
      if (document.hidden || locked || !wants("motion") ||
          (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
      // Leave one-shot glitches and any other in-progress effect alone.
      if (glitchTimers.length || glitchUndo.length) return;
      var before = glitchRun;
      glitchStart("loop-" + Date.now());
      if (glitchRun !== before) loopRun = glitchRun;
    }
    resumeGlitch = repeat;
    // Normal cycles restart on completion. Recover after hidden tabs or interrupted effects.
    glitchInterval = setInterval(repeat, 1000);
    repeat();
  }

  function glitchStart(id) {
    // not on exempt pages, the lock screen, a jumpscare or a hidden tab
    if (isExempt() || locked || document.hidden || (jsBox && jsBox.style.display === "flex")) {
      dbg("last glitch", "skipped");
      return;
    }
    glitchStop();
    var mine = glitchRun, min = window.innerWidth * window.innerHeight * 0.15, big = [], taken = false;
    try {
      findCanvases(document, [], 0).forEach(function (c) {
        if (!c.width || !c.height || visibleArea(c) < min) return;
        // a canvas that is itself full screen can't have a copy laid over it
        if (c.ownerDocument.fullscreenElement === c || c.ownerDocument.webkitFullscreenElement === c) return;
        if (c.id === "jx-snow") return;      // the menu's snow is decoration: glitch the page itself
        if (c.hasAttribute(GLITCH_MARK) || c.getAttribute(GLITCH_DONE) === String(id)) { taken = true; return; }
        big.push(c);
      });
    } catch (e) {}
    if (!big.length) { if (!taken) playPageGlitch(mine); return; }
    big = big.slice(-4);       // pages drawn in layers: the top few
    big.forEach(function (c) {
      c.setAttribute(GLITCH_MARK, "1");
      c.setAttribute(GLITCH_DONE, String(id));
      glitchUndo.push(function () { c.removeAttribute(GLITCH_MARK); });
    });
    probeCanvases(mine, big.map(function (c) { return { src: c, first: null, last: null }; }), 4);
  }

  // ===========================================================================
  // BLINK: the screen shuts like an eye and opens again. Soft darkness with a rounded edge comes
  // in from the top and the bottom, meets in the middle, then draws back out. It's silent, and
  // the page keeps running underneath: taps / keys still reach it.
  // ===========================================================================
  var BLINK_CLOSE_MS = 600;   // closing
  var BLINK_SHUT_MS = 150;    // fully dark
  var BLINK_OPEN_MS = 700;    // opening again
  var BLINK_WIDE = 200;       // height of the "eye" when open (% of the screen): the dark is out of sight
  var blinkEl = null, blinkRaf = 0, blinkTimer = null;

  function blinkStop() {
    if (!blinkEl) return;
    cancelAnimationFrame(blinkRaf);
    clearTimeout(blinkTimer);
    if (blinkEl.parentNode) blinkEl.parentNode.removeChild(blinkEl);
    blinkEl = null;
  }

  // shut goes from 0 (wide open) to 1 (closed)
  function blinkDraw(shut) {
    var tall = Math.max(0.1, BLINK_WIDE * Math.pow(1 - shut, 1.5));
    var dark = Math.max(0, (shut - 0.75) / 0.25);     // the last thin gap fades to solid black
    blinkEl.style.opacity = Math.min(1, shut * 4).toFixed(3);   // so it fades in and out softly at the ends
    blinkEl.style.backgroundImage =
      "linear-gradient(rgba(0,0,0," + dark.toFixed(3) + "),rgba(0,0,0," + dark.toFixed(3) + "))," +
      "radial-gradient(ellipse 75% " + tall.toFixed(2) + "% at 50% 50%,rgba(0,0,0,0) 56%," +
      "rgba(0,0,0,.45) 72%,rgba(0,0,0,.85) 86%,#000 100%)";
  }

  function blinkStart() {
    // not on exempt pages, the lock screen, a jumpscare or a hidden tab
    if (isExempt() || locked || document.hidden || (jsBox && jsBox.style.display === "flex")) {
      dbg("last blink", "skipped");
      return;
    }
    if (blinkEl) return;       // already blinking: let it finish
    var shutAt = BLINK_CLOSE_MS, openAt = shutAt + BLINK_SHUT_MS, end = openAt + BLINK_OPEN_MS, began = null;
    function smooth(t) { return t * t * (3 - 2 * t); }
    function frame(now) {
      if (!blinkEl) return;
      if (began === null) began = now;
      var t = Math.max(0, now - began);
      if (t >= end) { blinkStop(); return; }
      blinkDraw(t < shutAt ? smooth(t / shutAt) : t < openAt ? 1 : 1 - smooth((t - openAt) / BLINK_OPEN_MS));
      blinkRaf = requestAnimationFrame(frame);
    }
    blinkEl = el("sn-blink", "position:fixed;top:0;left:0;right:0;bottom:0;display:block;width:100%;height:100%;" +
      "max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background-color:transparent;" +
      "pointer-events:none;z-index:" + Z + ";");
    blinkEl.setAttribute("aria-hidden", "true");
    blinkDraw(0);
    root().appendChild(blinkEl);
    // the browser's top layer, so it also covers anything that is full screen
    try { blinkEl.setAttribute("popover", "manual"); blinkEl.showPopover(); } catch (e) { blinkEl.removeAttribute("popover"); }
    blinkRaf = requestAnimationFrame(frame);
    blinkTimer = setTimeout(blinkStop, end + 1000);   // safety net so it can never stay dark
    dbg("last blink", "shown");
  }

  // ===========================================================================
  // DISCO: a toggle from the admin panel (message/public "disco": true). While it's on, every page strobes:
  // the whole screen jumps from colour to colour with a hard flash each time, and coloured spotlight beams
  // turn around the middle. It's one see-through layer, so the page underneath is never touched: taps and
  // keys still reach it. The lock screen, jumpscare, loading screen and notifications are drawn above it.
  // The strobe is kept at DISCO_HZ flashes a second, under the usual limit of 3 a second for people who are
  // sensitive to flashing, and it's skipped for visitors who switched Animations off in Settings.
  // ===========================================================================
  var DISCO_HZ = 2.5;         // flashes (and colour jumps) per second
  var DISCO_FADE_MS = 400;    // fading in and out when it's switched on or off
  var discoEl = null, discoOn = false, discoTimer = null, discoStyle = null;

  function discoRemove() {
    clearTimeout(discoTimer);
    discoTimer = null;
    if (discoEl && discoEl.parentNode) discoEl.parentNode.removeChild(discoEl);
    discoEl = null;
    if (discoStyle && discoStyle.parentNode) discoStyle.parentNode.removeChild(discoStyle);
    discoStyle = null;
  }

  function discoSet(on) {
    on = !!on && !isExempt() && wants("motion");
    dbg("disco", on ? "ON" : (isExempt() ? "off (this page is exempt)" : (!wants("motion") ? "off (Animations are off in Settings)" : "off")));
    if (on === discoOn) {
      // already as wanted: just make sure the page hasn't removed the layer
      if (on && discoEl && discoEl.parentNode !== root()) root().appendChild(discoEl);
      return;
    }
    discoOn = on;
    clearTimeout(discoTimer);
    discoTimer = null;
    if (on) {
      if (!discoEl) {
        var beat = Math.round(1000 / DISCO_HZ), steps = 5;     // 5 colour jumps of 72 degrees = once round the wheel
        discoStyle = el("style");
        discoStyle.textContent =
          "@keyframes snDiscoHue{to{filter:hue-rotate(360deg)}}" +
          "@keyframes snDiscoSpin{to{transform:rotate(360deg)}}" +
          // bright for the first third of every beat, then dim: one flash per beat
          "@keyframes snDiscoStrobe{0%,34%{opacity:1}35%,100%{opacity:.12}}";
        (document.head || root()).appendChild(discoStyle);
        var fill = "position:absolute;left:0;top:0;width:100%;height:100%;";
        discoEl = el("sn-disco", "position:fixed;top:0;left:0;right:0;bottom:0;display:block;width:100%;height:100%;" +
          "max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:transparent;" +
          "pointer-events:none;z-index:" + (Z - 1) + ";opacity:0;transition:opacity " + DISCO_FADE_MS + "ms ease;");
        discoEl.setAttribute("aria-hidden", "true");
        // everything that strobes lives in one wrapper: it flashes every beat and jumps to the next colour
        var flash = el("div", fill + "background:rgba(255,0,140,.34);" +
          "animation:snDiscoStrobe " + beat + "ms linear infinite," +
          "snDiscoHue " + (beat * steps) + "ms steps(" + steps + ",end) infinite;");
        var pools = el("div", fill +
          "background:radial-gradient(circle at 18% 22%,rgba(255,45,149,.6),transparent 48%)," +
          "radial-gradient(circle at 84% 18%,rgba(0,229,255,.55),transparent 46%)," +
          "radial-gradient(circle at 78% 86%,rgba(255,230,0,.5),transparent 50%)," +
          "radial-gradient(circle at 14% 84%,rgba(124,77,255,.58),transparent 48%);");
        // spotlight beams turning around the middle (bigger than the screen, so the corners are covered while it turns)
        var beams = el("div", "position:absolute;left:-50%;top:-50%;width:200%;height:200%;" +
          "background:repeating-conic-gradient(from 0deg at 50% 50%," +
          "rgba(255,45,149,.4) 0deg,rgba(255,45,149,0) 9deg,rgba(0,229,255,0) 30deg," +
          "rgba(0,229,255,.36) 39deg,rgba(0,229,255,0) 48deg,rgba(255,230,0,0) 60deg);" +
          "animation:snDiscoSpin 9s linear infinite;");
        flash.appendChild(pools);
        flash.appendChild(beams);
        discoEl.appendChild(flash);
        root().appendChild(discoEl);
        void discoEl.offsetWidth;     // let the browser see it clear first, so the fade-in runs
      }
      discoEl.style.opacity = "1";
    } else if (discoEl) {
      discoEl.style.opacity = "0";
      discoTimer = setTimeout(discoRemove, DISCO_FADE_MS + 150);
    }
  }

  // ===========================================================================
  // BLUR: a toggle from the admin panel (message/public "blur": true). The whole screen fades to blurry
  // over 1 second and stays that way, on every page, until the admin turns it off and it fades back out
  // over 1 second. It's one see-through layer with a backdrop blur, so the page underneath is never
  // touched: taps and keys still reach it. The lock screen, jumpscare, loading screen and notifications
  // are drawn above it, so they stay sharp.
  // ===========================================================================
  var BLUR_FADE_MS = 1000;    // fading in, and fading back out
  var BLUR_PX = 14;           // how blurry the screen gets
  var blurEl = null, blurOn = false, blurTimer = null;

  function blurPaint(px) {
    if (!blurEl) return;
    blurEl.style.setProperty("-webkit-backdrop-filter", "blur(" + px + "px)");   // Safari (iPads and iPhones)
    blurEl.style.setProperty("backdrop-filter", "blur(" + px + "px)");
  }

  function blurRemove() {
    clearTimeout(blurTimer);
    blurTimer = null;
    if (blurEl && blurEl.parentNode) blurEl.parentNode.removeChild(blurEl);
    blurEl = null;
  }

  function blurSet(on) {
    on = !!on && !isExempt();
    dbg("blur", on ? "ON" : (isExempt() ? "off (this page is exempt)" : "off"));
    if (on === blurOn) {
      // already as wanted: just make sure the page hasn't removed the layer
      if (on && blurEl && blurEl.parentNode !== root()) root().appendChild(blurEl);
      return;
    }
    blurOn = on;
    clearTimeout(blurTimer);
    blurTimer = null;
    if (on) {
      if (!blurEl) {
        blurEl = el("sn-blur", "position:fixed;top:0;left:0;right:0;bottom:0;display:block;width:100%;height:100%;" +
          "max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:transparent;" +
          "pointer-events:none;z-index:" + (Z - 1) + ";" +
          "transition:backdrop-filter " + BLUR_FADE_MS + "ms ease,-webkit-backdrop-filter " + BLUR_FADE_MS + "ms ease;");
        blurEl.setAttribute("aria-hidden", "true");
        blurPaint(0);
        root().appendChild(blurEl);
        void blurEl.offsetWidth;      // let the browser see it unblurred first, so the fade-in runs
      }
      blurPaint(BLUR_PX);
    } else if (blurEl) {
      blurPaint(0);
      blurTimer = setTimeout(blurRemove, BLUR_FADE_MS + 150);
    }
  }

  // ===========================================================================
  // IMAGE FLASH: keep the picture visible until the admin releases it.
  // Silent, and taps / keys still reach the page underneath.
  // ===========================================================================
  var FLASH_POP_MS = 120;     // popping up
  var FLASH_FADE_MS = 750;    // fading away
  var FLASH_GAP_MS = 350;     // a new flash can't replace one sooner than this (under 3 flashes a second)
  var FLASH_LATE_MS = 10000;  // a picture that took longer than this to download is skipped
  var FLASH_EXPIRE_MS = 6000; // the panel renews every 2s while pressed
  var flashEl = null, flashTimer = 0, flashRun = 0, flashShownAt = 0;
  var flashToken = null, flashExpiry = 0, recentFlashes = [];

  function flashRenew() {
    clearTimeout(flashExpiry);
    flashExpiry = setTimeout(flashFade, FLASH_EXPIRE_MS);
  }

  function flashFade() {
    clearTimeout(flashExpiry);
    clearTimeout(flashTimer);
    flashToken = null;
    flashRun++; // a late download must not appear after release
    if (!flashEl) return;
    try {
      flashEl.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(1.04)" }],
        { duration: FLASH_FADE_MS, easing: "ease-in", fill: "forwards" });
    } catch (e) {
      flashEl.style.transition = "opacity " + FLASH_FADE_MS + "ms ease-in";
      flashEl.style.opacity = "0";
    }
    flashTimer = setTimeout(flashRemove, FLASH_FADE_MS);
  }

  function flashStop() {
    clearTimeout(flashExpiry);
    flashToken = null;
    flashRun++;                 // also cancels a picture that is still downloading
    flashRemove();
  }

  // takes the picture off the screen
  function flashRemove() {
    clearTimeout(flashTimer);
    if (flashEl && flashEl.parentNode) flashEl.parentNode.removeChild(flashEl);
    flashEl = null;
  }

  // not on exempt pages, the lock screen, a jumpscare or a hidden tab
  function flashBlocked() {
    return isExempt() || locked || document.hidden || !!(jsBox && jsBox.style.display === "flex");
  }

  function flashStart(signal) {
    var name = signal.slice(FLASH_SIGNAL.length).replace(/\.mp3$/, "");
    var control = /^(hold|keep|end)\.([a-f0-9]{16})(?:\.(.+))?$/.exec(name);
    var token = control && control[2];
    if (control) {
      // Firebase and the live relay can deliver duplicate or out-of-order signals.
      // Never replay a completed hold or let an old release hide a new picture.
      if (control[1] === "keep") {
        if (flashToken === token) flashRenew();
        return;
      }
      if (control[1] === "end" && flashToken === token) flashFade();
      if (recentFlashes.indexOf(token) !== -1) return;
      recentFlashes.push(token);
      if (recentFlashes.length > 128) recentFlashes.shift();
      if (control[1] !== "hold") return;
      name = control[3] || "";
    }
    // only a picture that sits directly in the flashes folder
    if (!FLASH_TYPES.test(name) || /[\/\\]/.test(name) || flashBlocked()) { dbg("last flash", "skipped"); return; }
    flashStop();
    flashToken = token;
    if (token) flashRenew();
    var mine = flashRun, asked = Date.now();
    var img = el("img", "display:block;width:100%;height:100%;max-width:none;max-height:none;min-width:0;min-height:0;" +
      "margin:0;padding:0;border:0;border-radius:0;background:transparent;object-fit:contain;");
    img.alt = "";
    img.draggable = false;
    img.onerror = function () { dbg("last flash", "picture not found: " + name); };
    function show() {
      if (mine !== flashRun) return;
      if (flashBlocked() || Date.now() - asked > FLASH_LATE_MS) { dbg("last flash", "skipped"); return; }
      flashShow(img);
    }
    function afterGap(fn) {
      if (mine !== flashRun) return;
      var wait = FLASH_GAP_MS - (Date.now() - flashShownAt);
      if (wait > 0) flashTimer = setTimeout(fn, wait);
      else fn();
    }
    img.onload = function () { afterGap(show); };
    var url = assetUrl("../flashes/" + encodeURIComponent(name));
    if (!/\.gif$/i.test(name)) { img.src = url; return; }

    // Reuse cached bytes, but give each press its own animation timeline.
    // A thumbnail or a previous flash may still be playing the same GIF.
    function freshUrl() {
      if (mine === flashRun) img.src = url + "?flash=" + (token || asked);
    }
    fetch(url).then(function (response) {
      if (!response.ok) throw Error("GIF unavailable");
      return response.blob();
    }).then(function (blob) {
      afterGap(function () {
        if (mine !== flashRun || flashBlocked()) return;
        if (!URL.createObjectURL) { freshUrl(); return; }
        var src = URL.createObjectURL(blob);
        var loaded = img.onload, failed = img.onerror;
        img.onload = function () { URL.revokeObjectURL(src); loaded(); };
        img.onerror = function () {
          URL.revokeObjectURL(src);
          img.onload = loaded;
          img.onerror = failed;
          freshUrl();
        };
        img.src = src;
      });
    }).catch(freshUrl);
  }

  function flashShow(img) {
    flashRemove();
    flashEl = el("sn-flash", "position:fixed;top:0;left:0;right:0;bottom:0;display:block;width:100%;height:100%;" +
      "max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:transparent;" +
      "pointer-events:none;z-index:" + Z + ";");
    flashEl.setAttribute("aria-hidden", "true");
    flashEl.appendChild(img);
    root().appendChild(flashEl);
    // the browser's top layer, so it also covers anything that is full screen
    try { flashEl.setAttribute("popover", "manual"); flashEl.showPopover(); } catch (e) { flashEl.removeAttribute("popover"); }
    try {
      img.animate([{ transform: "scale(.8)" }, { transform: "scale(1)" }],
        { duration: FLASH_POP_MS, easing: "ease-out" });
    } catch (e) {}
    flashShownAt = Date.now();
    // Older panels still send a single picture without a hold token.
    if (!flashToken) flashTimer = setTimeout(flashFade, FLASH_POP_MS);
    dbg("last flash", "shown");
  }

  // ===========================================================================
  // NOTIFICATION BAR + POLL CARD
  // ===========================================================================
  var noteBar, noteText, noteClose, pollCard, pollQ, pollTime, pollX, pollOpts, pollMsg, pollFill;
  var resultsCard, resultsQ, resultsX, resultsList, resultsMsg, resultsFill;   // the results card that pops up when a poll ends
  var dismissedMsgId = null;
  var RESULTS_MS = 20000;     // how long the results stay up after the poll ends (the X closes them sooner)
  var COUNT_TRIES = 4, COUNT_GAP = 2000;   // the votes are read a few times, so ones still arriving as the poll ended are counted
  var OPT_STYLE = "flex:1 1 auto;min-height:44px;padding:8px 14px;margin:0 8px 8px 0;border:1px solid #444;border-radius:999px;" +
    "color:#f1f1f1;font-size:16px;font-weight:600;overflow-wrap:anywhere;cursor:pointer;font-family:" + FONT + ";";
  var builtFor = null, pollDismissed = null, myChoice = null, voteState = "";
  var memVoter = null, memChoice = null, memDismissed = null;
  var resultsDismissed = null, memResultsDismissed = null, resultsBuiltFor = null, resultsRows = [], resultsMine = null;
  var countsFor = null, counts = null, countsTries = 0, countsNext = 0, countsBusy = false, countsFailed = false;

  // Every notification the player has closed is remembered (the last 30), so a closed one never
  // comes back: not after a reload, not after a poll takes its place and ends.
  var memDismissedList = [], memPollDismissed = null;
  function readDismissedList() {
    var list = memDismissedList.slice();
    try {
      var raw = localStorage.getItem("siteNoticeDismissedList");
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) list = list.concat(arr.map(String));
      var old = localStorage.getItem("siteNoticeDismissed");   // value saved by older versions
      if (old) list.push(String(old));
    } catch (e) {}
    return list;
  }
  function isDismissed(id) { return readDismissedList().indexOf(String(id)) !== -1; }
  function addDismissed(id) {
    id = String(id);
    if (memDismissedList.indexOf(id) === -1) memDismissedList.push(id);
    try {
      var raw = localStorage.getItem("siteNoticeDismissedList"), arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) arr = [];
      if (arr.indexOf(id) === -1) arr.push(id);
      localStorage.setItem("siteNoticeDismissedList", JSON.stringify(arr.slice(-30)));
    } catch (e) {}
  }
  // A poll the player closed stays closed after a reload too
  function getPollDismissed() { try { return Number(localStorage.getItem("sitePollDismissed")) || memPollDismissed; } catch (e) { return memPollDismissed; } }
  function setPollDismissed(id) { memPollDismissed = id; try { localStorage.setItem("sitePollDismissed", String(id)); } catch (e) {} }
  // Same for the results card. Closing the poll doesn't close its results: they pop up when it ends.
  function getResultsDismissed() { try { return Number(localStorage.getItem("sitePollResultsDismissed")) || memResultsDismissed; } catch (e) { return memResultsDismissed; } }
  function setResultsDismissed(id) { memResultsDismissed = id; try { localStorage.setItem("sitePollResultsDismissed", String(id)); } catch (e) {} }

  function buildUi() {
    if (uiBuilt) return;
    uiBuilt = true;

    // The notification bar and the poll card share one stack at the top of the page.
    stack = el("div", "display:grid;grid-template-columns:minmax(0,1fr);align-items:start;position:fixed;top:8px;left:8px;right:8px;z-index:" + (Z - 1) + ";pointer-events:none;font-family:" + FONT + ";");
    box = el("div", cover
      ? "position:fixed;top:0;left:0;right:0;bottom:0;z-index:" + (Z - 1) + ";display:none;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:rgba(0,0,0,.75);font-family:" + FONT + ";"
      : "display:none;margin-bottom:8px;pointer-events:none;font-family:" + FONT + ";");
    var bar = noteBar = el("div", "pointer-events:auto;position:relative;display:flex;align-items:center;justify-content:center;" +
      "min-height:" + (cover ? "64px" : "50px") + ";padding:12px 52px;" +      // equal room both sides keeps the text centred
      "background:#212121;color:#f1f1f1;border:1px solid #3d3d3d;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.35);" +
      "font-size:" + (cover ? "22px" : "16px") + ";font-weight:500;line-height:1.3;box-sizing:border-box;" + (cover ? "max-width:90%;" : ""));
    noteText = el("span", "min-width:0;text-align:center;overflow-wrap:anywhere;word-wrap:break-word;");
    noteClose = el("button", "position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:#fff;font-size:20px;line-height:1;padding:8px 10px;cursor:pointer;font-family:inherit;");
    noteClose.type = "button";
    noteClose.textContent = "✕";
    noteClose.setAttribute("aria-label", "Dismiss");
    noteClose.addEventListener("click", function () {
      if (msg) { dismissedMsgId = msg.id; addDismissed(msg.id); }
      showNoticeCard(box);
    });
    if (siteStyle) { bar.style.boxShadow = "none"; }
    bar.appendChild(noteText);
    bar.appendChild(noteClose);
    box.appendChild(bar);

    // poll card
    pollCard = el("div", "display:none;pointer-events:auto;padding:10px 14px 12px;box-sizing:border-box;background:#212121;color:#f1f1f1;" +
      "border:1px solid #3d3d3d;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.35);font-family:" + FONT + ";");
    if (siteStyle) { pollCard.style.boxShadow = "none"; }
    var pollTop = el("div", "display:flex;align-items:flex-start;");
    pollQ = el("span", "flex:1;min-width:0;font-size:16px;font-weight:600;overflow-wrap:anywhere;");
    pollTime = el("span", "flex:none;margin-left:8px;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;");
    pollX = el("button", "flex:none;border:0;background:transparent;color:#fff;font-size:18px;line-height:1;padding:4px 6px;margin:-4px -6px 0 4px;cursor:pointer;font-family:inherit;");
    pollX.type = "button";
    pollX.textContent = "✕";
    pollX.setAttribute("aria-label", "Dismiss poll");
    pollX.addEventListener("click", function () {
      if (pollData) { pollDismissed = pollData.id; setPollDismissed(pollData.id); }
      showNoticeCard(pollCard);
      renderNotice();   // the notification comes back (unless it was closed earlier)
    });
    pollOpts = el("div", "display:flex;flex-wrap:wrap;margin-top:10px;");
    pollMsg = el("div", "display:none;margin-top:2px;font-size:13px;");
    var track = el("div", "height:6px;margin-top:10px;background:rgba(255,255,255,.14);border-radius:3px;overflow:hidden;");
    pollFill = el("div", "height:100%;width:100%;background:#f1f1f1;transition:width .25s linear;");
    track.appendChild(pollFill);
    pollTop.appendChild(pollQ); pollTop.appendChild(pollTime); pollTop.appendChild(pollX);
    pollCard.appendChild(pollTop); pollCard.appendChild(pollOpts); pollCard.appendChild(pollMsg); pollCard.appendChild(track);

    // results card: pops up when the poll ends (even if the player closed the poll), then goes away by itself
    resultsCard = el("div", "display:none;pointer-events:auto;padding:10px 14px 12px;box-sizing:border-box;background:#212121;color:#f1f1f1;" +
      "border:1px solid #3d3d3d;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.35);font-family:" + FONT + ";");
    if (siteStyle) { resultsCard.style.boxShadow = "none"; }
    var resTop = el("div", "display:flex;align-items:flex-start;");
    var resHead = el("div", "flex:1;min-width:0;");
    var resLabel = el("div", "font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#a8a8a8;");
    resLabel.textContent = "Poll results";
    resultsQ = el("div", "margin-top:2px;font-size:16px;font-weight:600;overflow-wrap:anywhere;");
    resHead.appendChild(resLabel); resHead.appendChild(resultsQ);
    resultsX = el("button", "flex:none;border:0;background:transparent;color:#fff;font-size:18px;line-height:1;padding:4px 6px;margin:-4px -6px 0 4px;cursor:pointer;font-family:inherit;");
    resultsX.type = "button";
    resultsX.textContent = "✕";
    resultsX.setAttribute("aria-label", "Close poll results");
    resultsX.addEventListener("click", function () {
      if (pollData) { resultsDismissed = pollData.id; setResultsDismissed(pollData.id); }
      showNoticeCard(resultsCard);
      renderPoll();   // the notification comes back (unless it was closed earlier)
    });
    resultsList = el("div", "");
    resultsMsg = el("div", "margin-top:10px;font-size:13px;");
    var resTrack = el("div", "height:6px;margin-top:10px;background:rgba(255,255,255,.14);border-radius:3px;overflow:hidden;");
    resultsFill = el("div", "height:100%;width:100%;background:#f1f1f1;transition:width .25s linear;");
    resTrack.appendChild(resultsFill);
    resTop.appendChild(resHead); resTop.appendChild(resultsX);
    resultsCard.appendChild(resTop); resultsCard.appendChild(resultsList); resultsCard.appendChild(resultsMsg); resultsCard.appendChild(resTrack);

    // Overlay outgoing and incoming cards so the second never jumps down a row.
    [box, pollCard, resultsCard].forEach(function (card) {
      card.style.gridArea = "1 / 1";
      card.style.minWidth = "0";
    });
    if (cover) root().appendChild(box); else stack.appendChild(box);
    stack.appendChild(pollCard);
    stack.appendChild(resultsCard);
    root().appendChild(stack);

    renderNotice();
    renderPoll();
  }

  // A switch was flipped in Settings: show or hide things right away
  window.addEventListener("jx-settings", function () {
    if (!wants("sounds") && soundActive && !(jsBox && jsBox.style.display === "flex")) { audio.pause(); soundActive = false; }
    renderNotice();
    renderPoll();
  });

  // Some pages have Home / Fullscreen buttons floating in the top left corner. Wide screens: leave
  // that much room on both sides so the text stays centred. Narrow screens: sit just below them.
  function layoutNotice() {
    if (!uiBuilt) return;
    var right = 0, bottom = 0;
    Array.prototype.forEach.call(document.querySelectorAll(".jx-btn"), function (b) {
      var r = b.getBoundingClientRect();
      if (r.width && r.height) { right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom); }
    });
    var below = right > 0 && window.innerWidth < 600;
    var side = right > 0 && !below ? Math.ceil(right) : 0;
    stack.style.top = (below ? Math.ceil(bottom) + 8 : 8) + "px";
    if (!cover) {
      // Narrow screens only need the full button clearance on the dismiss side.
      noteBar.style.paddingLeft = (window.innerWidth < 480 ? 12 : Math.max(52, side)) + "px";
      noteBar.style.paddingRight = Math.max(52, side) + "px";
    }
    pollCard.style.paddingLeft = pollCard.style.paddingRight = Math.max(14, side) + "px";
    resultsCard.style.paddingLeft = resultsCard.style.paddingRight = Math.max(14, side) + "px";
  }
  window.addEventListener("resize", layoutNotice);

  function gotMessage(v) {
    msg = v && typeof v === "object" ? v : null;
    dbg("message", msg ? JSON.stringify(msg) : "(none)");
    setLocked(fxEnabled(msg,"locked"));
    blurSet(fxEnabled(msg,"blur"));
    discoSet(fxEnabled(msg,"disco"));
    setGlitchLoop(fxEnabled(msg,"glitchLoop"));
    renderNotice();
  }

  function showSender(target, sender) {
    if (!sender || typeof sender.name !== "string" || !["owner","admin","mod"].includes(sender.role)) return;
    const line = document.createElement("span");
    line.style.cssText = "display:inline-flex;vertical-align:middle;align-items:center;gap:5px;max-width:100%;box-sizing:border-box;padding-inline-end:8px;border-inline-end:1px solid #ffffff40;margin-inline-end:4px;font:500 13px/1.2 'Segoe UI',-apple-system,system-ui,sans-serif;letter-spacing:normal;text-transform:none";
    const name = document.createElement("bdi");
    name.textContent = sender.name;
    name.title = sender.name;
    name.style.cssText = "min-width:0;max-width:min(23vw,14ch);white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
    const badge = document.createElement("span");
    const colors = { owner:"#c4a5ff", admin:"#a6dbff", mod:"#9ef4cf" };
    badge.style.cssText = "flex:none;border-radius:6px;padding:1px 6px;color:#101725;text-shadow:none;font:600 11px/1.3 'Segoe UI',-apple-system,system-ui,sans-serif;letter-spacing:normal;background:"+colors[sender.role];
    badge.textContent = sender.role[0].toUpperCase() + sender.role.slice(1);
    line.append(name,badge);
    target.prepend(line, " ");
  }

  function renderNotice() {
    if (!uiBuilt) return;
    var v = msg;
    if (locked || !v || !v.text || !wants("notices")) { showNoticeCard(box); return; }
    if (String(v.id) === String(dismissedMsgId) || isDismissed(v.id)) { showNoticeCard(box); return; }
    if (pollShowing()) { showNoticeCard(box); return; }   // a poll replaces the notification while it's up
    noteText.textContent = String(v.text);                  // textContent: messages can't inject HTML
    showSender(noteText, v.sender);
    showNoticeCard(box, cover ? "flex" : "block", v.id);
    layoutNotice();
  }

  // ---- polls: poll/public = {id, question, options[], seconds, endsAt, status} ----
  // Each device writes its answer to pollVotes/<poll id>/<device id>, so one device is one vote
  // (changing your mind replaces it).
  function newVoterId() { return "v" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); }
  function voterId() {
    try {
      var v = localStorage.getItem("sitePollVoter");
      if (!v) { v = newVoterId(); localStorage.setItem("sitePollVoter", v); }
      return v;
    } catch (e) { return memVoter || (memVoter = newVoterId()); }
  }
  function readChoice(id) {
    var raw = memChoice;
    try { raw = localStorage.getItem("sitePollChoice") || raw; } catch (e) {}
    try { var c = JSON.parse(raw); return c && c.id === id && typeof c.idx === "number" && c.idx % 1 === 0 ? c.idx : null; } catch (e) { return null; }
  }
  function saveChoice(id, idx) {
    memChoice = JSON.stringify({ id: id, idx: idx });
    try { localStorage.setItem("sitePollChoice", memChoice); } catch (e) {}
  }

  function gotPoll(v) {
    pollData = v && typeof v === "object" ? v : null;
    dbg("poll", pollData ? JSON.stringify(pollData) : "(none)");
    renderPoll();
  }

  // Is there a real poll that this player's Settings and the site allow to be shown at all?
  function pollUsable() {
    var d = pollData;
    if (!d || locked || !wants("polls")) return false;
    var opts = toArr(d.options);
    return typeof d.id === "number" && !!d.question && opts.length >= 2 && typeof d.endsAt === "number" && d.status !== "canceled";
  }
  function pollIsOver() { return pollData.status !== "open" || Date.now() + serverOffset >= pollData.endsAt; }

  // The poll card: only while the poll is running (and the player hasn't closed it with the X).
  function pollRunning() {
    if (!pollUsable() || pollDismissed === pollData.id || getPollDismissed() === pollData.id) return false;
    return !pollIsOver();
  }
  // The results card: pops up the moment the poll ends, even for a player who closed the poll with the X,
  // and stays for RESULTS_MS (or until the player closes it).
  function resultsShowing() {
    if (!pollUsable() || resultsDismissed === pollData.id || getResultsDismissed() === pollData.id) return false;
    return pollIsOver() && Date.now() + serverOffset <= pollData.endsAt + RESULTS_MS;
  }
  // True while the poll card or the results card is on screen. The notification bar stays hidden for exactly this long.
  function pollShowing() { return pollRunning() || resultsShowing(); }

  var lastPollShowing = false;
  function renderPoll() {
    if (!uiBuilt) return;
    var running = pollRunning(), results = resultsShowing();
    var showing = running || results;
    if (showing !== lastPollShowing) { lastPollShowing = showing; renderNotice(); }   // swap poll <-> notification
    if (!results) showNoticeCard(resultsCard);
    if (results) renderResults();
    if (!running) { showNoticeCard(pollCard); return; }

    var d = pollData, opts = toArr(d.options);
    var now = Date.now() + serverOffset;

    // New poll: build the buttons and pick up an answer given before a page reload
    if (builtFor !== d.id) {
      builtFor = d.id;
      myChoice = readChoice(d.id);
      voteState = myChoice !== null ? "sent" : "";
      pollOpts.textContent = "";
      opts.forEach(function (label, i) {
        var b = el("button");
        b.type = "button";
        b.textContent = label;
        b.addEventListener("click", function () { vote(i); });
        pollOpts.appendChild(b);
      });
      pollQ.textContent = d.question;
      showSender(pollQ, d.sender);
    }

    var total = (Number(d.seconds) || 30) * 1000;
    var left = Math.max(0, Math.min(d.endsAt - now, total));
    pollTime.textContent = Math.ceil(left / 1000) + "s";
    pollFill.style.width = ((left / total) * 100) + "%";
    Array.prototype.forEach.call(pollOpts.children, function (b, i) {
      var mine = i === myChoice;
      var look = "background:" + (mine ? "#f1f1f1" : "transparent") + ";" + (mine ? "color:#0f0f0f;" : "");
      b.style.cssText = OPT_STYLE + look;
      b.disabled = false;
      var want = (mine ? "✓ " : "") + opts[i];
      if (b.textContent !== want) b.textContent = want;
    });

    var m = "";
    if (voteState === "failed") m = "Couldn't send your vote. Tap an option to try again.";
    else if (voteState === "sent") m = "Vote sent. You can change it until time runs out.";
    pollMsg.textContent = m;
    pollMsg.style.display = m ? "block" : "none";
    showNoticeCard(pollCard, "block", d.id, pollOpts);
    layoutNotice();
  }

  // ---- poll results: read the votes (pollVotes/<poll id>/<device id> = option number) and tally them ----
  function loadCounts(id, n) {
    countsBusy = true;
    countsTries++;
    countsNext = Date.now() + COUNT_GAP;
    fetch(DB_URL + "/pollVotes/" + id + ".json?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status + (r.status === 401 ? " (database rules don't allow reading the votes)" : ""));
      return r.json();
    }).then(function (v) {
      if (countsFor !== id) return;
      var c = [], i;
      for (i = 0; i < n; i++) c.push(0);
      if (v && typeof v === "object") {
        Object.keys(v).forEach(function (k) {
          var x = v[k];
          if (typeof x === "number" && x % 1 === 0 && x >= 0 && x < n) c[x]++;
        });
      }
      counts = c;
      dbg("poll results", c.join(" / "));
    }).catch(function (e) {
      dbg("poll results", "failed: " + ((e && e.message) || e));
    }).then(function () {
      countsBusy = false;
      if (countsFor === id && counts === null && countsTries >= COUNT_TRIES) countsFailed = true;
    });
  }

  function renderResults() {
    var d = pollData, opts = toArr(d.options);
    var now = Date.now() + serverOffset;

    // New poll: forget the old counts and start reading the votes (a few times, a couple of seconds apart)
    if (countsFor !== d.id) { countsFor = d.id; counts = null; countsTries = 0; countsNext = 0; countsBusy = false; countsFailed = false; }
    if (!countsBusy && countsTries < COUNT_TRIES && Date.now() >= countsNext) loadCounts(d.id, opts.length);

    // Build one row per option (a name, a count and a bar), and mark the one this player picked
    if (resultsBuiltFor !== d.id) {
      resultsBuiltFor = d.id;
      resultsMine = readChoice(d.id);
      resultsQ.textContent = d.question;
      showSender(resultsQ, d.sender);
      resultsList.textContent = "";
      resultsRows = opts.map(function (label, i) {
        var row = el("div", "margin-top:10px;");
        var head = el("div", "display:flex;align-items:baseline;justify-content:space-between;font-size:15px;font-weight:600;");
        var nm = el("span", "min-width:0;overflow-wrap:anywhere;");
        nm.textContent = (i === resultsMine ? "✓ " : "") + label;
        var ct = el("span", "flex:none;margin-left:10px;font-variant-numeric:tabular-nums;");
        var track = el("div", "height:8px;margin-top:5px;background:rgba(255,255,255,.14);border-radius:4px;overflow:hidden;");
        var fill = el("div", "height:100%;width:0;border-radius:4px;transition:width .4s ease-out;");
        track.appendChild(fill);
        head.appendChild(nm); head.appendChild(ct);
        row.appendChild(head); row.appendChild(track);
        resultsList.appendChild(row);
        return { ct: ct, fill: fill };
      });
    }

    var total = 0, top = 0;
    if (counts) counts.forEach(function (c) { total += c; if (c > top) top = c; });
    resultsRows.forEach(function (r, i) {
      var c = counts ? (counts[i] || 0) : 0;
      var text = counts ? c + " (" + (total ? Math.round((c / total) * 100) : 0) + "%)" : "…";
      if (r.ct.textContent !== text) r.ct.textContent = text;
      r.fill.style.width = (total ? (c / total) * 100 : 0) + "%";
      r.fill.style.background = total > 0 && c === top ? "#f1f1f1" : "rgba(241,241,241,.45)";   // the winner (or a tie) is brightest
    });

    var m;
    if (counts === null) m = countsFailed ? "Couldn't load the results." : "Counting votes…";
    else if (total === 0) m = "Nobody voted.";
    else m = total + (total === 1 ? " vote" : " votes") + (resultsMine !== null ? " · Thanks for voting!" : "");
    if (resultsMsg.textContent !== m) resultsMsg.textContent = m;

    // The bar under the results runs down to show when they go away
    var left = Math.max(0, Math.min(d.endsAt + RESULTS_MS - now, RESULTS_MS));
    resultsFill.style.width = ((left / RESULTS_MS) * 100) + "%";

    showNoticeCard(resultsCard, "block", d.id, resultsList);
    layoutNotice();
  }

  function vote(i) {
    var d = pollData;
    if (!d || d.status !== "open" || Date.now() + serverOffset >= d.endsAt) return;
    var id = d.id, voter = voterId(), path = "pollVotes/" + id + "/" + voter;
    myChoice = i;
    saveChoice(id, i);
    voteState = "sending";
    renderPoll();

    function viaWeb() {   // plain web request, for when the live connection isn't up
      return fetch(DB_URL + "/" + path + ".json", { method: "PUT", body: String(i) }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
      });
    }
    var sent = live ? withTimeout(live.set(live.ref(live.db, path), i), 4000).catch(viaWeb) : viaWeb();
    sent.then(function () { return true; }, function (e) { dbg("poll vote", "failed: " + ((e && e.message) || e)); return false; })
      .then(function (ok) {
        if (pollData && pollData.id === id) { voteState = ok ? "sent" : "failed"; renderPoll(); }
      });
  }
  setInterval(function () { if (pollData) renderPoll(); }, 250);   // keeps the countdown moving

  // ===========================================================================
  // GETTING THE NEWS FROM FIREBASE
  // Two ways, so nothing is missed: a live connection (instant), and a plain web request every
  // few seconds (works even when the live connection is full or has quietly dropped).
  // ===========================================================================
  // ===========================================================================
  // ADMIN ABUSE BOOSTS: boost/public = {id, text}. text = "money,xp|3|<start in ms>|on" stays
  // on until the admin turns it off; "money,xp|3|<start>|timer|<end in ms>" also ends by itself.
  // A page says which boosts do something in it with data-boost="money,xp" on its script tag, and
  // asks window.jxBoost("money") for the multiplier (1 when there is none). Those pages and the menu
  // show a badge with the time (elapsed, or left on a timer; the menu shows both); other pages show nothing.
  // ===========================================================================
  var BOOST_NAMES = { money: "Money", xp: "XP", luck: "Luck", score: "Score", bot: "Horrid bot" };
  var boost = null, boostEl = null, boostTimer = null;
  function boostOn() { return !!boost && (!boost.end || Date.now() + serverOffset < boost.end); }
  window.jxBoost = function (kind) {
    return boostOn() && boost.kinds.indexOf(kind) >= 0 ? boost.mult : 1;
  };
  function gotBoost(v) {
    var p = String((v && v.text) || "").split("|");
    var mult = Number(p[1]), start = Number(p[2]), end = p[3] === "timer" ? Number(p[4]) : 0;
    boost = (p[3] === "on" || end > 0) && mult > 1 && mult <= 10 && start > 0 ? { kinds: p[0].split(","), mult: mult, start: start, end: end } : null;
    onReady(drawBoost);
  }
  function boostTime(secs) {
    secs = Math.max(0, secs);
    var h = Math.floor(secs / 3600), m = Math.floor(secs / 60) % 60, s = secs % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function drawBoost() {
    var mine = opt("boost").split(",");
    var names = boostOn() ? boost.kinds.filter(function (k) {
      return BOOST_NAMES.hasOwnProperty(k) && (isMenu() || mine.indexOf(k) >= 0);
    }) : [];
    if (!names.length) {
      if (boostEl && boostEl.parentNode) boostEl.parentNode.removeChild(boostEl);
      if (boostTimer) { clearInterval(boostTimer); boostTimer = null; }
      return;
    }
    if (!boostEl) {
      boostEl = document.createElement("div");
      boostEl.setAttribute("role", "status");
      boostEl.style.cssText = "position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147483000;" +
        "pointer-events:none;white-space:nowrap;padding:6px 14px;border-radius:999px;color:#fff;" +
        "font:700 13px/1.4 system-ui,sans-serif;text-shadow:0 1px 2px rgba(0,0,0,.7);" +
        "background:linear-gradient(90deg,#e11d48,#d97706,#16a34a,#2563eb,#9333ea)";
    }
    var now = Date.now() + serverOffset;
    var time = boostTime(Math.floor((now - boost.start) / 1000));
    if (boost.end) {
      var left = boostTime(Math.ceil((boost.end - now) / 1000)) + " left";
      time = isMenu() ? time + " elapsed \u00B7 " + left : left;
    }
    // "3x Money + XP + Horrid bot": the number belongs to the boosts, not to the bot
    var label = names.filter(function (k) { return k !== "bot"; }).map(function (k) { return BOOST_NAMES[k]; });
    if (label.length) label[0] = boost.mult + "x " + label[0];
    if (names.indexOf("bot") >= 0) label.push(BOOST_NAMES.bot);
    boostEl.textContent = "\u26A1 " + label.join(" + ") + " \u00B7 " + time;
    if (boostEl.parentNode !== root()) root().appendChild(boostEl);
    if (!boostTimer) boostTimer = setInterval(drawBoost, 500);
  }

  function restGet(path, cb) {   // returns a promise that always resolves (also when the request fails), once cb has run
    var started = Date.now();
    return fetch(DB_URL + "/" + path + ".json?t=" + started, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status + (r.status === 401 ? " (database rules don't allow reading this)" : ""));
      return r.json();
    }).then(function (v) {
      dbg("web request " + path, "ok");
      if ((liveAt[path] || 0) > started) return;   // the live connection already told us something newer
      cb(v);
    }).catch(function (e) {
      dbg("web request " + path, "FAILED: " + ((e && e.message) || e));
    });
  }

  var lastCheck = 0;
  function check() {
    if (document.hidden) return;
    var t = Date.now();
    if (t - lastCheck < 1500) return;
    lastCheck = t;
    var answers = [restGet("message/public", gotMessage), restGet("sound/public", gotSound), restGet("poll/public", gotPoll)];
    restGet("boost/public", gotBoost);
    restGet("flashbang/event", gotBang);
    // the loading screen waits for the first answers, so a locked site is already locked when it goes away
    if (!loadSig.status) Promise.all(answers).then(function () { loadSignal("status"); });
  }

  function loadLive() {
    var imp;
    try { imp = new Function("u", "return import(u)"); }   // inside Function() so very old browsers can still read this file
    catch (e) { dbg("live connection", "off (this page doesn't allow it): plain requests only"); loadSignal("live"); return; }
    Promise.all([imp(SDK_URL + "firebase-app.js"), imp(SDK_URL + "firebase-database.js")]).then(function (m) {
      var cfg = { databaseURL: DB_URL, projectId: PROJECT_ID }, app;
      try { app = m[0].initializeApp(cfg, "site-notice"); } catch (e) { app = m[0].getApp("site-notice"); }
      var d = m[1];
      live = { db: d.getDatabase(app), ref: d.ref, onValue: d.onValue, set: d.set, push: d.push,
               onDisconnect: d.onDisconnect, goOffline: d.goOffline, goOnline: d.goOnline };
      startLive();
      loadSignal("live");
    }).catch(function (e) {
      dbg("live connection", "off: " + ((e && e.message) || e) + " (plain requests only)");
      loadSignal("live");   // not available: the loading screen stops waiting for it
    });
  }

  function subscribeEdge() {
    ["message","poll","sound","boost"].forEach(function(node,i){
      window.JXRealtime.watch(node,function(v){
        liveAt[node+"/public"]=Date.now();
        [gotMessage,gotPoll,gotSound,gotBoost][i](v);
      });
    });
    window.JXRealtime.watch("glitchLoop",function(value){
      if(msg)gotMessage(Object.assign({},msg,{glitchLoop:value}));
    });
  }
  if(window.JXRealtime)subscribeEdge();
  else {
    var edgeScript=document.createElement("script");
    edgeScript.onload=subscribeEdge;
    edgeScript.src=assetUrl("realtime.js");
    document.head.appendChild(edgeScript);
  }
  function startLive() {
    var L = live;
    function watch(path, cb) {
      L.onValue(L.ref(L.db, path), function (s) { liveAt[path] = Date.now(); cb(s.val()); },
        function (err) { dbg("live " + path, "error: " + ((err && (err.code || err.message)) || err)); });
    }
    L.onValue(L.ref(L.db, ".info/serverTimeOffset"), function (s) { serverOffset = Number(s.val()) || 0; });
    watch("message/public", gotMessage);
    watch("poll/public", gotPoll);
    watch("sound/public", gotSound);
    watch("flashbang/event", gotBang);
    watch("boost/public", gotBoost);
    onReady(startPresence);
  }

  // ===========================================================================
  // WHO IS ONLINE (logged-in accounts only). The admin panel's Accounts tab lists each signed-in person
  // and the page they are on. While this tab is the one being used (the same turn as LIVE TRAFFIC below),
  // it saves whoOnline/<account id> = { n: name, p: page, t: server time } now and every 45 seconds.
  // These are plain web requests, so it doesn't use an extra connection to the database, and the panel
  // counts anybody who hasn't refreshed it for 2.5 minutes as gone. Guests do nothing here: the firebase
  // sign-in code is only loaded in a browser that account.js has marked as signed in (jxSignedIn).
  // ===========================================================================
  var API_KEY = "AIzaSyC7_n5f5x1a1bz8Cko_3E7nzhX4sBp362w";
  var WHO_BEAT_MS = 45000;
  var who = { user: null, token: "", want: false, timer: 0, loading: false, loaded: false };
  function whoName(u) {
    var low = String(u.email || "").split("@")[0], shown = u.displayName;
    return shown && shown.toLowerCase() === low ? shown : low;
  }
  function whoUrl(uid, token) { return DB_URL + "/whoOnline/" + encodeURIComponent(uid) + ".json?auth=" + encodeURIComponent(token); }
  function whoSend() {
    var u = who.user;
    if (!u || !who.want || document.hidden || fxAddress[0]!=="u") return;
    u.getIdToken().then(function (tok) {
      if (!who.want || who.user !== u) return;
      who.token = tok;
      return fetch(whoUrl(u.uid, tok), { method: "PUT", body: JSON.stringify({ fx:fxAddress, n: whoName(u), p: pageName(), t: { ".sv": "timestamp" } }) })
        .then(function (r) { dbg("who is online", r.ok ? "reported on " + pageName() : "refused (" + r.status + ")"); });
    }).catch(function () {});
  }
  // gone: the page was left (or the account signed out), so take the entry away right now
  function whoRemove() {
    var u = who.user;
    if (!u || !who.token) return;
    var url = whoUrl(u.uid, who.token) + "&x-http-method-override=DELETE";
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon(url))) fetch(url, { method: "POST", keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  function whoSet(want, leaving) {
    who.want = want;
    fxReport();
    clearInterval(who.timer);
    who.timer = 0;
    if (want) {
      whoStart();
      whoSend();
      who.timer = setInterval(function(){whoSend();fxReport();}, WHO_BEAT_MS);
    } else if (leaving) whoRemove();
  }
  function whoStart() {
    if (who.loaded || who.loading) return;
    var signedIn = false;
    try { signedIn = localStorage.getItem("jxSignedIn") === "1"; } catch (e) {}
    if (!signedIn) { if(!fxAddress)fxIdentity(null); return; }
    var imp;
    try { imp = new Function("u", "return import(u)"); } catch (e) { return; }
    who.loading = true;
    Promise.all([imp(SDK_URL + "firebase-app.js"), imp(SDK_URL + "firebase-auth.js")]).then(function (m) {
      var app;
      try { app = m[0].initializeApp({ apiKey: API_KEY, authDomain: PROJECT_ID + ".firebaseapp.com", databaseURL: DB_URL, projectId: PROJECT_ID }, "inkriot"); }
      catch (e) { app = m[0].getApp("inkriot"); }
      var auth = m[1].getAuth(app);
      who.loaded = true;
      who.loading = false;
      m[1].onAuthStateChanged(auth, function (u) {
        if (!u && who.user) whoRemove();   // signed out here
        who.user = u || null;
        fxIdentity(who.user);
      });
    }).catch(function () { who.loading = false; });
  }
  window.addEventListener("jx-account", function () { if (who.want) whoStart(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && who.want) {whoSend();fxReport();} });

  // ===========================================================================
  // LIVE TRAFFIC: each browser is counted once, under the tab being used right now. That tab adds
  // one entry at presence/<page name>/<random id>. All tabs of the site share localStorage, so
  // that's where the tab whose turn it is gets written down. A tab taking the turn also deletes the
  // last tab's entry itself, so a page that was left (like the menu) can't stay on the list even if
  // it never got to clean up. Firebase also removes an entry if its connection drops.
  // The menu is the exception: while a game is still open in another tab, looking at the menu does not
  // take the turn, so that person keeps counting as playing.
  // ===========================================================================
  var ACTIVE_KEY = "siteActiveTab";
  var GAME_LOCK = "siteGameOpen:";   // each open game tab holds a browser lock with this name + its entry
  function startPresence() {
    if (!live) return;
    var L = live, name = pageName();
    var me = L.push(L.ref(L.db, "presence/" + name));   // makes a unique id, writes nothing yet
    fxGuestRef=L.ref(L.db,"effectGuests/"+me.key);
    var myPath = "presence/" + name + "/" + me.key;
    var connected = false;
    var used = false;     // true once this tab has had the turn
    var listed = false;   // true while this tab has put itself on the list
    var gone = false;     // true once this page has been left
    dbg("traffic name", name);

    // If the browser blocks storage there's nothing to share, so every tab counts itself
    function myTurn() {
      var t = null;
      try { t = localStorage.getItem(ACTIVE_KEY); } catch (e) {}
      return !t || t === myPath;
    }
    // Measure a round trip on the same Firebase connection as the game.
    // Keep the sample in the temporary presence entry so it disappears on disconnect.
    var refreshing = false;
    function publishPresence(initial) {
      var start = performance.now();
      return L.onDisconnect(me).remove().then(function () {
        if (!connected || gone || !listed || !myTurn()) return;
        var ms = Math.max(1, Math.round(performance.now() - start));
        if (!initial && (document.hidden || ms > 30000)) return;
        return L.set(me, ms <= 30000 ? ms : true).then(function () {
          if (initial && listed && !gone && myTurn()) { dbg("presence", "reported as " + name); whoSet(true); }
        });
      });
    }
    setInterval(function () {
      if (refreshing || !connected || gone || !listed || document.hidden || !myTurn()) return;
      refreshing = true;
      publishPresence(false).catch(function () {}).then(function () { refreshing = false; });
    }, 60000);
    function report() {
      if (!connected || gone || !used || listed || !myTurn()) return;
      listed = true;
      publishPresence(true).catch(function (e) { dbg("presence", "failed: " + ((e && (e.code || e.message)) || e)); });
    }
    // A game tab says "still open" with a lock, which the browser frees by itself if the tab closes or crashes
    var release = null;
    function holdGame() {
      if (isMenu() || !navigator.locks || release) return;
      try {
        navigator.locks.request(GAME_LOCK + myPath, function () {
          return new Promise(function (done) { release = done; });
        }).catch(function () {});
      } catch (e) {}
    }
    holdGame();

    // This tab is being used. The menu first checks that the turn isn't held by a game that is still open
    function claim() {
      if (!connected || gone || document.hidden) return;
      if (!isMenu() || !navigator.locks) return take();
      navigator.locks.query().then(function (q) {
        var last = null;
        try { last = localStorage.getItem(ACTIVE_KEY); } catch (e) {}
        if (!(q.held || []).some(function (l) { return l.name === GAME_LOCK + last; })) take();
      }).catch(take);
    }
    // Take the turn, and take the tab that had it off the list
    function take() {
      if (!connected || gone || document.hidden) return;
      var last = null;
      try {
        last = localStorage.getItem(ACTIVE_KEY);
        if (last !== myPath) localStorage.setItem(ACTIVE_KEY, myPath);
      } catch (e) {}
      used = true;
      if (last && last !== myPath) {
        listed = false;   // the other tab may have removed our entry, so write it again
        if (/^presence\/[^\/]+\/[^\/]+$/.test(last)) L.set(L.ref(L.db, last), null).catch(function () {});
      }
      report();
    }
    // Another tab has the turn: take this one off the list
    function drop() {
      if (!listed || myTurn()) return;
      listed = false;
      dbg("presence", "not listed (another tab is being used)");
      whoSet(false);   // the tab that has the turn now writes the same entry
      L.set(me, null).catch(function () {});
    }

    window.addEventListener("storage", function (e) { if (e.key === ACTIVE_KEY) drop(); });
    // Switched to, clicked, tapped or typed in
    document.addEventListener("visibilitychange", claim);
    window.addEventListener("focus", claim);
    window.addEventListener("pointerdown", claim, true);
    window.addEventListener("keydown", claim, true);
    // Catches what those miss, such as a click inside a page's embedded frame
    setInterval(function () {
      if (document.hasFocus()) claim(); else drop();
    }, 1000);

    // Leaving a page doesn't always close the connection: the browser may keep the old page frozen
    // in the background (so Back is instant), or the school network may be slow to notice. So the
    // entry is deleted right here, both over the live connection and with a plain web request that
    // still gets sent as the page goes.
    window.addEventListener("pagehide", function () {
      gone = true;
      listed = false;
      if (release) { release(); release = null; }
      whoSet(false, true);
      L.set(me, null).catch(function () {});
      var url = DB_URL + "/presence/" + encodeURIComponent(name) + "/" + me.key + ".json?x-http-method-override=DELETE";
      try {
        if (!(navigator.sendBeacon && navigator.sendBeacon(url))) fetch(url, { method: "POST", keepalive: true }).catch(function () {});
      } catch (e) {}
      L.goOffline(L.db);
      connected = false;
    });
    // Came back with the Back button: reconnect, which lists this page again
    window.addEventListener("pageshow", function () {
      if (!gone) return;
      gone = false;
      holdGame();
      L.goOnline(L.db);
    });
    L.onValue(L.ref(L.db, ".info/connected"), function (s) {
      connected = s.val() === true;
      dbg("live connection", connected ? "connected" : "not connected");
      if (!connected) { listed = false; return; }   // the server removes the entry when a connection drops
      if (document.hidden) report(); else claim();
    });
  }

  // ===========================================================================
  // RECENT TRAFFIC: counts one visit per page for each person's trip to the site. Refreshing, or
  // going back and forth between other pages and the menu, doesn't count again. The same page only counts
  // again after the person has been away from the whole site for VISIT_GAP_MS. All pages share
  // localStorage, so that's where each browser keeps its random id and what it has already counted.
  // The id is part of the saved entry's name (visits/<page>/-v<id>-<start>), which lets the admin
  // panel say how many different people visited. The entry's value is the server's time. The admin
  // panel adds them up for the last 1 to 24 hours; anything older than 24 hours is deleted from
  // there. It also adds 1 to visitTotals/<page> for the All time view, and once per visit saves
  // visitors/<id>, which is how All time counts people. Uses plain web requests, so it works even
  // when the live connection is blocked.
  // ===========================================================================
  var VISIT_GAP_MS = 30 * 60 * 1000;   // away this long = the next page opened is a new visit
  var VISIT_BEAT_MS = 30000;           // how often an open, visible page notes "still here"
  var VISIT_STORE = "siteVisit";       // same name and format as in index.html
  var visitMemory = null;              // used if the browser blocks storage

  function newVisitorId() {
    var s = "";
    while (s.length < 12) s += Math.random().toString(36).slice(2);
    return s.slice(0, 12);
  }
  // Runs when the page opens, then keeps running while it is looked at. Only saves something the
  // first time this page is seen during the current visit.
  function logVisit() {
    if (document.hidden) return;       // a tab nobody is looking at doesn't count or keep a visit going
    var name = pageName(), now = Date.now(), v = null;
    try { v = JSON.parse(localStorage.getItem(VISIT_STORE)); } catch (e) {}
    v = v || visitMemory;
    var id = v && /^[a-z0-9]{12}$/.test(v.id) ? v.id : newVisitorId();
    if (!v || !v.seenPages || !(Math.abs(now - v.seen) < VISIT_GAP_MS)) v = { start: now, seenPages: {} };
    v.id = id;
    v.seen = now;
    var counted = Object.prototype.hasOwnProperty.call(v.seenPages, name);
    v.seenPages[name] = 1;
    var listed = v.listed;
    v.listed = 1;
    visitMemory = v;
    try { localStorage.setItem(VISIT_STORE, JSON.stringify(v)); } catch (e) {}
    // this browser's place in the All time people count (writing it again just refreshes it)
    if (!listed) {
      try {
        fetch(DB_URL + "/visitors/" + id + ".json", { method: "PUT", body: JSON.stringify({ ".sv": "timestamp" }), keepalive: true })
          .then(function (r) { dbg("visitor", r.ok ? "saved" : "failed: http " + r.status); })
          .catch(function (e) { dbg("visitor", "failed: " + ((e && e.message) || e)); });
      } catch (e) {}
    }
    if (counted) return;
    var entry = "-v" + id + "-" + Number(v.start).toString(36);
    try {
      fetch(DB_URL + "/visits/" + encodeURIComponent(name) + "/" + entry + ".json", {
        method: "PUT",
        body: JSON.stringify({ ".sv": "timestamp" }),   // the server writes its own clock, so a wrong device clock can't skew the numbers
        keepalive: true
      }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status + (r.status === 401 ? " (database rules don't allow saving visits)" : ""));
        dbg("visit", "saved for " + name);
      }).catch(function (e) { dbg("visit", "failed: " + ((e && e.message) || e)); });
    } catch (e) { dbg("visit", "failed: " + ((e && e.message) || e)); }
    // All time: one running number per page. The server adds 1 itself, so two people opening
    // the page at the same moment are both counted. It's a separate request so the 24-hour
    // list keeps working even if the visitTotals rules haven't been published yet.
    try {
      fetch(DB_URL + "/visitTotals/" + encodeURIComponent(name) + ".json", {
        method: "PUT",
        body: JSON.stringify({ ".sv": { "increment": 1 } }),
        keepalive: true
      }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status + (r.status === 401 ? " (database rules don't allow saving visit totals)" : ""));
        dbg("visit total", "counted for " + name);
      }).catch(function (e) { dbg("visit total", "failed: " + ((e && e.message) || e)); });
    } catch (e) { dbg("visit total", "failed: " + ((e && e.message) || e)); }
    // One number per day (Chicago time) for the admin panel's visits graph. The menu isn't a visit there.
    if (/^([a-z]+[ _-]?)?menu$/i.test(name)) return;
    try {
      var day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).replace(/-/g, "");
      fetch(DB_URL + "/visitTotals/day-" + day + ".json", {
        method: "PUT",
        body: JSON.stringify({ ".sv": { "increment": 1 } }),
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  // ===========================================================================
  // Old pages that still have the Site Notice box (index.html) embedded can hand a jumpscare to
  // this script so it fills the whole screen instead of just the small box.
  // ===========================================================================
  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || typeof d !== "object") return;
    try { if (!e.source || e.source === window || e.source.parent !== window) return; } catch (x) { return; }   // only a box embedded directly in this page
    if (d.type === "site-notice-jumpscare" && typeof d.id === "number") {
      try { e.source.postMessage({ type: "site-notice-jumpscare-ack", id: d.id }, "*"); } catch (x) {}
      soundBaseline = true;
      gotSound({ file: JS_AUDIO, id: d.id });
    } else if (d.type === "site-notice-jumpscare-stop") {
      stopSound();
    }
  });

  // ===========================================================================
  // GO
  // ===========================================================================
  dbg("build", BUILD);
  dbg("loaded from", base);
  dbg("page counts as", isExempt() ? "exempt (never locked or jumpscared)" : "a regular page");

  loadStart();   // first, so it covers the page as early as possible

  // Free up the connection while the tab is hidden for a while; catch up the moment it's back
  var offTimer = null;
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      flashStop();
      offTimer = setTimeout(function () { if (live) live.goOffline(live.db); }, 30000);
    } else {
      clearTimeout(offTimer);
      if (live) live.goOnline(live.db);
      check();
    }
  });
  // iPhones and iPads freeze pages in the background, so check right away when one wakes
  window.addEventListener("pageshow", check);
  window.addEventListener("focus", check);
  window.addEventListener("online", check);

  // Every second: keep the lock on if the page removed it, and keep our bars attached
  setInterval(function () {
    if (locked) { keepLock(); pauseMedia(); }
    var r = root();
    if (blurOn && blurEl && blurEl.parentNode !== r) r.appendChild(blurEl);
    if (discoOn && discoEl && discoEl.parentNode !== r) r.appendChild(discoEl);
    if (stack && stack.parentNode !== r) r.appendChild(stack);
    if (cover && box && box.parentNode !== r) r.appendChild(box);
    layoutNotice();
  }, 1000);

  setInterval(check, CHECK_MS);
  check();
  loadLive();
  onReady(function () {
    logVisit();
    setInterval(logVisit, VISIT_BEAT_MS);
    document.addEventListener("visibilitychange", logVisit);
    dbg("traffic name", pageName());
    dbg("page counts as", isExempt() ? "exempt (never locked or jumpscared)" : "a regular page");
    buildUi();
    // the home button on a page takes the theme's colour
    var home = document.querySelector("#jx-home img");
    if (home && pref("iconFilter") === "rainbow") {
      if (wants("motion") && home.animate) home.animate([{ filter: "hue-rotate(0deg)" }, { filter: "hue-rotate(360deg)" }], { duration: 1000, iterations: Infinity, easing: "steps(12)" });
    } else if (home && pref("iconFilter")) home.style.filter = String(pref("iconFilter"));
    if (!isExempt()) setTimeout(jsBuild, 1500);   // load the jumpscare picture and sound a moment after the page opens
  });
})();
