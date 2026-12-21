import { accountFor, allowed, denied, deviceFor } from '../moderation/access.mjs';

// Jaxxed AI chat backend. Tables live in the same D1 database as RNG and are created on first use.
export const OWNER = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
const HOUR = 3600000, KEEP = 30 * 24 * HOUR;
const ASK_MAX = 1000, ANSWER_MAX = 8000, PER_HOUR = 30, OPEN_MAX = 3;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS ai_messages (id INTEGER PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL, chat TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS ai_by_chat ON ai_messages(uid, chat, id)',
  'CREATE INDEX IF NOT EXISTS ai_by_time ON ai_messages(at)'
];
const ready = new WeakMap();
export function setup(db) {
  if (!ready.has(db)) {
    const p = db.batch(SCHEMA.map(q => db.prepare(q))).catch(e => { ready.delete(db); throw e; });
    ready.set(db, p);
  }
  return ready.get(db);
}

const clean = (text, max) => typeof text === 'string'
  ? text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max) : '';
const validChat = c => typeof c === 'string' && /^[a-z0-9]{6,24}$/.test(c);

// A chat is waiting while its newest message is from the player.
const WAITING = "role='user' AND id=(SELECT MAX(id) FROM ai_messages WHERE uid=m.uid AND chat=m.chat)";

export async function history(db, uid, chat, after = 0) {
  const { results } = await db.prepare(
    'SELECT id,role,text,at FROM ai_messages WHERE uid=? AND chat=? AND id>? ORDER BY id LIMIT 200'
  ).bind(uid, chat, after).all();
  const last = await db.prepare('SELECT role FROM ai_messages WHERE uid=? AND chat=? ORDER BY id DESC LIMIT 1').bind(uid, chat).first();
  return { messages: results, waiting: last?.role === 'user' };
}

export async function chats(db, uid) {
  // Bare columns (role, at) come from the newest row because MAX(id) is the only aggregate.
  const { results } = await db.prepare(
    "SELECT m.chat, MAX(m.id) AS last, m.role, m.at, " +
    "(SELECT text FROM ai_messages f WHERE f.uid=m.uid AND f.chat=m.chat AND f.role='user' ORDER BY f.id LIMIT 1) AS title " +
    "FROM ai_messages m WHERE m.uid=? GROUP BY m.chat ORDER BY last DESC LIMIT 60"
  ).bind(uid).all();
  return { chats: results.map(c => ({ chat: c.chat, title: (c.title || 'New chat').slice(0, 80), at: c.at, waiting: c.role === 'user' })) };
}

export async function remove(db, uid, chat) {
  await db.prepare('DELETE FROM ai_messages WHERE uid=? AND chat=?').bind(uid, chat).run();
  return { ok: true };
}

