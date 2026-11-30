'use client'

import { LogOut } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { apiPost } from '@/lib/shop/api-client'
import { Spinner } from '@/components/shop/ui/Spinner'

/** Odjava osoblja; posle odjave vodi na stranicu za prijavu (Pult ili Kontrolna tabla). */
export function LogoutButton({
  redirectTo,
  className = '',
  children,
  iconOnly = false,
}: {
  redirectTo: '/admin/prijava' | '/pult/prijava'
  className?: string
  children?: ReactNode
  iconOnly?: boolean
}) {
  const [busy, setBusy] = useState(false)
  async function logout() {
    if (busy) return
    setBusy(true)
    try {
      await apiPost('/api/osoblje/odjava')
    } catch {
      // i bez odgovora servera vodimo na prijavu — kolačić je httpOnly i ističe sam
    }
    window.location.assign(redirectTo)
  }
  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`inline-flex items-center gap-2 transition disabled:opacity-60 ${className}`}
      aria-label="Odjavi se"
      title="Odjavi se"
    >
      {busy ? <Spinner className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
      {iconOnly ? null : children || 'Odjavi se'}
    </button>
  )
}
