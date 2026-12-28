// Učitavanje jedne porudžbine za serverske stranice Pulta i Kontrolne table.
// Uvozi se SAMO iz Server Components: čita bazu i kolačić osoblja.
import { getStaff } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import { findOrderIdByCode, getStaffOrder } from '@/lib/shop/orders'
import { readShippingSettings, type ShippingSettings } from '@/lib/shop/shipping'
import type { StaffOrderDetail, StaffUser } from '@/lib/shop/types'

export type PultOrderLoad =
  /** nema važeće sesije: stranica preusmerava na prijavu (layout to ne ponavlja pri navigaciji) */
  | { kind: 'login' }
  /** layout traži novu lozinku, stranica ne prikazuje ništa */
  | { kind: 'skip' }
  | { kind: 'unavailable' }
  | { kind: 'missing' }
  | { kind: 'ok'; order: StaffOrderDetail; staff: StaffUser; shipping: ShippingSettings }

export async function loadPultOrder(code: number | null): Promise<PultOrderLoad> {
  if (!isShopConfigured()) return { kind: 'unavailable' }
  try {
    // Stranica se renderuje paralelno sa layout-om: bez važeće sesije ne čitamo porudžbinu.
    const staff = await getStaff()
    if (!staff) return { kind: 'login' }
    if (staff.mustChangePassword) return { kind: 'skip' }
    if (code === null) return { kind: 'missing' }
    const id = await findOrderIdByCode(code)
    if (!id) return { kind: 'missing' }
    const [order, shipping] = await Promise.all([getStaffOrder(id), readShippingSettings()])
    return order ? { kind: 'ok', order, staff, shipping } : { kind: 'missing' }
  } catch (err) {
    console.error('[pult] porudžbina nije učitana:', err instanceof Error ? err.message : err)
    return { kind: 'unavailable' }
  }
}
