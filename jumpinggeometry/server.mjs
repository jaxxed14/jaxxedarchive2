// Jumping Geometry account saves: /api/geometry (routed in functions/_middleware.js).
// One row per account and key in the game-data D1 database (the RNG binding). Key 0 is the highest
// unlocked level; keys 1-21 are the best percent reached on that level. Values only ever go up.
import { accountFor, allowed, denied, deviceFor } from '../moderation/access.mjs';

const TABLE = 'CREATE TABLE IF NOT EXISTS geometry_save (uid TEXT NOT NULL, k INTEGER NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (uid, k))';
const inRange = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;

// Merge what the browser sent into the account, then return everything the account has.
export async function saveProgress(db, uid, sent) {
  await db.prepare(TABLE).run();
  const rows = [];
  if (inRange(sent?.prog, 20)) rows.push([0, sent.prog]);
  for (let level = 1; level <= 21; level++) {
    const percent = sent?.best?.[level];
    if (inRange(percent, 100)) rows.push([level, percent]);
  }
  for (const [k, v] of rows) {
    await db.prepare('INSERT INTO geometry_save(uid,k,v) VALUES(?,?,?) ON CONFLICT(uid,k) DO UPDATE SET v=excluded.v WHERE excluded.v>v')
      .bind(uid, k, v).run();
  }
  const { results } = await db.prepare('SELECT k,v FROM geometry_save WHERE uid=?').bind(uid).all();
  const saved = { prog: 1, best: {} };
  for (const { k, v } of results) {
    if (k === 0) saved.prog = v;
    else saved.best[k] = v;
  }
  return saved;
}

export async function geometry({request, env}) {
  const origin = request.headers.get('Origin');
  if (origin && !allowed.has(origin)) return new Response(null, {status:403});
  const headers = { 'Cache-Control':'no-store', 'Vary':'Origin',
    'Access-Control-Allow-Methods':'POST,OPTIONS', 'Access-Control-Allow-Headers':'Authorization, X-JX-Device' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  const json = (data, status=200) => Response.json(data, {headers, status});
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (!env.RNG || !env.ACCESS) return json({error:'Service unavailable'}, 503);
  if (request.method !== 'POST') return json({error:'Method not allowed'}, 405);
  try {
    const profile = await accountFor(request.headers.get('Authorization') || '');
    if (!profile || !/@players\.inkriot\.example$/i.test(profile.email || '')) return json({error:'Sign in again.'}, 401);
    if (await denied(env.ACCESS, deviceFor(request), profile.uid)) return json({error:'Site access blocked.'}, 403);
    const text = await request.text();
    if (text.length > 2000) return json({error:'Too large'}, 413);
    return json(await saveProgress(env.RNG, profile.uid, JSON.parse(text || '{}')));
  } catch { return json({error:'Could not save right now.'}, 503); }
}
