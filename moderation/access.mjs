const owner = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
export const allowed = new Set(['jaxxedarchive.com', 'www.jaxxedarchive.com', 'jaxxed.cc',
  'www.jaxxed.cc', 'jaxxedarchive.pages.dev', 'jaxxedarchive.vercel.app',
  'jaxxedarchive.hostless.site'].map(h => 'https://' + h));
const valid = id => /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const month = 30 * 86400000;
const utf8 = new TextEncoder();

// Only a per-origin browser token can select a device. Never fall back to an address.
export function deviceFor(request) {
  const cookie = /(?:^|;\s*)__Host-jxDevice=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('Cookie') || '');
  const key = cookie?.[1] || request.headers.get('X-JX-Device');
  return /^[a-f0-9]{64}$/.test(key || '') ? key : null;
}

async function deviceKey(device, db) {
  const salt = await db.prepare('SELECT salt FROM settings WHERE id=1').first('salt');
  if (!salt) throw Error('Missing configuration');
  const key = await crypto.subtle.importKey('raw', utf8.encode(salt),
    { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
  const hash = await crypto.subtle.sign('HMAC',key,utf8.encode(device));
  // The existing D1 column stores opaque keys. Legacy address hashes never have this prefix.
  return 'device:' + btoa(String.fromCharCode(...new Uint8Array(hash)));
}

export async function accountFor(header) {
  if (!header.startsWith('Bearer ')) return null;
  const idToken = header.slice(7);
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyC7_n5f5x1a1bz8Cko_3E7nzhX4sBp362w', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({idToken}),
    redirect:'manual', signal:AbortSignal.timeout(6000)
  });
  if (!r.ok) return null;
  const u = (await r.json()).users[0];
  const claims = JSON.parse(atob(idToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  return claims.aud === 'jaxxedarchive' && claims.iss === 'https://securetoken.google.com/jaxxedarchive'
    && claims.sub === u.localId && valid(u.localId) && !u.disabled
    && !(claims.auth_time < Number(u.validSince)) ? { uid:u.localId, created:Number(u.createdAt), email:u.email, displayName:u.displayName } : null;
}

export async function active(uid, seen) {
  const r = await fetch('https://jaxxedarchive-default-rtdb.firebaseio.com/bans/' + uid + '.json',
    { headers:{'Cache-Control':'no-cache'}, redirect:'manual', signal:AbortSignal.timeout(5000) });
  if (!r.ok) throw Error('Ban check unavailable');
  const ban = await r.json();
  return !!ban && seen >= Number(ban) - month;
}

export async function denied(db, device, uid, detail, created) {
  const key = device ? await deviceKey(device,db) : null;
  const {results} = key ? await db.prepare('SELECT uid,seen FROM visits WHERE network=? ORDER BY seen DESC').bind(key).all() : {results:[]};
  const now = Date.now();
  if (uid && uid !== owner) {
    const row = results.find(r => r.uid === uid);
    if (!row || now - row.seen > 3600000) {
      if (Number.isSafeInteger(created) && created > 0) {
        try {
          await db.prepare('INSERT OR IGNORE INTO review_accounts(uid,created) VALUES(?,?)').bind(uid,created).run();
        } catch { /* Review data must never prevent a ban check. */ }
      }
      if (key) await db.prepare('INSERT INTO visits(network,uid,seen) VALUES (?,?,?) ON CONFLICT(network,uid) DO UPDATE SET seen=excluded.seen')
        .bind(key,uid,now).run();
      if (row) row.seen = now;
      else results.unshift({uid,seen:now});
    }
  }
  if (uid) results.sort((a,b) => Number(b.uid === uid) - Number(a.uid === uid));
  for (let i=0; i<results.length; i+=5) {
    const checks = await Promise.all(results.slice(i,i+5).map(r => active(r.uid,r.seen)));
    const index = checks.findIndex(Boolean);
    if (index >= 0) {
      if (detail) {
        try {
          const id = results[i+index].uid;
          const res = await fetch('https://jaxxedarchive-default-rtdb.firebaseio.com/banReasons/' + id + '.json',
            {headers:{'Cache-Control':'no-cache'},redirect:'manual',signal:AbortSignal.timeout(2500)});
          const value = res.ok && await res.json();
          if (typeof value === 'string') detail.reason = value;
        } catch { /* A missing explanation must never lift a ban. */ }
      }
      return true;
    }
  }
  return false;
}

const page = reason => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="30">
<title>You are banned</title><body style="background:#101115;color:white;text-align:center;padding:15vh 5%;font:16px/1.6 system-ui">
<h1>You are banned</h1><p>Access to Jaxxed Archive is blocked on this browser.</p>
${reason ? '<p style="overflow-wrap:anywhere"><strong>Reason: </strong>' + reason.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') + '</p>' : ''}
<p>This page checks again every 30 seconds.</p><a style="color:#add8ff" href="/">Check now</a></body></html>`;

export async function access({request,env,next}) {
  const url = new URL(request.url);
  const api = url.pathname === '/api/access';
  const db = env.ACCESS;
  if (!api && (!db || /\.(?:png|jpe?g|webp|gif|ico|woff2?|mp[34]|ogg|css|svg|wav)$/i.test(url.pathname))) return next();
  const headers = {'Cache-Control':'private, no-store', Vary:'Origin'};
  const reply = (status,body=null) => new Response(body,{status,headers});
  try {
    let uid, created;
    if (api) {
      const origin = request.headers.get('Origin');
      if (origin && !allowed.has(origin)) return reply(400);
      if (origin) headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Authorization, X-JX-Device';
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
      headers['Access-Control-Expose-Headers'] = 'X-JX-Access';
      if (request.method === 'OPTIONS') return reply(204);
      if (request.method !== 'POST') return reply(405);
      if (!db) return reply(503);
      const auth = request.headers.get('Authorization');
      if (auth) {
        const user = await accountFor(auth);
        uid = user?.uid;
        created = user?.created;
        if (!uid) return reply(401);
      }
      if (url.searchParams.has('review')) {
        if (uid !== owner) return reply(403);
        const body = await request.json();
        if (body.dismiss) {
          const {original,candidate,stamp} = body.dismiss;
          if (!original || !candidate || !valid(original) || !valid(candidate) || !Number.isSafeInteger(stamp)) return reply(400);
          await db.prepare('INSERT OR IGNORE INTO review_dismissals VALUES(?,?,?)').bind(original,candidate,stamp).run();
          return Response.json({ok:true},{headers});
        }
        const bans = body.bans;
        if (!bans || typeof bans !== 'object' || Object.entries(bans).some(([k,t])=>!valid(k)||!Number.isSafeInteger(t))) return reply(400);
        // Return only account pairs, never browser keys. Only device-prefixed links qualify.
        const pairs = await db.prepare(`
          WITH banned AS (SELECT key AS original, value AS stamp FROM json_each(?)),
          links AS (
            SELECT b.original,b.stamp,v.network,v.uid candidate,v.seen
            FROM banned b JOIN visits old ON old.uid=b.original
            JOIN visits v ON old.network=v.network AND v.uid!=old.uid
            WHERE old.network LIKE 'device:%' AND old.seen>=b.stamp-2592000000 AND v.seen>=b.stamp
          )
          SELECT original,stamp,candidate,MAX(seen) seen,MAX(changes) changes FROM (
            SELECT *,SUM(CASE WHEN seen<=stamp+3600000 THEN 1 ELSE 0 END)
              OVER (PARTITION BY original,network) changes FROM links
          ) GROUP BY original,stamp,candidate`).bind(JSON.stringify(bans)).all();
        const createdRows = await db.prepare('SELECT uid,created FROM review_accounts WHERE created>=?').bind(Math.min(Date.now(),...Object.values(bans))).all();
        const dismissed = await db.prepare('SELECT original,candidate,stamp FROM review_dismissals').all();
        return Response.json({pairs:pairs.results,created:createdRows.results,dismissed:dismissed.results},{headers});
      }
      if (url.searchParams.has('status')) {
        const target = url.searchParams.get('status');
        if (uid !== owner || !valid(target)) return reply(401);
        const seen = await db.prepare("SELECT MAX(seen) AS seen FROM visits WHERE uid=? AND network LIKE 'device:%'").bind(target).first('seen');
        const linked = !!seen && (seen >= Date.now()-month || await active(target,seen));
        return Response.json({linked},{headers});
      }
    }
    const detail = {};
    const device = deviceFor(request);
    if (!api && !device) return next();
    const blocked = await denied(db,device,uid,detail,created);
    if (api) {
      headers['X-JX-Access'] = '1';
      detail.scope = 'device';
      return blocked ? Response.json(detail,{status:403,headers}) : reply(204);
    }
    if (!blocked) return next();
    headers['Content-Type'] = 'text/html; charset=utf-8';
    return reply(403,page(detail.reason));
  } catch (err) {
    console.error('Site access check unavailable',err.name);
    return reply(503,'Access check unavailable. Try again shortly.');
  }
}
