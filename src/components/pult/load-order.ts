// Učitavanje jedne porudžbine za serverske stranice Pulta (porudžbina i otpremnica).
// Uvozi se SAMO iz Server Components: čita bazu i kolačić osoblja.
import { getStaff } from '@/lib/shop/auth'
import { getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { findOrderIdByCode, getStaffOrder } from '@/lib/shop/orders'
import type { PublicSettings, StaffOrderDetail, StaffUser } from '@/lib/shop/types'

export type PultOrderLoad =
  /** nema važeće sesije — stranica preusmerava na prijavu (layout to ne ponavlja pri navigaciji) */
  | { kind: 'login' }
  /** layout traži novu lozinku — stranica ne prikazuje ništa */
  | { kind: 'skip' }
  | { kind: 'unavailable' }
  | { kind: 'missing' }
  | { kind: 'ok'; order: StaffOrderDetail; staff: StaffUser; settings: PublicSettings | null }

export async function loadPultOrder(code: number | null): Promise<PultOrderLoad> {
  if (!isShopConfigured()) return { kind: 'unavailable' }

  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    return { kind: 'unavailable' }
  }
  // Stranica se renderuje paralelno sa layout-om: bez važeće sesije ne čitamo porudžbinu.
  if (!staff) return { kind: 'login' }
  if (staff.mustChangePassword) return { kind: 'skip' }
  if (code === null) return { kind: 'missing' }

  let order: StaffOrderDetail | null = null
  try {
    const id = await findOrderIdByCode(code)
    order = id ? await getStaffOrder(id) : null
  } catch {
    return { kind: 'unavailable' }
  }
  if (!order) return { kind: 'missing' }

  let settings: PublicSettings | null = null
  try {
    settings = await getPublicSettings()
  } catch {
    settings = null
  }
  return { kind: 'ok', order, staff, settings }
}
