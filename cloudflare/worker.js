// unazdravahrana.com na Cloudflare Workers. Postojeći fajlovi (strane, slike, JS) se isporučuju pre ovog
// koda, besplatno i bez pokretanja Worker-a. Ovde stižu samo prodavnica, statistika i nepostojeće adrese.
import { SHOP_PATHS } from '../src/lib/shop/hosting-redirects.js'
import { serveMedia } from './media.js'
import { proxyStats } from './stats-proxy.js'

const SHOP_ORIGIN = 'https://prodavnica.unazdravahrana.com'
const HOSTS = new Set(['unazdravahrana.com', 'www.unazdravahrana.com'])
const SHOP_PREFIXES = [...new Set(SHOP_PATHS.map((source) => source.replace(/\/:path\*$/, '')))]
// '/api/prodavnica/:path*' nema i golu putanju u SHOP_PATHS, ali Next i nju poklapa (nula delova).
const isShopPath = (path) => SHOP_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'))

function finish(response, url) {
  const headers = new Headers(response.headers)
  headers.set('Strict-Transport-Security', 'max-age=63072000')
  if (!HOSTS.has(url.hostname)) headers.set('X-Robots-Tag', 'noindex, nofollow')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url)
    // kao na Vercelu: //blog -> /blog; jedna kosa crta na početku čuva i da odredište ostane na ovom sajtu
    if (url.pathname.includes('//')) return finish(new Response(null, { status: 308, headers: { Location: url.pathname.replace(/\/{2,}/g, '/') + url.search } }), url)
    if (isShopPath(url.pathname)) {
      // 307 čuva metod i telo zahteva, isto kao shopHostingRedirects (permanent: false)
      return finish(new Response(null, { status: 307, headers: { Location: SHOP_ORIGIN + url.pathname + url.search } }), url)
    }
    if (url.pathname.startsWith('/_stats/')) return finish(await proxyStats(request, env.STATS_ORIGIN), url)
    if (!['GET', 'HEAD'].includes(request.method)) return finish(new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }), url)
    if (url.pathname.endsWith('.mp4')) {
      const media = await serveMedia(request, env.ASSETS, context)
      if (media.status !== 404) return finish(media, url)
    }
    const page = await env.ASSETS.fetch(new Request(new URL('/404', url), { method: request.method }))
    const headers = new Headers(page.headers)
    for (const name of ['etag', 'last-modified']) headers.delete(name)
    return finish(new Response(page.body, { status: 404, headers }), url)
  },
}
