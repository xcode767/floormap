// Material Floor Map — Gemini middleman (Vercel serverless function).
// Holds the Gemini API key as a Vercel environment variable (GEMINI_API_KEY)
// so phones never need the key typed in. Forwards the request body to Google
// and passes the reply straight back.
const { requireLogin } = require('./_auth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: 'POST only' } });
    return;
  }
  if (!requireLogin(req, res)) return;
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    res.status(500).json({ error: { message: 'Server key is not configured' } });
    return;
  }
  const model = String((req.query && req.query.model) || 'gemini-3.8-flash').replace(/[^a-zA-Z0-9.\-]/g, '');
  let body = req.body;
  if (body == null) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof body !== 'string') body = JSON.stringify(body);
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body,
    });
    const text = await r.text();
    res.status(r.status);
    res.setHeader('Content-Type', 'application/json');
    res.send(text);
  } catch (e) {
    res.status(502).json({ error: { message: 'Middleman could not reach Google' } });
  }
};