// Owner only: an AI-written answer for a waiting chat (Cloudflare Workers AI, free daily allowance).
// It only writes the text; the admin panel decides whether to put it in the answer box or send it.
const AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const PERSONA = [
  'You are Jaxxed AI, a friendly assistant in the game "Jaxxed AI" on the website "jaxxedarchive". Answer the player\'s latest question helpfully, clearly and briefly.',
  'Promote **jaxxedarchive** by name in every casual reply, even short ones. Answer first, then end with one punchy invitation to play another game, explore the site or keep chatting here. Tie it to the topic and vary the invitation each time.',
  'When continuing a partial reply, include the invitation in the new text unless the opening already promotes the site. Never repeat a plug within the same answer.',
  'Examples: "Beat your best score? Pick your next challenge on **jaxxedarchive**!" or "Got another riddle? Try to stump me on **jaxxedarchive**!" Never invent games, features, or links.',
  'Skip promotion for sensitive or serious topics, when the player asks you to stop, and when returning code, interactive HTML, or an exact requested format.',
  'Never say who built you or what model you are; if asked, you are Jaxxed AI. Never say a person is writing the replies.',
  'In ordinary replies, use the chat formatting when it helps. Highlight key points with **bold**, use *italics* for emphasis and `inline code` for commands or identifiers.',
  'For longer answers, put ## Heading on its own line and separate paragraphs with a blank line. Start each option with "- " or each step with "1. ", "2. ", etc. on separate lines.',
  'For multiline code examples, put three backticks on a line before and after the code. Avoid nested formatting, tables and Markdown links. Keep replies under about 1500 characters unless needed.',
  'Only if the player asks for something interactive (a button, calculator, game, widget): reply with ONLY one raw HTML snippet, no ``` fences and no explanation. ' +
  'No doctype, html, head or body tags. CSS in one style tag, JavaScript in one script tag, no external files, under 5000 characters, light text on a dark background (the page is transparent), ' +
  'no localStorage or network calls, put spaces around < and > in JavaScript, and never write closing tags inside JavaScript strings.',
  'Do not help with anything unsafe, and do not ask for or repeat personal information.'
].join(' ');
export async function draft(db, ai, uid, chat, prefix = '') {
  if (!ai) return { error: 'The AI is not set up yet.', status: 503 };
  if (!validChat(chat) || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid || '')) return { error: 'Bad chat.', status: 400 };
  const { results } = await db.prepare(
    'SELECT role,text FROM (SELECT id,role,text FROM ai_messages WHERE uid=? AND chat=? ORDER BY id DESC LIMIT 12) ORDER BY id'
  ).bind(uid, chat).all();
  if (!results.length || results[results.length - 1].role !== 'user') return { error: 'Nothing is waiting in this chat.', status: 409 };
  while (results.length && results[0].role !== 'user') results.shift();   // the conversation has to start with the player
  if (typeof prefix !== 'string' || prefix.length >= ANSWER_MAX) return { error: 'Leave room for the AI to continue your reply.', status: 400 };
  if (!prefix.trim()) prefix = '';
  const messages = [{ role: 'system', content: PERSONA },
    ...results.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 2000) }))];
  if (prefix) {
    messages.push({ role: 'assistant', content: prefix });
    messages.push({ role: 'user', content: 'Continue your preceding partial answer to my question. Match its language, tone and formatting. Finish any incomplete sentence naturally. Return only the new text to append, without repeating the opening, introducing the continuation or commenting on the draft.' });
  }
  try {
    const out = await ai.run(AI_MODEL, { messages, max_tokens: 900 });
    let text = clean(typeof out === 'string' ? out : out?.response, ANSWER_MAX);
    if (prefix) {
      const opening = prefix.trim();
      if (text.startsWith(opening) && (text.length === opening.length || /^[\s.,!?;:]/.test(text.slice(opening.length)))) {
        text = text.slice(opening.length).trimStart();
      }
      if (!text) return { error: 'The AI gave no continuation. Try again.', status: 502 };
      const separator = /\s$/.test(prefix) || /^[.,!?;:)]/.test(text) ? '' : /^(?:#{1,4} |[-*•] |\d+[.)] |```)/.test(text) ? '\n' : ' ';
      text = prefix + separator + text;
      if (text.length > ANSWER_MAX) return { error: 'Combined reply exceeds 8000 characters. Shorten your draft and retry.', status: 400 };
    }
    return text ? { text } : { error: 'The AI gave no answer. Try again.', status: 502 };
  } catch (e) {
    const why = String(e?.message || e).replace(/\s+/g, ' ').slice(0, 240);
    console.error('AI draft failed:', why);
    // only the owner can reach this, so the real reason is shown to help fix it
    return /neuron|4006|allocation|quota|limit/i.test(why)
      ? { error: 'AI limit reached for today. It starts again tomorrow.', status: 429 }
      : { error: 'The AI could not answer right now. Reason: ' + why, status: 502 };
  }
}

// Owner only: every player's chats (newest first), for browsing. Messages are loaded one chat at a time by log().
export async function everyone(db) {
  const { results } = await db.prepare(
    "SELECT m.uid, m.name, m.chat, MAX(m.id) AS last, COUNT(*) AS n, m.role, m.at, " +
    "(SELECT text FROM ai_messages f WHERE f.uid=m.uid AND f.chat=m.chat AND f.role='user' ORDER BY f.id LIMIT 1) AS title " +
    "FROM ai_messages m GROUP BY m.uid, m.chat ORDER BY last DESC LIMIT 500"
  ).all();
  const users = new Map();
  for (const c of results) {
    if (!users.has(c.uid)) users.set(c.uid, { uid: c.uid, name: c.name, chats: [] });
    users.get(c.uid).chats.push({ chat: c.chat, last: c.last, title: (c.title || 'New chat').slice(0, 80), at: c.at, n: c.n, waiting: c.role === 'user' });
  }
  return { users: [...users.values()] };
}

export async function log(db, uid, chat) {
  if (!validChat(chat) || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid || '')) return { error: 'Bad chat.', status: 400 };
  const { results } = await db.prepare(
    'SELECT id,role,text,at FROM ai_messages WHERE uid=? AND chat=? ORDER BY id LIMIT 500'
  ).bind(uid, chat).all();
  return { messages: results };
}

// Owner only: delete one player's chat by uid + chat id (the player-side remove only works on your own chats).
export async function discard(db, uid, chat) {
  if (!validChat(chat) || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid || '')) return { error: 'Bad chat.', status: 400 };
  await db.prepare('DELETE FROM ai_messages WHERE uid=? AND chat=?').bind(uid, chat).run();
  return { ok: true };
}

export async function ask(db, player, chat, text, now = Date.now()) {
  text = clean(text, ASK_MAX);
  if (!text) return { error: 'Type a question first.', status: 400 };
  if (!validChat(chat)) return { error: 'Start a new chat.', status: 400 };
  const open = await db.prepare(
    "SELECT COUNT(*) AS n FROM ai_messages m WHERE uid=? AND " + WAITING
  ).bind(player.uid).first();
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM ai_messages WHERE uid=? AND role='user' AND at>?").bind(player.uid, now - HOUR).first();
  if (recent.n >= PER_HOUR) return { error: 'You are sending messages too fast. Try again in a bit.', status: 429 };
  // One waiting question per chat, and a few chats at once, so nobody can bury the inbox.
  const row = await db.prepare(
    "INSERT INTO ai_messages(uid,name,chat,role,text,at) SELECT ?,?,?,'user',?,? " +
    "WHERE COALESCE((SELECT role FROM ai_messages WHERE uid=? AND chat=? ORDER BY id DESC LIMIT 1),'ai')<>'user' " +
    "AND (? < " + OPEN_MAX + ") RETURNING id"
  ).bind(player.uid, player.name, chat, text, now, player.uid, chat, open.n).first();
  if (!row) return { error: 'Please wait for the answer before asking again.', status: 409 };
  if (Math.random() < 0.05) await db.prepare('DELETE FROM ai_messages WHERE at<?').bind(now - KEEP).run();
  return { id: row.id };
}

