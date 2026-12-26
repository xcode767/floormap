// Cloud sync storage for Material Floor Map.
// Keeps the shared inventory JSON in a private Supabase Storage bucket.
// Uses the Supabase secret key server-side only (Vercel env vars); the app
// itself never sees it. GET returns the shared state (empty when none yet);
// POST replaces it, first snapshotting the previous version under backups/.
const BUCKET = 'mfm-data';
const FILE = 'floormap.json';

function sb(path, opts = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  return fetch(`${url}/storage/v1${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${key}`, apikey: key, ...(opts.headers || {}) },
  });
}

module.exports = async (req, res) => {
  // Open by the owner's choice: no passcode. Anyone with the link can read/write.
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
      res.status(500).json({ error: 'sync not configured' });
      return;
    }
    if (req.method === 'GET') {
      const r = await sb(`/object/${BUCKET}/${FILE}`);
      if (!r.ok) {
        // Supabase Storage answers a missing object with 400/404 "not found".
        const txt = await r.text().catch(() => '');
        if (r.status === 404 || /not.?found/i.test(txt)) {
          res.status(200).json({ floors: [], items: [], tombs: [] });
          return;
        }
        res.status(502).json({ error: 'storage read failed' });
        return;
      }
      const data = await r.json();
      res.status(200).json({
        floors: data.floors || [],
        items: data.items || [],
        tombs: data.tombs || [],
        savedAt: data.savedAt || null,
      });
      return;
    }
    if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const payload = {
        floors: Array.isArray(body.floors) ? body.floors : [],
        items: Array.isArray(body.items) ? body.items : [],
        tombs: Array.isArray(body.tombs) ? body.tombs : [],
        savedAt: new Date().toISOString(),
      };
      // Snapshot the previous version (best effort) before overwriting.
      const prev = await sb(`/object/${BUCKET}/${FILE}`);
      if (prev.ok) {
        const prevBuf = Buffer.from(await prev.arrayBuffer());
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        await sb(`/object/${BUCKET}/backups/floormap-${stamp}.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-upsert': 'true' },
          body: prevBuf,
        }).catch(() => {});
      }
      const up = await sb(`/object/${BUCKET}/${FILE}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-upsert': 'true' },
        body: JSON.stringify(payload),
      });
      if (!up.ok) {
        res.status(502).json({ error: 'storage write failed' });
        return;
      }
      res.status(200).json({ ok: true, savedAt: payload.savedAt });
      return;
    }
    res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
};
