// Shared by the game overlay and the standalone notice embed.
(function () {
  "use strict";
  const states = new WeakMap();
  let current = null;
  function motionAllowed() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    try { return JSON.parse(localStorage.getItem("jxSettings") || "{}").motion !== false; }
    catch (_) { return true; }
  }

  window.jxNoticeMotion = function (card, display, id, items, backdrop) {
    const show = !!display;
    const old = states.get(card);
    // Poll timers and vote counts redraw the same card many times a second.
    if (!old && !show) { card.style.display = "none"; return; }
    if (old && old.show === show && (!show || old.id === id)) return;
    const state = { show, id, animations: [] };
    states.set(card, state);
    const switching = show && current && current !== card;
    if (show) current = card;
    const moving = old && old.animations.some(a => a.playState === "running");
    const before = moving && getComputedStyle(card);
    const start = before && { opacity: before.opacity, transform: before.transform };
    if (old) old.animations.forEach(a => a.cancel());
    card.inert = !show;
    if (show) card.style.display = display;

    function finish() {
      if (states.get(card) !== state) return;
      if (!show) {
        card.style.display = "none";
        if (current === card) current = null;
      }
      state.animations.forEach(a => a.cancel());
      state.animations = [];
    }
    if (!motionAllowed() || !card.animate || document.hidden) return finish();

    const ease = "cubic-bezier(.2,.85,.23,1)";
    const delay = switching ? 115 : 0;
    const resting = { opacity: 1, transform: "none" };
    const away = { opacity: 0, transform: backdrop ? "none" :
      (show ? "translateY(-18px) scale(.985)" : "translateY(-12px) scale(.99)") };
    const timing = { duration: show ? 370 : 185, delay, fill: "both",
      easing: show ? ease : "cubic-bezier(.4,0,.8,.35)" };
    function play(target, frames, options) {
      const animation = target.animate(frames, options);
      state.animations.push(animation);
      return animation;
    }
    try {
      const main = play(card, [start || (show ? away : resting), show ? resting : away], timing);
      main.onfinish = finish;
      // Fade the full-screen scrim in place and move only its message.
      if (backdrop && card.firstElementChild && !moving) {
        const small = { transform: "translateY(10px) scale(.97)" };
        const full = { transform: "none" };
        play(card.firstElementChild, show ? [small, full] : [full, small], timing);
      }
      if (show && items) {
        Array.from(items.children).forEach((item, i) => {
          play(item, [{ opacity: 0, transform: "translateY(7px)" }, resting],
            { duration: 215, delay: delay + 55 + Math.min(i, 4) * 24, easing: ease, fill: "backwards" });
        });
      }
    } catch (_) { finish(); }
  };
})();
