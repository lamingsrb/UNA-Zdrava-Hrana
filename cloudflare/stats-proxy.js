// /_stats/* -> self-hosted Umami behind Tailscale Funnel (same target as vercel.json).
const ORIGIN = 'https://pc-pc-1.tail18db6d.ts.net:8443';
const TIMEOUT_MS = 10000;

export async function proxyStats(request, origin = ORIGIN) {
  const url = new URL(request.url);
  const target = origin + url.pathname.slice('/_stats'.length) + url.search;
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (/^(cf-|x-vercel-|x-real-ip$|true-client-ip$|x-forwarded-|host$|cookie$)/.test(name)) headers.delete(name);
  // Umami derives the anonymous session and country from these, exactly as it did behind Vercel.
  const ip = request.headers.get('cf-connecting-ip');
  // x-real-ip ne izlazi iz Workera, a bez cf-connecting-ip bi svi posetioci imali istu adresu platforme.
  if (ip) for (const name of ['true-client-ip', 'cf-connecting-ip', 'x-forwarded-for']) headers.set(name, ip);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', 'https');
  const place = request.cf || {};
  if (place.country) headers.set('x-vercel-ip-country', place.country);
  if (place.regionCode) headers.set('x-vercel-ip-country-region', place.regionCode);
  if (place.city) headers.set('x-vercel-ip-city', encodeURIComponent(place.city));
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const upstream = await fetch(target, {
      method: request.method, headers, redirect: 'manual', signal: controller.signal,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
    });
    return new Response(upstream.body, { status: upstream.status, headers: upstream.headers });
  } catch {
    // Analytics must never break a page; the tracker ignores this answer.
    return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  } finally { clearTimeout(timer); }
}
