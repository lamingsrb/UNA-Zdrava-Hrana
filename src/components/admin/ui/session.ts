// Istekla ili opozvana prijava osoblja usred rada (Kontrolna tabla i Pult): umesto tihog zamrzavanja
// ekrana — prijava sa povratkom na isto mesto, a obavezna nova lozinka ponovo učitava stranicu
// (layout tada prikazuje formu za novu lozinku). Samo za klijentske komponente (koristi window).
import { isShopApiError } from '@/lib/shop/api-client'

let leaving = false

/** true ako je greška obrađena preusmeravanjem (pozivalac tada ne prikazuje grešku). */
export function handleSessionError(err: unknown): boolean {
  if (!isShopApiError(err) || typeof window === 'undefined') return false
  if (err.code === 'UNAUTHORIZED') {
    if (!leaving) {
      leaving = true
      const here = window.location.pathname + window.location.search
      const login = window.location.pathname.indexOf('/pult') === 0 ? '/pult/prijava' : '/admin/prijava'
      window.location.assign(`${login}?next=${encodeURIComponent(here)}`)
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
