// Brza zaštita UNA Pulta i Kontrolne table: bez kolačića sesije odmah na prijavu.
// Prava provera (da li je sesija važeća, uloga, obavezna promena lozinke) je u layout-ima i API rutama.
import { NextResponse, type NextRequest } from 'next/server'

// Isto ime kao STAFF_COOKIE u src/lib/shop/auth.ts (Edge ne uvozi Node kod).
const STAFF_COOKIE = 'una_staff'

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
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

export const config = {
  matcher: ['/admin', '/admin/:path*', '/pult', '/pult/:path*'],
}
