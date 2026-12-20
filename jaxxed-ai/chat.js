(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = 'https://jaxxedarchive.pages.dev/api/ai';
  const thread = $('thread'), box = $('messages'), input = $('input'), send = $('send'), welcome = $('welcome');
  const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z"/></svg>';
  let user, chat = '', lastId = 0, waiting = false, sending = false, gen = 0, thinking = null;

  const reduced = () => {
    try { if (JSON.parse(localStorage.getItem('jxSettings') || '{}').motion === false) return true; } catch {}
    return matchMedia('(prefers-reduced-motion:reduce)').matches;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} }
  };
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
  function render(target, text) {
    const frag = document.createDocumentFragment();
    const parts = text.split(/```[^\n]*\n?/);
    parts.forEach((part, i) => {
      if (i % 2) {   // inside a code fence (an unfinished fence while typing counts too)
        const pre = document.createElement('pre'), code = document.createElement('code');
        code.textContent = part.replace(/\n$/, ''); pre.append(code); frag.append(pre); return;
      }
      let list = null, para = [];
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
          if (!list || list.tagName.toLowerCase() !== kind) { list = document.createElement(kind); frag.append(list); }
          const item = document.createElement('li'); inline(item, li[1]); list.append(item);
        } else if (!line.trim()) { flush(); list = null; }
        else if (head) { flush(); list = null; const h = document.createElement('h4'); inline(h, head[1]); frag.append(h); }
        else { list = null; para.push(line); }
      });
      flush();
    });
    target.replaceChildren(frag);
  }

  /* ---------- the conversation on screen ---------- */
  const nearBottom = () => thread.scrollHeight - thread.scrollTop - thread.clientHeight < 140;
  function toBottom(force) { if (force || nearBottom()) thread.scrollTop = thread.scrollHeight; }
  function row(role) {
    const el = document.createElement('div'); el.className = 'msg ' + role;
    const bubble = document.createElement('div'); bubble.className = 'bubble';
    if (role === 'ai') { const av = document.createElement('div'); av.className = 'av'; av.innerHTML = SPARK; el.append(av); }
    el.append(bubble); box.append(el); welcome.hidden = true;
    return { el, bubble };
  }
  function addUser(text) { const r = row('user'); r.bubble.textContent = text; toBottom(true); }
  function copyTool(r, text) {
    const tools = document.createElement('div'), b = document.createElement('button');
    tools.className = 'tools'; b.type = 'button'; b.textContent = 'Copy';
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Press Ctrl+C'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    };
    tools.append(b); r.bubble.append(tools);
  }
  async function addAi(text, animate) {
    const r = row('ai'), my = gen;
    const body = document.createElement('div'); r.bubble.append(body);
    if (animate && !reduced() && !document.hidden) {
      // Type the answer out, like it is being written live.
      const total = Math.min(6000, Math.max(900, text.length * 9)), start = performance.now();
      while (my === gen) {
        const n = Math.min(text.length, Math.ceil(text.length * (performance.now() - start) / total));
        render(body, text.slice(0, n)); toBottom();
        if (n >= text.length) break;
        await new Promise(requestAnimationFrame);
      }
    }
    if (my !== gen) return;
    render(body, text); copyTool(r, text); toBottom();
  }
  function showThinking() {
    if (thinking) return;
    const r = row('ai'); r.bubble.innerHTML = '<span class="dots" role="status" aria-label="Thinking"><i></i><i></i><i></i></span>';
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
    for (const m of data.messages) {
      if (m.id <= lastId) continue;
      lastId = m.id;
      if (m.role === 'user') addUser(m.text);
      else { hideThinking(); await addAi(m.text, animate); }
    }
    waiting = data.waiting;
    if (waiting) showThinking(); else hideThinking();
    controls();
  }
  async function poll(my) {
    const started = Date.now();
    while (my === gen && waiting) {
      await sleep(document.hidden ? 10000 : Date.now() - started > 90000 ? 4000 : 2000);
      if (my !== gen || !waiting) return;
      try {
        const data = await request('state', { chat, after: lastId });
        if (my !== gen) return;
        await takeNew(data, true);
      } catch { /* try again on the next round */ }
    }
  }
  async function load() {
    const my = ++gen;
    box.replaceChildren(); thinking = null; lastId = 0; waiting = false; sending = false;
    welcome.hidden = false;
    if (!user) { controls(); return; }
    chat = store.get('jxAiChat:' + user.uid) || '';
    if (!/^[a-z0-9]{6,24}$/.test(chat)) { chat = newId(); store.set('jxAiChat:' + user.uid, chat); controls(); return; }
    controls();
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
    } catch (e) {
      if (my !== gen) return;
      sending = false; hideThinking();
      // The question never went through: take it back off the screen and put it in the box again.
      box.lastElementChild?.classList.contains('user') && box.lastElementChild.remove();
      input.value = text; note(e.message); controls();
    }
  }

  $('composer').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', controls);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  $('ideas').addEventListener('click', e => {
    const b = e.target.closest('button'); if (b) ask(b.textContent);
  });
  $('newChat').onclick = () => {
    if (!user) return;
    chat = newId(); store.set('jxAiChat:' + user.uid, chat);
    gen++; box.replaceChildren(); thinking = null; lastId = 0; waiting = false; sending = false;
    welcome.hidden = false; controls(); input.focus();
  };
  $('account').onclick = () => JXAccount.open();
  JXAccount.onChange(u => {
    user = u;
    $('account').textContent = u?.name || 'Log in';
    $('fine').textContent = u ? 'Jaxxed AI can make mistakes. Don’t share passwords or personal information.'
      : 'Log in to start chatting. Jaxxed AI can make mistakes.';
    load();
  });
})();
