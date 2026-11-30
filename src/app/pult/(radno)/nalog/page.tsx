// Nalog u Pultu: ime, korisničko ime, promena lozinke i odjava.
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { KeyRound, User } from 'lucide-react'
import { PULT_CARD, PULT_LOGIN } from '@/components/pult/shared'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { PasswordChangeForm } from '@/components/staff/PasswordChangeForm'
import { getStaff } from '@/lib/shop/auth'
import type { StaffUser } from '@/lib/shop/types'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Nalog',
}

export default async function PultAccountPage() {
  // layout je već proverio sesiju; ovde samo čitamo ime za prikaz
  let staff: StaffUser | null = null
  try {
    staff = await getStaff()
  } catch {
    staff = null
  }
  // opozvana sesija sa zaostalim kolačićem: layout ne ponavlja proveru pri navigaciji unutar Pulta
  if (!staff) redirect(PULT_LOGIN)

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-3xl font-bold leading-tight text-ink sm:text-4xl">Nalog</h1>

      <section className={`${PULT_CARD} flex items-center gap-4 p-5`}>
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-leaf-100 text-leaf-700">
          <User className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-2xl font-bold text-ink">{staff.displayName}</p>
          <p className="text-base text-ink/60">
            Korisničko ime: <span className="font-semibold text-ink/80">{staff.username}</span> ·{' '}
            {staff.role === 'admin' ? 'vlasnik' : 'radnica'}
          </p>
        </div>
      </section>

      <section aria-labelledby="lozinka-naslov" className={`${PULT_CARD} p-5 sm:p-7`}>
        <h2 id="lozinka-naslov" className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
          Promena lozinke
        </h2>
        <PasswordChangeForm theme="light" intro="Nova lozinka mora da ima najmanje 8 znakova. Posle promene ostali uređaji se odjavljuju." />
      </section>

      <LogoutButton
        redirectTo="/pult/prijava"
        className="min-h-[56px] w-full justify-center rounded-2xl bg-white text-lg font-bold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-500"
      >
        Odjavi se
      </LogoutButton>
    </div>
  )
}
