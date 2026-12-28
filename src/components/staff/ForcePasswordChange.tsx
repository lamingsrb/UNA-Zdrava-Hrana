'use client'

// Prva prijava privremenom lozinkom: pre bilo čega drugog osoblje postavlja svoju lozinku.
import type { StaffUser } from '@/lib/shop/types'
import { LogoutButton } from './LogoutButton'
import { PasswordChangeForm } from './PasswordChangeForm'
import { StaffFrame, type StaffArea } from './StaffFrame'

export function ForcePasswordChange({ staff, area }: { staff: StaffUser; area: StaffArea }) {
  return (
    <StaffFrame area={area} title={`Dobrodošli, ${staff.displayName}!`}>
      <PasswordChangeForm
        intro="Prijavili ste se privremenom lozinkom. Upišite nju kao trenutnu, pa postavite svoju od najmanje 8 znakova."
        submitLabel="Postavi lozinku i nastavi"
        onDone={() => window.location.reload()}
      />
      <LogoutButton
        redirectTo={area === 'admin' ? '/admin/prijava' : '/pult/prijava'}
        className="mx-auto mt-3 flex min-h-[44px] rounded-xl px-4 text-sm font-bold text-forest-900/65 hover:text-forest-900"
      />
    </StaffFrame>
  )
}
