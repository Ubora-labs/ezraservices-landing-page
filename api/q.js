// Flyer and QR links: /q/<code> logs the click in link_clicks, then sends the visitor to /app,
// which vercel.json redirects to the right store by device. Never blocks the redirect on a logging failure.
const SUPABASE_URL = 'https://zouyaaeincpprkdkofgf.supabase.co';
// Public key, same as provider.html. The anon role can only INSERT into link_clicks (RLS).
const SUPABASE_KEY = 'sb_publishable_zYS9hJWJUcFpiwWeScHOXw_eiT7WDsX';

const CODE_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
// Link previews and crawlers fetch the URL too; they are not people scanning a flyer.
const BOT_RE = /bot|crawl|spider|preview|facebookexternalhit|whatsapp\/|slurp|headless/i;

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

module.exports = async (req, res) => {
  const raw = Array.isArray(req.query && req.query.code) ? req.query.code[0] : req.query && req.query.code;
  const code = String(raw || '').toLowerCase();
  if (!CODE_RE.test(code)) return redirect(res, '/');

  const ua = String((req.headers && req.headers['user-agent']) || '');
  if (req.method !== 'HEAD' && !BOT_RE.test(ua)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/link_clicks`, {
        method: 'POST',
        headers: {apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal'},
        body: JSON.stringify({code, user_agent: ua.slice(0, 300), referrer: (req.headers && req.headers.referer) || null}),
        signal: controller.signal,
      });
    } catch (e) {
      // Logging is best effort: the visitor still gets to the store.
    } finally {
      clearTimeout(timer);
    }
  }
  return redirect(res, '/app');
};
