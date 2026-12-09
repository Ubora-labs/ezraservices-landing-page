// Flyer, QR and ad links: /q/<code> logs the click in link_clicks, then sends the visitor to the store
// (Android: Play with an install referrer; others: /app, which vercel.json redirects by device). Never blocks the redirect on a logging failure.
// Facebook, Instagram and Messenger in-app browsers show a blank page when a redirect lands on the App Store
// (iOS only opens an app after a tap), so those visitors get a page with a store button instead.
const SUPABASE_URL = 'https://zouyaaeincpprkdkofgf.supabase.co';
// Public key, same as provider.html. The anon role can only INSERT into link_clicks (RLS).
const SUPABASE_KEY = 'sb_publishable_zYS9hJWJUcFpiwWeScHOXw_eiT7WDsX';

const CODE_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
// Link previews and crawlers fetch the URL too; they are not people scanning a flyer.
const BOT_RE = /bot|crawl|spider|preview|facebookexternalhit|whatsapp\/|slurp|headless/i;

const IN_APP_RE = /FBAN|FBAV|FB_IAB|FB4A|Instagram|Messenger/i;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.ezraworking';
const APPLE_URL = 'https://apps.apple.com/app/id6755406129';

// Google Play passes the referrer value to the installed app and shows installs per campaign in Play Console
// (User acquisition). The code is already restricted to [a-z0-9-] by CODE_RE.
function playUrl(code) {
  return `${PLAY_URL}&referrer=${encodeURIComponent(`utm_source=ezra_q&utm_medium=link&utm_campaign=${code}`)}`;
}

function storePage(res, ua, code) {
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const buttons = [];
  if (!ios) buttons.push(`<a class="btn" href="${playUrl(code).replace(/&/g, '&amp;')}">Télécharger sur Google Play</a>`);
  if (!android) buttons.push(`<a class="btn" href="${APPLE_URL}">Télécharger sur l'App Store</a>`);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Télécharger Ezra</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FDF6F0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1B365D;text-align:center}
main{padding:32px 24px;max-width:420px}
img{width:72px;height:72px;border-radius:16px}
h1{font-size:26px;margin:16px 0 8px}
p{font-size:16px;line-height:1.5;margin:0 0 24px}
.btn{display:block;background:#FF6B35;color:#fff;text-decoration:none;font-weight:700;font-size:18px;padding:16px 20px;border-radius:14px;margin:12px 0}
.hint{font-size:14px;color:#555;margin-top:20px}
</style></head><body><main>
<img src="/assets/images/ezra-logo-128.webp" alt="Ezra">
<h1>Téléchargez Ezra</h1>
<p>Touchez le bouton pour ouvrir la page de l'application.</p>
${buttons.join('\n')}
<p class="hint">Si rien ne s'ouvre, touchez les trois points (···) puis « Ouvrir dans le navigateur ».</p>
</main></body></html>`);
}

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
  if (req.method !== 'HEAD' && IN_APP_RE.test(ua) && !BOT_RE.test(ua)) return storePage(res, ua, code);
  // Android goes straight to Play so the install carries the campaign; iPhone and the rest keep using /app.
  if (/Android/i.test(ua)) return redirect(res, playUrl(code));
  return redirect(res, '/app');
};