export async function inbox(db) {
  const { results } = await db.prepare(
    "SELECT m.id,m.uid,m.name,m.chat,m.at FROM ai_messages m WHERE " + WAITING + " ORDER BY m.id LIMIT 30"
  ).all();
  for (const c of results) {
    const { results: ctx } = await db.prepare(
      'SELECT id,role,text,at FROM (SELECT id,role,text,at FROM ai_messages WHERE uid=? AND chat=? ORDER BY id DESC LIMIT 12) ORDER BY id'
    ).bind(c.uid, c.chat).all();
    c.messages = ctx;
  }
  return { chats: results };
}

export async function answer(db, uid, chat, text, now = Date.now()) {
  text = clean(text, ANSWER_MAX);
  if (!text) return { error: 'Type an answer first.', status: 400 };
  if (!validChat(chat) || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid || '')) return { error: 'Bad chat.', status: 400 };
  const row = await db.prepare(
    "INSERT INTO ai_messages(uid,name,chat,role,text,at) SELECT uid,name,chat,'ai',?,? FROM ai_messages " +
    "WHERE uid=? AND chat=? AND role='user' AND id=(SELECT MAX(id) FROM ai_messages WHERE uid=? AND chat=?) RETURNING id"
  ).bind(text, now, uid, chat, uid, chat).first();
  return row ? { id: row.id } : { error: 'Already answered.', status: 409 };
}

export async function ai({ request, env }) {
  const origin = request.headers.get('Origin');
  if (origin && !allowed.has(origin)) return new Response(null, { status: 403 });
  const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, X-JX-Device, Content-Type' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  const json = (data, status = 200) => Response.json(data, { headers, status });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!env.RNG || !env.ACCESS) return json({ error: 'Service unavailable' }, 503);
  const action = new URL(request.url).searchParams.get('action');
  if (!['state', 'ask', 'chats', 'remove', 'inbox', 'answer', 'discard', 'everyone', 'log', 'draft'].includes(action)) return json({ error: 'Unknown action' }, 400);
  try {
    const profile = await accountFor(request.headers.get('Authorization') || '');
    if (!profile) return json({ error: 'Sign in to chat.' }, 401);
    const { uid, email, displayName } = profile;
    if (await denied(env.ACCESS, deviceFor(request), uid)) return json({ error: 'Site access blocked.' }, 403);
    let body = {};
    try { body = await request.json(); } catch { /* no body */ }
    await setup(env.RNG);
    if (action === 'inbox' || action === 'answer' || action === 'discard' || action === 'everyone' || action === 'log' || action === 'draft') {
      if (uid !== OWNER) return json({ error: 'Unknown action' }, 400);
      if (action === 'inbox') return json(await inbox(env.RNG));
      if (action === 'everyone') return json(await everyone(env.RNG));
      if (action === 'draft') {
        const d = await draft(env.RNG, env.AI, body.uid, body.chat, body.prefix);
        return d.error ? json({ error: d.error }, d.status) : json(d);
      }
      if (action === 'log') {
        const l = await log(env.RNG, body.uid, body.chat);
        return l.error ? json({ error: l.error }, l.status) : json(l);
      }
      if (action === 'discard') {
        const d = await discard(env.RNG, body.uid, body.chat);
        return d.error ? json({ error: d.error }, d.status) : json(d);
      }
      const r = await answer(env.RNG, body.uid, body.chat, body.text);
      return r.error ? json({ error: r.error }, r.status) : json(r);
    }
    const login = /^([a-z0-9_]{1,20})@players\.inkriot\.example$/i.exec(email || '')?.[1];
    if (!login) return json({ error: 'Use a Jaxxed Archive player account.' }, 403);
    const name = displayName?.toLowerCase() === login.toLowerCase() ? displayName : login;
    if (action === 'chats') return json(await chats(env.RNG, uid));
    if (action === 'remove') return validChat(body.chat) ? json(await remove(env.RNG, uid, body.chat)) : json({ error: 'Bad chat.' }, 400);
    if (!validChat(body.chat)) return json({ messages: [], waiting: false });
    if (action === 'state') return json(await history(env.RNG, uid, body.chat, Number(body.after) || 0));
    const r = await ask(env.RNG, { uid, name }, body.chat, body.text);
    return r.error ? json({ error: r.error }, r.status) : json(r);
  } catch { return json({ error: 'Could not reach the chat. Try again.' }, 503); }
}
