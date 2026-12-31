import { accountFor, active, allowed, denied, deviceFor } from '../moderation/access.mjs';

export const HOUR = 3600000;
export const OWNER = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
// Upgrades unlock by total rolls (the list players see is in game.js). Only these two matter here.
export const AUTO_ROLLS = 25, HISTORY_ROLLS = 15;
const autoEvery = uid => uid === OWNER ? HOUR : 5 * HOUR;
const ready = new WeakSet();
export async function setup(db) {
  if (ready.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS rng_auto (uid TEXT PRIMARY KEY, enabled INTEGER NOT NULL, since INTEGER NOT NULL)').run();
  ready.add(db);
}

// There is no background timer: whenever anyone loads RNG, the rolls that have come due since are added,
// each stamped with the time it was due. An auto roll shares the normal hourly cooldown.
export async function autoRoll(db, now = Date.now(), banned = async () => false, only = null) {
  const { results: due } = await db.prepare(
    'SELECT p.uid,p.name,p.last_at,a.since FROM rng_auto a JOIN rng_players p ON p.uid=a.uid WHERE a.enabled=1 ' +
    'AND MAX(p.last_at+CASE WHEN p.uid=? THEN ? ELSE ? END,a.since)<=? AND (? IS NULL OR p.uid=?) ORDER BY p.last_at LIMIT 10'
  ).bind(OWNER,HOUR,5*HOUR,now,only,only).all();
  for (const p of due) {
    if (await banned(p.uid)) {
      await db.prepare('UPDATE rng_auto SET enabled=0 WHERE uid=?').bind(p.uid).run();
      continue;
    }
    const every = autoEvery(p.uid), first = Math.max(p.last_at + every, p.since);
    const missed = Math.floor((now - first) / every) + 1, count = Math.min(200, missed);
    const rolls = Array.from({length:count}, (_,i) => [draw(), first + (missed - count + i) * every]);
    // Does nothing if another request got there first.
    await db.prepare("INSERT INTO rng_scores(uid,name,value,at) SELECT ?,?,json_extract(j.value,'$[0]'),json_extract(j.value,'$[1]') " +
      'FROM json_each(?) j WHERE (SELECT last_at FROM rng_players WHERE uid=?)=?')
      .bind(p.uid,p.name,JSON.stringify(rolls),p.uid,p.last_at).run();
  }
}

export async function setAuto(db, uid, on, now = Date.now()) {
  const rolls = await db.prepare('SELECT rolls FROM rng_players WHERE uid=?').bind(uid).first('rolls');
  if (on && uid !== OWNER && !(rolls >= AUTO_ROLLS)) return false;
  await db.prepare('INSERT INTO rng_auto(uid,enabled,since) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET ' +
    'enabled=excluded.enabled,since=excluded.since').bind(uid,on?1:0,now).run();
  return true;
}
// One entry per player: the Highest board ranks each player's biggest roll and the Lowest board their smallest,
// so a later, worse roll never pushes you down.
const championSQL = 'SELECT uid FROM rng_players ORDER BY length(best) DESC,best DESC,last_at,uid LIMIT 1';

// Reject incomplete groups of bytes, so every digit is equally likely.
export function draw(fill = bytes => crypto.getRandomValues(bytes)) {
  const bytes = new Uint8Array(128);
  let index = bytes.length;
  function below(n) {
    for (;;) {
      if (index === bytes.length) { fill(bytes); index = 0; }
      const b = bytes[index++];
      if (b < 256 - 256 % n) return b % n;
    }
  }
  let str = String(1 + below(9));
  while (str.length < 100 && below(5) < 2) str += below(10);
  return str + '.' + below(10) + below(10) + below(10);
}

export async function board(db, sort) {
  const top = await db.prepare(championSQL).first();
  if (sort === 'crown') return {champion:top?.uid || null};
  const order = sort === 'low' ? 'length(low),low,last_at,uid' : 'length(best) DESC,best DESC,last_at,uid';
  const col = sort === 'low' ? 'low' : 'best';
  const sql = sort === 'recent'
    ? 'SELECT uid,name,value,at FROM rng_scores ORDER BY at DESC,id DESC LIMIT 25'
    : sort === 'rolls'
    ? 'SELECT uid,name,rolls FROM rng_players ORDER BY rolls DESC,last_at,uid LIMIT 100'
    : 'SELECT uid,name,rolls,' + col + ' AS value,(SELECT MIN(at) FROM rng_scores s WHERE s.uid=p.uid AND s.value=p.' + col + ') AS at FROM rng_players p ORDER BY ' + order + ' LIMIT 100';
  const { results } = await db.prepare(sql).all();
  return {champion:top?.uid || null, rows:results};
}

export async function playerState(db, player, roll, now = Date.now()) {
  let accepted = false;
  if (roll) {
    // One conditional write, including the trigger. Simultaneous tabs cannot
    // both win the same hour. No client score or clock enters this statement.
    const row = await db.prepare(
      'INSERT INTO rng_scores(uid,name,value,at) SELECT ?,?,?,? WHERE NOT EXISTS ' +
      '(SELECT 1 FROM rng_players WHERE uid=? AND last_at>?) RETURNING value'
    ).bind(player.uid,player.name,draw(),now,player.uid,now-HOUR).first();
    accepted = !!row;
  }
  const state = await db.prepare('SELECT rolls,last_at,last_value,best,low FROM rng_players WHERE uid=?').bind(player.uid).first();
  const rolls = state?.rolls || 0;
  const { results: recent } = await db.prepare('SELECT value,at FROM rng_scores WHERE uid=? ORDER BY id DESC LIMIT ?')
    .bind(player.uid, rolls >= HISTORY_ROLLS ? 25 : 10).all();
  const stats = rolls ? await db.prepare("SELECT MIN(at) AS since,AVG(instr(value,'.')-1) AS digits," +
    "SUM(instr(value,'.')>7) AS millions FROM rng_scores WHERE uid=?").bind(player.uid).first() : null;
  await setup(db);
  const auto = await db.prepare('SELECT enabled,since FROM rng_auto WHERE uid=?').bind(player.uid).first();
  const autoNext = auto?.enabled && state ? Math.max(state.last_at + autoEvery(player.uid), auto.since) : 0;
  return {now,accepted,rolls,stats,auto:!!auto?.enabled,autoNext,autoHours:autoEvery(player.uid)/HOUR,latest:state?.last_value||null,best:state?.best||null,
    low:state?.low||null,next:state ? state.last_at+HOUR : 0,recent};
}

export async function rng({request,env}) {
  const origin = request.headers.get('Origin');
  if (origin && !allowed.has(origin)) return new Response(null,{status:403});
  const headers = { 'Cache-Control':'no-store', 'Vary':'Origin',
    'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization, X-JX-Device' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  const json = (data,status=200) => Response.json(data,{headers,status});
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (!env.RNG || !env.ACCESS) return json({error:'Service unavailable'},503);
  const params = new URL(request.url).searchParams;
  const banned = uid => active(uid, Date.now());
  try {
    await setup(env.RNG);
    if (request.method === 'GET') {
      // A problem with someone's auto roll must not take the leaderboard down.
      try { await autoRoll(env.RNG,Date.now(),banned); } catch {}
      return json(await board(env.RNG,params.get('board')));
    }
    if (request.method !== 'POST') return json({error:'Method not allowed'},405);
    const action = params.get('action');
    if (!['roll','state','auto'].includes(action)) return json({error:'Unknown action'},400);
    const profile = await accountFor(request.headers.get('Authorization') || '');
    if (!profile) return json({error:'Sign in again to play.'},401);
    const {uid,email,displayName} = profile;
    if (await denied(env.ACCESS,deviceFor(request),uid)) return json({error:'Site access blocked.'},403);
    // Accept the verified account username, never a client-provided leaderboard name.
    const login = /^([a-z0-9_]{1,20})@players\.inkriot\.example$/i.exec(email||'')?.[1];
    if (!login) return json({error:'Use a Jaxxed Archive player account.'},403);
    const name = displayName?.toLowerCase() === login.toLowerCase() ? displayName : login;
    // The owner's auto roll starts switched on.
    if (uid === OWNER) await env.RNG.prepare('INSERT OR IGNORE INTO rng_auto(uid,enabled,since) VALUES(?,1,?)').bind(uid,Date.now()).run();
    if (action === 'auto' && !await setAuto(env.RNG,uid,params.get('on') === '1'))
      return json({error:'Auto roll unlocks at ' + AUTO_ROLLS + ' rolls.'},403);
    const count = () => env.RNG.prepare('SELECT rolls FROM rng_players WHERE uid=?').bind(uid).first('rolls');
    const before = await count() || 0;
    await autoRoll(env.RNG,Date.now(),banned,uid);
    const autoRolled = (await count() || 0) - before;
    return json({...await playerState(env.RNG,{uid,name},action === 'roll'),autoRolled});
  } catch { return json({error:'Could not reach the game server. Check your last roll before retrying.'},503); }
}
