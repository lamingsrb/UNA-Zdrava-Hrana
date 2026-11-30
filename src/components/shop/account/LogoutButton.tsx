'use client'

// Odjava (POST /api/prodavnica/nalog/odjava) i pun prelaz na prodavnicu, da zaglavlje i keš
// serverskih stranica više ne vide sesiju.
import { useRef, useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { SHOP_BASE } from '@/lib/shop/urls'
import { LOGOUT_API } from './account-forms'

export function LogoutButton({ className = '' }: { className?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  async function logout() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    try {
      await apiPost<{ loggedOut: true }>(LOGOUT_API)
      window.location.assign(SHOP_BASE)
    } catch (err) {
      busyRef.current = false
      setBusy(false)
      setError(errorMessage(err, 'Odjava trenutno nije uspela. Pokušajte ponovo.'))
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        data-testid="account-logout"
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-sans text-sm font-bold text-forest-900 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30 disabled:cursor-wait disabled:opacity-70"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <LogOut className="h-4 w-4" aria-hidden="true" />
        )}
        {busy ? 'Odjavljujemo vas…' : 'Odjavite se'}
      </button>
      {error ? (
        <p role="alert" className="mt-2 font-sans text-sm text-rose-800">
          {error}
        </p>
      ) : null}
    </div>
  )
}
