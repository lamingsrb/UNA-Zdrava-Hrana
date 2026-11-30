'use client'

// Prva prijava privremenom lozinkom (npr. 1234): pre bilo čega drugog osoblje postavlja svoju lozinku.
import { motion, useReducedMotion } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import type { StaffUser } from '@/lib/shop/types'
import { LogoutButton } from './LogoutButton'
import { PasswordChangeForm } from './PasswordChangeForm'
import { STAFF_THEME, type StaffTheme } from './styles'
import type { StaffArea } from './StaffLoginForm'

export function ForcePasswordChange({
  staff,
  theme,
  area,
}: {
  staff: StaffUser
  theme: StaffTheme
  area: StaffArea
}) {
  const t = STAFF_THEME[theme]
  const reduceMotion = useReducedMotion()
  return (
    <div className={`relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-10 ${t.page}`}>
      <div
        className={`pointer-events-none absolute -top-24 left-1/2 h-80 w-[36rem] -translate-x-1/2 rounded-full blur-3xl ${
          theme === 'dark' ? 'bg-leaf-500/15' : 'bg-leaf-200/50'
        }`}
      />
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`relative w-full max-w-md rounded-3xl p-7 sm:p-9 ${t.card}`}
      >
        <span
          className={`mb-5 flex h-12 w-12 items-center justify-center rounded-2xl ${
            theme === 'dark' ? 'bg-leaf-400/15 text-leaf-300' : 'bg-leaf-100 text-leaf-700'
          }`}
        >
          <ShieldCheck className="h-6 w-6" />
        </span>
        <h1 className={`font-display text-2xl font-semibold ${t.title}`}>Dobrodošli, {staff.displayName}!</h1>
        <p className={`mb-6 mt-2 text-sm leading-relaxed ${t.muted}`}>
          Prijavili ste se privremenom lozinkom. Postavite svoju — najmanje 8 znakova. Privremenu lozinku upišite kao
          „trenutnu”.
        </p>
        <PasswordChangeForm
          theme={theme}
          submitLabel="Postavi lozinku i nastavi"
          onDone={() => window.location.reload()}
        />
        <div className="mt-5 flex justify-center">
          <LogoutButton
            redirectTo={area === 'admin' ? '/admin/prijava' : '/pult/prijava'}
            className={`rounded-full px-3 py-1.5 text-sm ${t.ghost}`}
          />
        </div>
      </motion.div>
    </div>
  )
}
