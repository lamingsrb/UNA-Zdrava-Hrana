// Zaštićeni deo Kontrolne table: proverava sesiju na serveru za svaku stranicu ispod /admin
// (osim prijave). Bez sesije -> prijava; radnica -> Pult; obavezna promena lozinke -> forma.
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { AdminShell } from '@/components/admin/shell/AdminShell'
import { AdminUnavailable } from '@/components/admin/shell/AdminUnavailable'
import { ForcePasswordChange } from '@/components/staff/ForcePasswordChange'
import { getStaff } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export default async function AdminTablaLayout({ children }: { children: ReactNode }) {
  if (!isShopConfigured()) return <AdminUnavailable />

  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    return <AdminUnavailable />
  }

  // redirect() baca poseban izuzetak — zato je van try/catch bloka.
  if (!staff) redirect('/admin/prijava')
  if (staff.role !== 'admin') redirect('/pult')
  if (staff.mustChangePassword) return <ForcePasswordChange staff={staff} theme="dark" area="admin" />

  return <AdminShell staff={{ displayName: staff.displayName, username: staff.username }}>{children}</AdminShell>
}
