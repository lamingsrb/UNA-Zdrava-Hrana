// Provera pristupa za stranice kataloga (samo server, bez 'use client').
// Raspored (tabla)/layout već preusmerava nepozvane, ali Next.js renderuje stranicu paralelno sa
// rasporedom — zato stranica sama proverava sesiju pre nego što učita bilo kakve podatke iz baze.
import { redirect } from 'next/navigation'
import { getStaff } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { StaffUser } from '@/lib/shop/types'

export type CatalogAccess =
  | { status: 'ok'; staff: StaffUser }
  /** baza nije podešena ili ne odgovara (raspored tada prikazuje svoju poruku) */
  | { status: 'unavailable' }
  /** nalog mora prvo da promeni privremenu lozinku (raspored prikazuje formu) */
  | { status: 'blocked' }

export async function catalogAccess(): Promise<CatalogAccess> {
  if (!isShopConfigured()) return { status: 'unavailable' }

  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    return { status: 'unavailable' }
  }

  // redirect() baca poseban izuzetak — zato je van try/catch bloka.
  if (!staff) redirect('/admin/prijava')
  if (staff.role !== 'admin') redirect('/pult')
  if (staff.mustChangePassword) return { status: 'blocked' }
  return { status: 'ok', staff }
}

/** Kratka poruka greške za serverski log — bez podataka o kupcima i bez tajni. */
export function logCatalogError(scope: string, err: unknown): void {
  const message = err instanceof Error ? err.message : 'nepoznata greška'
  console.error(`[katalog] ${scope}: ${message}`)
}
