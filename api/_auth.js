// Shared passcode login. Files starting with "_" are not public routes on Vercel.
// Env vars: APP_PASSCODE (required, 8+ characters). Changing it signs every phone out.
const crypto = require('crypto');

const COOKIE = 'mfm_session';
const DAYS = 90;
const MIN_LENGTH = 8;

const passcode = () => String(process.env.APP_PASSCODE || '');
const configured = () => passcode().length >= MIN_LENGTH;

// The signing key depends on the passcode and on a server secret, so a session
// can't be forged and stops working when the passcode changes.
function sign(text) {
  const key = crypto.createHash('sha256')
    .update('mfm-session|' + passcode() + '|' + (process.env.SUPABASE_SECRET_KEY || '')).digest();
  return crypto.createHmac('sha256', key).update(text).digest('hex');
}
function same(a, b) {
  const h = s => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
function sessionCookie() {
  const exp = String(Date.now() + DAYS * 86400000);
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
}
const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

function signedIn(req) {
  if (!configured()) return false;
  const m = String((req.headers && req.headers.cookie) || '').match(/(?:^|;\s*)mfm_session=(\d+)\.([0-9a-f]{64})(?:;|$)/);
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}
// Returns true when the request may go on; otherwise it has already been answered.
function requireLogin(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) { res.status(503).json({ error: { code: 'NO_PASSCODE', message: 'APP_PASSCODE is not set' } }); return false; }
  if (!signedIn(req)) { res.status(401).json({ error: { code: 'LOGIN', message: 'Login required' } }); return false; }
  return true;
}

module.exports = { passcode, configured, same, sessionCookie, clearCookie, signedIn, requireLogin };
