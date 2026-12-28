// Kontrolna tabla, moj nalog: ko je prijavljen, obaveštenja na telefon, promena lozinke i odjava.
import type { Metadata } from 'next'
import { ROLE_LABELS, initials } from '@/components/admin/ops/labels'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { ADMIN, AdminPageHeader } from '@/components/admin/ui'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { PasswordChangeForm } from '@/components/staff/PasswordChangeForm'
import { PhoneFold } from '@/components/staff/PhoneFold'
import { PushPanel } from '@/components/staff/PushPanel'
import { gateAdminPage } from '@/lib/shop/admin/ops-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Moj nalog',
}

export default async function AdminAccountPage() {
  const gate = await gateAdminPage()
  if (gate.kind === 'blocked') return null
  if (gate.kind === 'unavailable') return <OpsUnavailable title="Moj nalog" />
  const staff = gate.staff

  return (
    <>
      <AdminPageHeader title="Moj nalog" />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          <section className={`${ADMIN.card} flex items-center gap-4 p-5 sm:p-6`}>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-leaf-100 text-lg font-extrabold text-leaf-800" aria-hidden="true">
              {initials(staff.displayName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xl font-extrabold tracking-tight text-forest-900">{staff.displayName}</p>
              <p className={`text-sm ${ADMIN.muted}`}>
                {staff.username}, {ROLE_LABELS[staff.role].toLowerCase()}
              </p>
            </div>
            <LogoutButton redirectTo="/admin/prijava" className={`min-h-[44px] shrink-0 rounded-full px-4 text-[15px] font-bold text-rose-700 hover:bg-rose-100 ${ADMIN.focus}`}>
              Odjavi se
            </LogoutButton>
          </section>
          <PushPanel area="/admin" className={`${ADMIN.card} p-5 sm:p-6`} />
        </div>
        <PhoneFold title="Promena lozinke" className={ADMIN.card}>
          <PasswordChangeForm intro="Najmanje 8 znakova. Ostali uređaji se posle promene odjavljuju." />
        </PhoneFold>
      </div>
    </>
  )
}
