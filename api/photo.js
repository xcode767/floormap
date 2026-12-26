// Photos are stored one file each, named by the SHA-256 of their content, so the
// shared inventory file stays small (Vercel limits one request to about 4.5 MB).
const crypto = require('crypto');
const BUCKET = 'mfm-data';

module.exports = async (req, res) => {
  // Open by the owner's choice: no passcode. Anyone with the link can read/write.
  res.setHeader('Cache-Control', 'no-store');
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) { res.status(500).json({ error: 'sync not configured' }); return; }
  const id = String((req.query && req.query.id) || '');
  if (!/^[0-9a-f]{64}$/.test(id)) { res.status(400).json({ error: 'bad id' }); return; }
  const target = `${url}/storage/v1/object/${BUCKET}/photos/${id}.txt`;
  const headers = { Authorization: `Bearer ${key}`, apikey: key };
  try {
    if (req.method === 'GET') {
      const r = await fetch(target, { headers });
      const text = await r.text();
      if (!r.ok) { res.status(r.status === 404 || /not.?found/i.test(text) ? 404 : 502).json({ error: 'photo read failed' }); return; }
      res.status(200); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.send(text);
      return;
    }
    if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      if (!body.subarray(0, 11).equals(Buffer.from('data:image/')) || crypto.createHash('sha256').update(body).digest('hex') !== id) {
        res.status(400).json({ error: 'bad photo' }); return;
      }
      const r = await fetch(target, { method: 'POST', headers: { ...headers, 'Content-Type': 'text/plain', 'x-upsert': 'true' }, body });
      if (!r.ok) { res.status(502).json({ error: 'photo write failed' }); return; }
      res.status(200).json({ ok: true });
      return;
    }
    res.status(405).json({ error: 'method not allowed' });
  } catch (e) { res.status(502).json({ error: 'photo storage unreachable' }); }
};
