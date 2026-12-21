(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = 'https://jaxxedarchive.pages.dev/api/ai';
  const thread = $('thread'), box = $('messages'), input = $('input'), send = $('send'), welcome = $('welcome'), list = $('chatList');
  const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z"/></svg>';
  const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3"/></svg>';
  let user, chat = '', lastId = 0, waiting = false, sending = false, gen = 0, thinking = null, past = [];

  const reduced = () => {
    try { if (JSON.parse(localStorage.getItem('jxSettings') || '{}').motion === false) return true; } catch {}
    return matchMedia('(prefers-reduced-motion:reduce)').matches;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} }
  };
  const validId = c => /^[a-z0-9]{6,24}$/.test(c || '');
  function newId() {
    const b = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(b, x => (x % 36).toString(36)).join('');
  }

  /* ---------- a small, safe Markdown renderer (builds DOM nodes, never HTML strings) ---------- */
  function inline(parent, text) {
    const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      const t = m[0], bold = t.startsWith('**'), n = document.createElement(t[0] === '`' ? 'code' : bold ? 'strong' : 'em');
      n.textContent = bold ? t.slice(2, -2) : t.slice(1, -1);
      parent.append(n);
      last = m.index + t.length;
    }
    if (last < text.length) parent.append(text.slice(last));
  }
  /* ---------- live HTML: a reply with real tags in it, like <button>Press me</button>, runs ----------
     It runs inside a sandboxed frame with no access to this page, the login or the account (no allow-same-origin),
     so a button, a form or a little script works but can't reach anything here. Tags inside `backticks` or a
     ``` code block are shown as code instead. */
  const HTML_TAGS = 'button|div|span|p|a|b|i|u|s|em|strong|small|mark|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|img|input|select|option|textarea|label|form|fieldset|legend|canvas|svg|style|script|details|summary|audio|video|progress|meter|section|nav|center|font|code|pre|kbd|sup|sub|br|hr';
  const VOID = new Set(['br', 'hr', 'img', 'input']);
  const ATTRS = '(?:"[^"]*"|\'[^\']*\'|[^<>"\'])*';
  function htmlSplit(text) {
    const mask = text.replace(/`[^`\n]*`/g, m => ' '.repeat(m.length));   // tags inside `code` don't count
    const open = new RegExp('<(' + HTML_TAGS + ')(?=[\\s/>])' + ATTRS + '>', 'gi');
    const out = [];
    let pos = 0, m;
    const push = (html, a, b) => {
      const last = out[out.length - 1];
      if (html && last && last.html && !text.slice(last.end, a).trim()) { last.text = text.slice(last.start, b); last.end = b; pos = b; return; }
      if (a > pos) { const t = text.slice(pos, a); if (t.trim()) out.push({ html: false, text: t }); }
      if (html) out.push({ html: true, text: text.slice(a, b), start: a, end: b });
      pos = b;
    };
    while ((m = open.exec(mask))) {
      if (m.index < pos) continue;
      const name = m[1].toLowerCase();
      let end = m.index + m[0].length;
      if (!VOID.has(name) && !m[0].endsWith('/>')) {
        const re = new RegExp('<(/?)' + name + '(?=[\\s/>])' + ATTRS + '>', 'gi');
        re.lastIndex = end;
        let depth = 1, k, closed = false;
        while ((k = re.exec(mask))) {
          depth += k[1] ? -1 : k[0].endsWith('/>') ? 0 : 1;
          if (!depth) { end = k.index + k[0].length; closed = true; break; }
        }
        if (!closed) { const nl = text.indexOf('\n', end); end = nl < 0 ? text.length : nl; }   // never closed: to the end of the line
      }
      push(true, m.index, end);
      open.lastIndex = end;
    }
    if (pos < text.length && text.slice(pos).trim()) out.push({ html: false, text: text.slice(pos) });
    return out;
  }
  // This function is copied into every live frame and runs THERE (not on the page). It reports the frame's height,
  // and keeps text readable: any text that is too close to the colour behind it (light text on white, dark on dark)
  // is switched to a light or dark colour that can be read.
  function frameGuard(id) {
    var BG = [10, 11, 16], busy = false, timer = 0;
    function rgba(v) {
      var m = /rgba?\(([^)]+)\)/.exec(v || '');
      if (!m) return null;
      var p = m[1].split(/[ ,\/]+/).filter(Boolean).map(parseFloat);
      return p.length > 2 && p.every(function (n) { return !isNaN(n); }) ? [p[0], p[1], p[2], p.length > 3 ? p[3] : 1] : null;
    }
    function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    function lum(c) { return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); }
    function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    // the colour behind an element's text: the nearest solid background, the chat's own dark when there is none,
    // or null when a gradient or picture is behind it (then it is left alone)
    function backdrop(el) {
      for (; el && el.nodeType === 1; el = el.parentElement) {
        var cs = getComputedStyle(el), c = rgba(cs.backgroundColor);
        if (c && c[3] > 0.6) return c;
        if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      }
      return BG;
    }
    function fix() {
      busy = true;
      var els = document.body.querySelectorAll('*'), n = Math.min(els.length, 1500);
      for (var i = 0; i < n; i++) {
        var el = els[i], tag = el.tagName, own = false;
        if (tag === 'SCRIPT' || tag === 'STYLE' || !el.style) continue;
        for (var k = el.firstChild; k; k = k.nextSibling) if (k.nodeType === 3 && k.nodeValue.trim()) { own = true; break; }
        if (!own && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') continue;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        var fg = rgba(cs.color), bg = backdrop(el);
        if (!fg || !bg) continue;
        var a = fg[3], mix = [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
        if (ratio(mix, bg) < 3) el.style.setProperty('color', lum(bg) > 0.35 ? '#12141d' : '#ececf2', 'important');
      }
      busy = false;
    }
    function run() {
      try { fix(); } catch (e) { busy = false; }
      if (window.MutationObserver) mo.takeRecords();   // our own colour changes don't count as news
      parent.postMessage({ jxLive: id, h: Math.ceil(document.body.getBoundingClientRect().height) }, '*');
    }
    function soon() { if (!timer) timer = setTimeout(function () { timer = 0; run(); }, 250); }
    var mo = new MutationObserver(function () { if (!busy) soon(); });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] });
    if (window.ResizeObserver) new ResizeObserver(function () { parent.postMessage({ jxLive: id, h: Math.ceil(document.body.getBoundingClientRect().height) }, '*'); }).observe(document.body);
    addEventListener('load', run);
    run(); setTimeout(run, 400); setTimeout(run, 1500);
  }
  const liveFrames = new Map();
  function live(html) {
    const id = Math.random().toString(36).slice(2), wrap = document.createElement('div'), f = document.createElement('iframe');
    wrap.className = 'live';
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals');
    f.title = 'Interactive reply';
    // color-scheme dark in here too: if the frame and the page inside it disagree, the browser paints the frame white
    f.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="dark"><style>:root{color-scheme:dark}html,body{margin:0}body{padding:2px 1px;font:15.5px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#ececf2;overflow-wrap:anywhere}' +
      'button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;padding:7px 14px;border-radius:9px;border:1px solid #3a4270;background:#232842}button:hover{background:#2d3354}' +
      'input,select,textarea{padding:6px 9px;border-radius:8px;border:1px solid #3a4270;background:#12141d}a{color:#5cc8ff}table{border-collapse:collapse}td,th{border:1px solid #2b3043;padding:4px 8px}</style><body>' +
      html + '<script>(' + frameGuard.toString() + ')(' + JSON.stringify(id) + ')<\/script>';
    liveFrames.set(id, f);
    wrap.append(f);
    return wrap;
  }
  addEventListener('message', e => {
    const d = e.data;
    if (!d || typeof d.jxLive !== 'string') return;
    const f = liveFrames.get(d.jxLive);
    if (!f || e.source !== f.contentWindow) return;   // only the frame we made, and only its own height
    const h = Math.max(24, Math.min(1400, Math.ceil(Number(d.h)) || 0));
    if (f.style.height !== h + 'px') { f.style.height = h + 'px'; toBottom(); }
  });
  function render(target, text) {
    const frag = document.createDocumentFragment();
    text.split(/```[^\n]*\n?/).forEach((part, i) => {
      if (i % 2) {
        const pre = document.createElement('pre'), code = document.createElement('code');
        code.textContent = part.replace(/\n$/, ''); pre.append(code); frag.append(pre); return;
      }
      htmlSplit(part).forEach(seg => { if (seg.html) frag.append(live(seg.text)); else prose(frag, seg.text); });
    });
    target.replaceChildren(frag);
  }
  function prose(frag, part) {
      let ul = null, para = [];
      const flush = () => {
        if (!para.length) return;
        const p = document.createElement('p');
        para.forEach((line, k) => { if (k) p.append(document.createElement('br')); inline(p, line); });
        frag.append(p); para = [];
      };
      part.split('\n').forEach(line => {
        const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line), head = /^#{1,4}\s+(.*)$/.exec(line);
        if (li) {
          flush();
          const kind = /^\s*\d/.test(line) ? 'ol' : 'ul';
          if (!ul || ul.tagName.toLowerCase() !== kind) { ul = document.createElement(kind); frag.append(ul); }
          const item = document.createElement('li'); inline(item, li[1]); ul.append(item);
        } else if (!line.trim()) { flush(); ul = null; }
        else if (head) { flush(); ul = null; const h = document.createElement('h4'); inline(h, head[1]); frag.append(h); }
        else { ul = null; para.push(line); }
      });
      flush();
  }
  // Wrap every word in a span so the answer can fade in word by word.
  function words(root) {
    const spans = [], nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const f = document.createDocumentFragment();
      for (const part of n.nodeValue.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { f.append(part); continue; }
        const s = document.createElement('span'); s.className = 'w'; s.textContent = part; f.append(s); spans.push(s);
      }
      n.replaceWith(f);
    }
    return spans;
  }

  /* ---------- the conversation on screen ---------- */
  const nearBottom = () => thread.scrollHeight - thread.scrollTop - thread.clientHeight < 160;
  function toBottom(force) { if (force || nearBottom()) thread.scrollTop = thread.scrollHeight; }
  function row(role) {
    const el = document.createElement('div'); el.className = 'msg ' + role;
    const bubble = document.createElement('div'); bubble.className = 'bubble';
    if (role === 'ai') { const av = document.createElement('div'); av.className = 'av'; av.innerHTML = SPARK; el.append(av); }
    el.append(bubble); box.append(el); welcome.hidden = true;
    return { el, bubble };
  }
  function addUser(text) { const r = row('user'); r.bubble.textContent = text; toBottom(true); }
  // Simulate the visible chat controls as boxes, using fixed time steps for
  // consistent gravity and collision response on both phones and desktops.
  function gravityStep(parts, width, height, dt, gravity) {
    for (const p of parts) {
      // A damped tilt carries momentum through the drop and settles on landing.
      p.spin += (-22 * p.angle - 5 * p.spin) * dt;
      p.angle = Math.max(-12, Math.min(12, p.angle + p.spin * dt));
      p.vy += gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j], dx = b.x - a.x, dy = b.y - a.y;
          const ox = a.w + b.w - Math.abs(dx), oy = a.h + b.h - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          const horizontal = ox < oy;
          const axis = horizontal ? 'x' : 'y', speed = horizontal ? 'vx' : 'vy';
          const sign = (horizontal ? dx : dy) < 0 ? -1 : 1;
          const share = b.mass / (a.mass + b.mass);
          const depth = sign * Math.min(ox, oy);
          a[axis] -= depth * share;
          b[axis] += depth * (1 - share);
          const closing = (a[speed] - b[speed]) * sign;
          if (closing > 0) {
            const impulse = sign * closing * (closing > 110 ? 1.32 : 1);
            a[speed] -= impulse * share;
            b[speed] += impulse * (1 - share);
            if (closing > 110) {
              const kick = Math.sign(horizontal ? dy : -dx) * Math.min(80, closing * .14);
              a.spin += kick * share;
              b.spin -= kick * (1 - share);
            }
            if (!horizontal) { a.vx *= .94; b.vx *= .94; }
          }
        }
      }
      for (const p of parts) {
        if (p.x < p.w || p.x > width - p.w) {
          p.spin -= p.vx * .25;
          p.vx = (p.x < p.w ? 1 : -1) * Math.abs(p.vx) * .48;
          p.x = Math.max(p.w, Math.min(width - p.w, p.x));
        }
        if (p.y > height - p.h) {
          p.y = height - p.h;
          if (p.vy > 110) p.spin = p.vx * .2 - p.spin * .4;
          if (p.vy > 0) p.vy = p.vy > 110 ? -p.vy * .4 : 0;
          p.vx *= .86;
        }
      }
    }
  }

  let falling = false;
  async function reportFall(button) {
    if (falling) return;
    falling = true;
    const shield = document.createElement('dialog');
    const undo = [];
    const change = (node, property, value) => {
      const previous = node.style[property];
      undo.push(() => { node.style[property] = previous; });
      node.style[property] = value;
    };
    try {
      if (reduced()) {
        const label = button.textContent;
        button.textContent = 'Gravity off';
        await sleep(1000);
        button.textContent = label;
        return;
      }
      const width = innerWidth, height = innerHeight;
      const targets = document.querySelectorAll([
        '.jx-btn', '#newChat', '#chatList > *', '#sideNote', 'header > *',
        '.msg.user .bubble', '.msg.ai .av', '.msg.ai .bubble > div:not(.tools) > *',
        '.tools button', '#composer .box', '#composer .fine', '#messages > .err'
      ].join(','));
      // Sample a different jolt per press, shared by the screen and loose pieces.
      const direction = Math.random() < .5 ? -1 : 1;
      const strength = .75 + Math.random() * .5;
      const frequency = .052 + Math.random() * .025;
      const release = 90 + Math.random() * 90;
      const gravity = 1650 + Math.random() * 500;
      const parts = [];
      const bounds = [thread, list].map(area => [area, area.getBoundingClientRect()]);
      for (const node of targets) {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height || r.right <= 0 || r.left >= width || r.bottom <= 0 || r.top >= height) continue;
        if (bounds.some(([area, clip]) => area.contains(node) && (r.bottom <= clip.top || r.top >= clip.bottom))) {
          change(node, 'visibility', 'hidden');
          continue;
        }
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        // Give long answers room to land without burying all the other pieces.
        const scale = Math.min(1, width * .65 / r.width, height * .23 / r.height, 300 / r.width);
        const w = r.width * scale / 2, h = r.height * scale / 2;
        const vx = (direction * 105 + (Math.random() - .5) * 440) * strength;
        parts.push({node, x, y, startX:x, startY:y, scale, w, h, mass:Math.sqrt(w * h),
          vx, vy:-(35 + Math.random() * 165) * strength,
          angle:0, spin:vx * .35 + (Math.random() - .5) * 85});
      }
      shield.setAttribute('aria-label', 'Falling page prank. Tap or press Escape to restore.');
      shield.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;margin:0;background:transparent;cursor:pointer';
      document.body.append(shield);
      shield.onclick = () => shield.close();
      shield.showModal();
      if (document.hidden) return;
      // Unclip scrolling lists while keeping their children at the same screen coordinates.
      for (const area of [thread, list]) {
        const top = area.scrollTop;
        undo.push(() => { area.scrollTop = top; });
        change(area, 'overflow', 'visible');
        for (const child of area.children) {
          change(child, 'position', 'relative');
          change(child, 'top', -top + 'px');
        }
      }
      // Removing scrollbars can change the column width and wrap text differently.
      for (const p of parts) {
        const r = p.node.getBoundingClientRect();
        p.startX = r.left + r.width / 2;
        p.startY = r.top + r.height / 2;
      }
      for (const p of parts) {
        change(p.node, 'transition', 'none');
        change(p.node, 'translate', '0px');
        change(p.node, 'scale', '1');
        change(p.node, 'rotate', '0deg');
      }
      change(document.body, 'translate', '0px');
      const start = performance.now(), step = 1 / 120;
      let last = start, remaining = 0;
      while (shield.open && width === innerWidth && height === innerHeight && !document.hidden) {
        const now = await new Promise(requestAnimationFrame);
        const elapsed = now - start;
        if (elapsed >= 4100) break;
        // Let the first tremor hit before anything comes loose.
        const shake = strength * Math.max(0, 1 - elapsed / 560) ** 2;
        const phase = elapsed * frequency;
        document.body.style.translate = shake
          ? direction * 10 * shake * Math.sin(phase) + 'px ' + 6 * shake * Math.sin(phase * 1.41) + 'px'
          : '0px';
        if (elapsed < release) { last = now; continue; }
        remaining += Math.min(.05, (now - Math.max(last, start + release)) / 1000);
        last = now;
        while (remaining >= step) { gravityStep(parts, width, height, step, gravity); remaining -= step; }
        const back = Math.min(1, (4100 - elapsed) / 500);
        const amount = back * back * (3 - 2 * back);
        for (const p of parts) {
          const style = p.node.style;
          style.translate = (p.x - p.startX) * amount + 'px ' + (p.y - p.startY) * amount + 'px';
          style.scale = 1 - (1 - p.scale) * Math.min(1, (elapsed - release) / 350) * amount;
          style.rotate = p.angle * amount + 'deg';
        }
      }
    } finally {
      for (const restore of undo.reverse()) restore();
      if (shield.open) shield.close();
      shield.remove();
      falling = false;
    }
  }
  function replyTools(r, text) {
    const tools = document.createElement('div'), b = document.createElement('button');
    tools.className = 'tools'; b.type = 'button'; b.textContent = 'Copy';
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Press Ctrl+C'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    };
    const report = document.createElement('button');
    report.type = 'button';
    report.textContent = '🚩 Report';
    report.title = 'Drop the page with gravity. Tap to restore. No report is sent.';
    report.setAttribute('aria-label', 'Report (gravity prank only, no report sent)');
    report.onclick = () => reportFall(report);
    tools.append(b, report); r.bubble.append(tools);
  }
  async function addAi(text, animate) {
    const r = row('ai'), my = gen, body = document.createElement('div');
    r.bubble.append(body);
    render(body, text);
    if (animate && !reduced() && !document.hidden) {
      const spans = words(body);
      body.querySelectorAll('p,ul,ol,li,pre,h4').forEach(e => e.classList.add('hold'));
      const total = Math.min(8000, Math.max(1000, spans.length * 45)), start = performance.now();
      let shown = 0, cur = null;
      while (my === gen && shown < spans.length && !document.hidden) {
        const upto = Math.min(spans.length, Math.ceil(spans.length * (performance.now() - start) / total));
        for (; shown < upto; shown++) {
          cur?.classList.remove('cur'); cur = spans[shown]; cur.classList.add('on', 'cur');
          for (let e = cur.parentElement; e && e !== body; e = e.parentElement) e.classList.remove('hold');
        }
        toBottom();
        await new Promise(requestAnimationFrame);
      }
      await sleep(350);   // let the last words finish fading in
      if (my !== gen) return;
      if (body.querySelector('iframe')) {   // keep running frames as they are; just take the word spans off
        body.querySelectorAll('span.w').forEach(w => w.replaceWith(w.textContent));
        body.querySelectorAll('.hold').forEach(e => e.classList.remove('hold'));
        body.normalize();
      } else render(body, text);   // swap the word spans for clean text
    }
    if (my !== gen) return;
    replyTools(r, text); toBottom();
  }
  function showThinking() {
    if (thinking) return;
    const r = row('ai');
    r.bubble.innerHTML = '<span class="think" role="status"><span class="dots"><i></i><i></i><i></i></span><span class="txt">Thinking</span></span><span class="wait">This can take a long time. You can leave and come back, your answer will be saved here.</span>';
    thinking = r.el; toBottom(true);
  }
  function hideThinking() { if (thinking) { thinking.remove(); thinking = null; } }
  function note(msg) {
    const p = document.createElement('p'); p.className = 'err'; p.textContent = msg; p.setAttribute('role', 'alert');
    box.append(p); toBottom(true); setTimeout(() => p.remove(), 8000);
  }
  function controls() {
    send.disabled = user ? !input.value.trim() || waiting || sending : false;
    input.placeholder = !user ? 'Log in to chat with Jaxxed AI' : waiting ? 'Jaxxed AI is replying…' : 'Ask Jaxxed AI anything';
    input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }

  /* ---------- past chats ---------- */
  function groupOf(at) {
    const day = 86400000, start = new Date(); start.setHours(0, 0, 0, 0);
    const age = start.getTime() - at;
    return at >= start.getTime() ? 'Today' : age <= day ? 'Yesterday' : age <= 7 * day ? 'Previous 7 days' : 'Older';
  }
  function drawSide() {
    $('sideNote').hidden = !!user;
    $('newChat').disabled = !user;
    list.replaceChildren();
    if (!user) return;
    const items = past.slice();
    if (!items.some(c => c.chat === chat)) items.unshift({ chat, title: 'New chat', at: Date.now(), fresh: true });
    let label = '';
    items.forEach((c, i) => {
      const g = groupOf(c.at);
      if (g !== label) { label = g; const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; list.append(h); }
      const it = document.createElement('div'); it.className = 'item' + (c.chat === chat ? ' active' : '');
      it.style.animationDelay = Math.min(i, 12) * 22 + 'ms';
      const t = document.createElement('button'); t.type = 'button'; t.className = 't'; t.textContent = c.title; t.title = c.title;
      t.onclick = () => openChat(c.chat);
      it.append(t);
      if (c.waiting) { const d = document.createElement('i'); d.className = 'live'; d.title = 'Replying…'; it.append(d); }
      if (!c.fresh) {
        const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.innerHTML = TRASH;
        x.setAttribute('aria-label', 'Delete chat'); x.title = 'Delete chat';
        x.onclick = () => removeChat(c);
        it.append(x);
      }
      list.append(it);
    });
  }
  async function refreshSide() {
    if (!user) { past = []; drawSide(); return; }
    const mine = user;
    try {
      const data = await request('chats', {});
      if (mine !== user) return;
      past = data.chats || [];
    } catch { /* keep the list we have */ }
    drawSide();
  }
  function closeNav() { document.body.classList.remove('nav'); }
  function openChat(id) {
    closeNav();
    if (id === chat) return;
    chat = id; store.set('jxAiChat:' + user.uid, chat); load();
  }
  function startNew() {
    closeNav();
    if (!user) return;
    if (!lastId && !sending) { input.focus(); return; }   // this chat is still empty
    chat = newId(); store.set('jxAiChat:' + user.uid, chat); load(); input.focus();
  }
  async function removeChat(c) {
    if (!confirm('Delete this chat?')) return;
    try {
      await request('remove', { chat: c.chat });
      past = past.filter(p => p.chat !== c.chat);
      if (c.chat === chat) { chat = newId(); store.set('jxAiChat:' + user.uid, chat); load(); } else drawSide();
    } catch (e) { note(e.message); }
  }

  /* ---------- talking to the server ---------- */
  async function request(action, body) {
    const current = firebase.app('inkriot').auth().currentUser;
    if (!current || !user || current.uid !== user.uid) throw Error('Account changed. Please try again.');
    const headers = { 'Content-Type': 'text/plain', Authorization: 'Bearer ' + await current.getIdToken() };
    if (window.jxDeviceId) headers['X-JX-Device'] = window.jxDeviceId;
    const res = await fetch(api + '?action=' + action, { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(16000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(data.error || 'Could not connect.');
    return data;
  }
  async function takeNew(data, animate) {
    let replied = false;
    for (const m of data.messages) {
      if (m.id <= lastId) continue;
      lastId = m.id;
      if (m.role === 'user') addUser(m.text);
      else { hideThinking(); replied = true; await addAi(m.text, animate); }
    }
    waiting = data.waiting;
    if (waiting) showThinking(); else hideThinking();
    controls();
    if (replied) refreshSide();
  }
  let polling = 0;
  async function poll(my) {
    if (polling === my) return;   // already waiting for this chat; that loop keeps going while `waiting` is true
    polling = my;
    const started = Date.now();
    try {
      while (my === gen && waiting) {
        await sleep(document.hidden ? 10000 : Date.now() - started > 90000 ? 4000 : 2000);
        if (my !== gen || !waiting) return;
        try {
          const data = await request('state', { chat, after: lastId });
          if (my !== gen) return;
          await takeNew(data, !document.hidden);
        } catch { /* try again on the next round */ }
      }
    } finally { if (polling === my) polling = 0; }
  }
  // Look for new messages right now (used when the tab comes back, the network returns, and as a slow safety net).
  async function sync() {
    if (!user || sending || !validId(chat)) return;
    const my = gen;
    try {
      const data = await request('state', { chat, after: lastId });
      if (my !== gen) return;
      await takeNew(data, !document.hidden);
      if (waiting) poll(my);
    } catch { /* the next check will try again */ }
  }
  async function load() {
    const my = ++gen;
    box.replaceChildren(); liveFrames.clear(); thinking = null; lastId = 0; waiting = false; sending = false;
    welcome.hidden = false; thread.scrollTop = 0;
    if (!user) { past = []; drawSide(); controls(); return; }
    if (!validId(chat)) {
      chat = store.get('jxAiChat:' + user.uid);
      if (!validId(chat)) { chat = newId(); store.set('jxAiChat:' + user.uid, chat); }
    }
    drawSide(); controls();
    refreshSide();
    try {
      const data = await request('state', { chat, after: 0 });
      if (my !== gen) return;
      await takeNew(data, false);
      toBottom(true);
      if (waiting) poll(my);
    } catch (e) { if (my === gen) note(e.message); }
  }
  async function ask(text) {
    if (!user) { JXAccount.open(); return; }
    text = text.trim();
    if (!text || waiting || sending) return;
    const my = gen;
    sending = true; addUser(text); showThinking(); input.value = ''; controls();
    try {
      const r = await request('ask', { chat, text });
      if (my !== gen) return;
      lastId = Math.max(lastId, r.id); waiting = true; sending = false; controls(); poll(my);
      refreshSide();
    } catch (e) {
      if (my !== gen) return;
      sending = false; hideThinking();
      // The question never went through: take it back off the screen and put it in the box again.
      box.lastElementChild?.classList.contains('user') && box.lastElementChild.remove();
      if (!lastId) welcome.hidden = false;
      input.value = text; note(e.message); controls();
    }
  }

  $('composer').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', controls);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  $('ideas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ask(b.textContent); });
  const resume = () => { if (!document.hidden) { sync(); refreshSide(); } };
  document.addEventListener('visibilitychange', resume);
  addEventListener('focus', resume);
  addEventListener('online', resume);
  // Slow safety net: even if nothing seems to be happening, check for new messages every so often.
  setInterval(() => { if (!document.hidden && user && !sending) { if (!waiting) sync(); refreshSide(); } }, 15000);
  $('newChat').onclick = startNew;
  $('menu').onclick = () => document.body.classList.toggle('nav');
  $('backdrop').onclick = closeNav;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
  $('account').onclick = () => JXAccount.open();
  let started = false;
  JXAccount.onChange(u => {
    const changed = (u && u.uid) !== (user && user.uid);
    const first = !started; started = true;
    user = u;
    $('account').textContent = u?.name || 'Log in';
    $('fine').textContent = u ? 'Replies can take a long time. Jaxxed AI can make mistakes. Don’t share passwords or personal information.'
      : 'Log in to start chatting. Jaxxed AI can make mistakes.';
    if (changed) chat = '';
    if (changed || first) load();   // a name update for the same account must not cancel a message in flight
  });
})();
