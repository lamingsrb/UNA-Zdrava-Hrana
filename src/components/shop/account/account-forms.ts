// Zajednički delovi formi naloga: adrese API-ja, provera e-mail adrese, fokus na prvo neispravno
// polje i preslikavanje serverskih grešaka na polja forme. Bez 'use client' — čiste funkcije.
import { fieldErrors } from '@/lib/shop/api-client'

export const LOGIN_API = '/api/prodavnica/nalog/prijava'
export const REGISTER_API = '/api/prodavnica/nalog/registracija'
export const LOGOUT_API = '/api/prodavnica/nalog/odjava'
export const PROFILE_API = '/api/prodavnica/nalog/ja'
export const PASSWORD_API = '/api/prodavnica/nalog/lozinka'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type FormErrors = Record<string, string>

export function emailProblem(value: string): string | null {
  const email = value.trim()
  if (!email) return 'Unesite e-mail adresu.'
  if (email.length > 254 || !EMAIL_RE.test(email)) return 'Unesite ispravnu e-mail adresu (npr. ime@primer.rs).'
  return null
}

/** Fokusira prvo polje sa greškom, redom kojim su polja na ekranu. */
export function focusFirstError(order: readonly string[], errors: FormErrors, idFor: (key: string) => string): void {
  for (let i = 0; i < order.length; i += 1) {
    if (errors[order[i]]) {
      const el = document.getElementById(idFor(order[i]))
      if (el) {
        el.focus()
        return
      }
    }
  }
}

/** Serverske greške po polju; `aliases` preimenuje ključeve (npr. newPassword → password). */
export function serverFieldErrors(err: unknown, aliases: Record<string, string> = {}): FormErrors {
  const raw = fieldErrors(err)
  const out: FormErrors = {}
  Object.keys(raw).forEach((key) => {
    const target = aliases[key] || key
    if (!out[target]) out[target] = raw[key]
  })
  return out
}

export function hasErrors(errors: FormErrors): boolean {
  return Object.keys(errors).length > 0
}
