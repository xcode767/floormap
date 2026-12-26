// POST {passcode} signs a phone in, DELETE signs it out, GET tells the app where it stands.
const auth = require('./_auth');

// Slows guessing. Kept in memory per server instance, so the passcode itself must be long.
const WINDOW = 15 * 60 * 1000, MAX_TRIES = 10;
const tries = new Map();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') { res.status(200).json({ configured: auth.configured(), signedIn: auth.signedIn(req) }); return; }
  if (req.method === 'DELETE') { res.setHeader('Set-Cookie', auth.clearCookie()); res.status(200).json({ ok: true }); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: { message: 'method not allowed' } }); return; }
  if (!auth.configured()) { res.status(503).json({ error: { code: 'NO_PASSCODE' } }); return; }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  for (const [k, v] of tries) if (now - v.at > WINDOW) tries.delete(k);
  const rec = tries.get(ip) || { n: 0, at: now };
  if (rec.n >= MAX_TRIES) { res.status(429).json({ error: { code: 'TOO_MANY' } }); return; }

  let body = {};
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch (e) { /* bad JSON = wrong passcode */ }
  if (typeof body.passcode !== 'string' || !auth.same(body.passcode, auth.passcode())) {
    tries.set(ip, { n: rec.n + 1, at: rec.at });
    await new Promise(r => setTimeout(r, 700));
    res.status(401).json({ error: { code: 'WRONG' } });
    return;
  }
  tries.delete(ip);
  res.setHeader('Set-Cookie', auth.sessionCookie());
  res.status(200).json({ ok: true });
};
