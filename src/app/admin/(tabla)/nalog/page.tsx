// Kontrolna tabla — moj nalog: ime, korisničko ime, uloga, promena lozinke i odjava.
import type { Metadata } from 'next'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { ROLE_LABELS } from '@/components/admin/ops/labels'
import { OpsUnavailable } from '@/components/admin/ops/OpsUnavailable'
import { ADMIN, AdminPageHeader, Panel } from '@/components/admin/ui'
import { LogoutButton } from '@/components/staff/LogoutButton'
import { PasswordChangeForm } from '@/components/staff/PasswordChangeForm'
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
      <AdminPageHeader eyebrow="Nalog" title="Moj nalog" description="Vaši podaci za prijavu na Kontrolnu tablu i Pult." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <Panel title="Profil">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-leaf-400/15 text-leaf-200 ring-1 ring-inset ring-leaf-400/30">
              <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className={`${ADMIN.title} truncate text-2xl font-semibold`}>{staff.displayName}</p>
              <p className={`text-sm ${ADMIN.muted}`}>
                {staff.username} · {ROLE_LABELS[staff.role]}
              </p>
            </div>
          </div>
          <div className={`mt-6 border-t pt-5 ${ADMIN.divider}`}>
            <LogoutButton
              redirectTo="/admin/prijava"
              className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/30 hover:bg-rose-400/10 ${ADMIN.focus}`}
            >
              Odjavi se
            </LogoutButton>
          </div>
        </Panel>
        <Panel
          title={
            <span className="inline-flex items-center gap-2">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Promena lozinke
            </span>
          }
        >
          <PasswordChangeForm
            theme="dark"
            intro="Nova lozinka mora da ima najmanje 8 znakova. Posle promene ostali uređaji se odjavljuju."
          />
        </Panel>
      </div>
    </>
  )
}
