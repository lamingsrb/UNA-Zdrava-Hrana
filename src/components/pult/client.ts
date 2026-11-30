// Klijentska pomoć Pulta: istek sesije i obavezna promena lozinke usred rada.
// Uvozi se samo iz klijentskih komponenti (koristi window).
import { isShopApiError } from '@/lib/shop/api-client'
import { PULT_LOGIN } from './shared'

let leaving = false

/**
 * Vraća true ako je greška obrađena preusmeravanjem:
 * istekla prijava → strana za prijavu (sa povratkom ovde), obavezna nova lozinka → ponovno učitavanje
 * (layout tada prikazuje formu za novu lozinku).
 */
export function handleAuthError(err: unknown): boolean {
  if (!isShopApiError(err) || typeof window === 'undefined') return false
  if (err.code === 'UNAUTHORIZED') {
    if (!leaving) {
      leaving = true
      const here = window.location.pathname + window.location.search
      window.location.assign(`${PULT_LOGIN}?next=${encodeURIComponent(here)}`)
    }
    return true
  }
  if (err.code === 'PASSWORD_CHANGE_REQUIRED') {
    if (!leaving) {
      leaving = true
      window.location.reload()
    }
    return true
  }
  return false
}
