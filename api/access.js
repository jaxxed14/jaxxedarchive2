const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { getAuth } = require('firebase-admin/auth');
const { createHmac } = require('node:crypto');
const { isIP } = require('node:net');

const OWNER = 'NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
const origins = new Set(['jaxxedarchive.com', 'www.jaxxedarchive.com', 'jaxxed.cc',
  'www.jaxxed.cc', 'jaxxedarchive.pages.dev', 'jaxxedarchive.vercel.app',
  'jaxxedarchive.hostless.site'].map(host => 'https://' + host));
const month = 30 * 86400000;

function services() {
  const app = getApps()[0] || initializeApp({
    credential: cert(JSON.parse(process.env.JX_FIREBASE_JSON)),
    databaseURL: 'https://jaxxedarchive-default-rtdb.firebaseio.com'
  });
  const db = getDatabase(app);
  return {
    verify: token => getAuth(app).verifyIdToken(token, true),
    read: async path => (await db.ref(path).get()).val(),
    update: changes => db.ref().update(changes)
  };
}

function handler(connect) {
  return async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Origin');
    if (origin) {
      if (!origins.has(origin)) return res.status(400).end();
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization');
      res.setHeader('Access-Control-Expose-Headers', 'X-JX-Access');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).end();
    const key = process.env.JX_IP_KEY;
    if (!key || key.length < 32 || !process.env.JX_FIREBASE_JSON) return res.status(503).end();
    try {
      const { verify, read, update } = connect();
      const target = req.query.status;
      let uid;
      if (req.headers.authorization) {
        const token = /^Bearer (\S+)$/.exec(req.headers.authorization);
        if (!token) return res.status(401).end();
        try { uid = (await verify(token[1])).uid; }
        catch { return res.status(401).end(); }
        if (!/^[\w-]{1,128}$/.test(uid)) return res.status(400).end();
      }
      const now = Date.now();
      if (target !== undefined) {
        if (uid !== OWNER || typeof target !== 'string' || !/^[\w-]{1,128}$/.test(target)) return res.status(401).end();
        const [seen, ban] = await Promise.all([read('siteAccess/seen/' + target), read('bans/' + target)]);
        return res.status(200).json({ linked: !!seen && seen >= (ban || now) - month });
      }

      let ip = req.headers['x-vercel-forwarded-for'];
      if (req.headers['x-jx-ip']) {
        if (!process.env.JX_EDGE_KEY || req.headers['x-jx-key'] !== process.env.JX_EDGE_KEY) return res.status(401).end();
        ip = req.headers['x-jx-ip'];
      }
      if (!isIP(ip)) return res.status(400).end();
      if (isIP(ip) === 6) ip = new URL('http://[' + ip + ']').hostname;
      const hash = createHmac('sha256', key).update(ip).digest('hex');
      const path = 'siteAccess/networks/' + hash;
      const visits = await read(path) || {};
      const changes = {};
      // Only link a verified sign-in. Guest visits never extend a link.
      if (uid && uid !== OWNER && (!visits[uid] || now - visits[uid] > 3600000)) {
        visits[uid] = now;
        changes[path + '/' + uid] = now;
        changes['siteAccess/seen/' + uid] = now;
      }
      const bans = Object.keys(visits).length ? await read('bans') || {} : {};
      // A ban freezes links active when it started. Removing bans/<uid>
      // releases every address at once, even if another account now uses it.
      const denied = Object.entries(visits).some(([id, seen]) =>
        id !== OWNER && bans[id] && seen >= Number(bans[id]) - month);
      if (Object.keys(changes).length) await update(changes);
      res.setHeader('X-JX-Access', '1');
      return res.status(denied ? 403 : 204).end();
    } catch {
      return res.status(503).end();
    }
  };
}

module.exports = handler(services);
module.exports.handler = handler;
