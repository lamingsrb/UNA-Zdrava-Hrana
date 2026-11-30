// Radni deo UNA Pulta: sesija se proverava na serveru za svaku stranicu (osim prijave).
// Bez sesije -> prijava; obavezna promena lozinke -> forma; inače traka Pulta + živo stanje.
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { PultLiveProvider } from '@/components/pult/PultLiveProvider'
import { PultShell } from '@/components/pult/PultShell'
import { PultUnavailable } from '@/components/pult/PultUnavailable'
import { PULT_LOGIN } from '@/components/pult/shared'
import { ForcePasswordChange } from '@/components/staff/ForcePasswordChange'
import { getStaff } from '@/lib/shop/auth'
import { isShopConfigured } from '@/lib/shop/db'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export default async function PultWorkLayout({ children }: { children: ReactNode }) {
  if (!isShopConfigured()) return <PultUnavailable />

  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    return <PultUnavailable />
  }

  if (!staff) redirect(PULT_LOGIN)
  if (staff.mustChangePassword) return <ForcePasswordChange staff={staff} theme="light" area="pult" />

  return (
    <PultLiveProvider>
      <PultShell staff={{ displayName: staff.displayName, role: staff.role }}>{children}</PultShell>
    </PultLiveProvider>
  )
}
