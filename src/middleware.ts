// 1) Praćenje porudžbine: link /prodavnica/porudzbina/{broj}?t={token} -> token ide u httpOnly kolačić
//    za tu putanju, pa preusmerenje na adresu bez tokena (token ne ostaje u adresi, istoriji ni analitici).
// 2) Brza zaštita UNA Pulta i Kontrolne table: bez kolačića sesije odmah na prijavu.
//    Prava provera (da li je sesija važeća, uloga, obavezna promena lozinke) je u layout-ima i API rutama.
import { NextResponse, type NextRequest } from 'next/server'
import { orderTrackingPath, trackingCookieName } from '@/lib/shop/urls'

// Isto ime kao STAFF_COOKIE u src/lib/shop/auth.ts (Edge ne uvozi Node kod).
const STAFF_COOKIE = 'una_staff'
const TRACKING_PREFIX = '/prodavnica/porudzbina/'
const TRACKING_COOKIE_MAX_AGE = 60 * 60 * 24 * 180

function trackingRedirect(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl
  const code = pathname.slice(TRACKING_PREFIX.length)
  const token = req.nextUrl.searchParams.get('t')
  if (!/^\d{1,9}$/.test(code) || !token || !/^[A-Za-z0-9_-]{24}$/.test(token)) return NextResponse.next()
  // isti oblik broja kao na stranici (Number), da ime i putanja kolačića budu isti i za "01006"
  const canonical = String(Number(code))

  const url = req.nextUrl.clone()
  url.pathname = orderTrackingPath(canonical)
  url.search = ''
  const res = NextResponse.redirect(url, 303)
  res.cookies.set(trackingCookieName(canonical), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SHOP_COOKIE_SECURE !== '0',
    path: orderTrackingPath(canonical),
    maxAge: TRACKING_COOKIE_MAX_AGE,
  })
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Referrer-Policy', 'no-referrer')
  return res
}

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (pathname.startsWith('/prodavnica')) {
    return pathname.startsWith(TRACKING_PREFIX) ? trackingRedirect(req) : NextResponse.next()
  }

  const area = pathname === '/admin' || pathname.startsWith('/admin/') ? 'admin' : 'pult'
  const loginPath = `/${area}/prijava`
  if (pathname === loginPath || pathname.startsWith(loginPath + '/')) return NextResponse.next()
  if (req.cookies.get(STAFF_COOKIE)?.value) return NextResponse.next()

  const url = req.nextUrl.clone()
  url.pathname = loginPath
  url.search = ''
  url.searchParams.set('next', pathname + search)
  return NextResponse.redirect(url)
}

// Poslednji parametar mora imati modifikator (+ ili *): Next na kraj matcher-a dodaje "(.json)?",
// pa bi gola ":code" postala ":code(.json)" i stranica praćenja ne bi prošla kroz middleware.
export const config = {
  matcher: ['/admin', '/admin/:path*', '/pult', '/pult/:path*', '/prodavnica/porudzbina/:code+'],
}
