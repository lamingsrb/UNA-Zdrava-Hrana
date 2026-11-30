// Kontrolna tabla — tim (radnice i administratori).
import type { Metadata } from 'next'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { TeamView } from '@/components/admin/ops/TeamView'
import { gateAdminPage, listTeam, type AdminTeamMember } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Tim',
}

export default async function AdminTeamPage() {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Tim" />

  let members: AdminTeamMember[]
  try {
    members = await listTeam()
  } catch {
    return <OpsUnavailable title="Tim" />
  }
  return <TeamView initialMembers={members} currentStaffId={gate.staff.id} />
}
