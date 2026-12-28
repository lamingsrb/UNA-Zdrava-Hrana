// Nalog u Pultu: ko je prijavljen, promena lozinke i odjava.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { User } from 'lucide-react'
import { PULT_CARD, PULT_LOGIN, pultButton } from '@/components/pult/shared'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { PasswordChangeForm } from '@/components/staff/PasswordChangeForm'
import { PhoneFold } from '@/components/staff/PhoneFold'
import { PushPanel } from '@/components/staff/PushPanel'
import { getStaff } from '@/lib/shop/auth'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Nalog' }

export default async function PultAccountPage() {
  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    staff = null
  }
  // opozvana sesija sa zaostalim kolačićem: layout ne ponavlja proveru pri navigaciji unutar Pulta
  if (!staff) redirect(PULT_LOGIN)

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <section className={`${PULT_CARD} flex items-center gap-4 p-4`}>
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-leaf-100 text-leaf-800">
          <User className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold text-forest-900">{staff.displayName}</h1>
          <p className="text-sm font-medium text-forest-900/60">
            {staff.username}, {staff.role === 'admin' ? 'vlasnik' : 'radnica'}
          </p>
        </div>
      </section>
      <PushPanel area="/pult" className={`${PULT_CARD} p-4 sm:p-6`} />
      <PhoneFold title="Promena lozinke" className={PULT_CARD}>
        <PasswordChangeForm intro="Najmanje 8 znakova. Ostali uređaji se posle promene odjavljuju." />
      </PhoneFold>
      <LogoutButton redirectTo="/pult/prijava" className={pultButton('danger', 'w-full')}>
        Odjavi se
      </LogoutButton>
    </div>
  )
}
