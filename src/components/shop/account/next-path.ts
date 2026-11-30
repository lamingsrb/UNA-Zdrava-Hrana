// Bezbedan ?next= posle prijave/registracije: samo putanje unutar prodavnice (bez otvorenog preusmeravanja).
// Čista funkcija — koristi se i na serveru (stranice) i u klijentskim formama.
import { ACCOUNT_URL, SHOP_BASE } from '@/lib/shop/urls'

export const LOGIN_URL = `${ACCOUNT_URL}/prijava`
export const REGISTER_URL = `${ACCOUNT_URL}/registracija`

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

export function safeShopNext(value: string | string[] | null | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return null
  const next = raw.trim()
  if (!next || next.length > 300) return null
  const insideShop =
    next === SHOP_BASE || next.indexOf(`${SHOP_BASE}/`) === 0 || next.indexOf(`${SHOP_BASE}?`) === 0
  if (!insideShop) return null
  if (next.indexOf('//') >= 0 || next.indexOf('\\') >= 0 || CONTROL_CHARS.test(next)) return null
  // posle prijave nikad nazad na prijavu ili registraciju (petlja)
  if (next.indexOf(LOGIN_URL) === 0 || next.indexOf(REGISTER_URL) === 0) return null
  return next
}

/** Odredište posle uspešne prijave/registracije. */
export function afterAuthPath(value: string | string[] | null | undefined): string {
  return safeShopNext(value) || ACCOUNT_URL
}

/** Link ka prijavi/registraciji koji čuva bezbedan ?next=. */
export function authLink(base: string, next: string | null): string {
  return next ? `${base}?next=${encodeURIComponent(next)}` : base
}
