export async function guard(request, key, ip, next) {
  const path = new URL(request.url).pathname;
  if (!key || path === '/api/access') return next();
  if (!ip) return new Response('Could not check access.', { status: 503 });
  let result;
  try {
    result = await fetch('https://jaxxedarchive.vercel.app/api/access', {
      method: 'POST', redirect: 'error', headers: { 'X-JX-Key': key, 'X-JX-IP': ip },
      signal: AbortSignal.timeout(8000)
    });
  } catch {}
  const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/html; charset=utf-8' };
  if (result?.headers.get('X-JX-Access') !== '1')
    return new Response('Access check unavailable. Please try again.', { status: 503, headers });
  if (result.status === 403)
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="30">
      <title>You are banned</title><body style="background:#101115;color:white;text-align:center;padding:15vh 5%;font:16px/1.6 system-ui">
      <h1>You are banned</h1><p>Access to Jaxxed Archive is blocked for this network.</p>
      <p>This page will check again in 30 seconds.</p><a style="color:#add8ff" href="/">Check now</a></body></html>`,
      { status: 403, headers });
  return result.status === 204 ? next() : new Response('Please try again.', { status: 503, headers });
}
