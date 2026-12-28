'use client'

// Upis reklamacije ili odustanka. Upisuje je i radnica, jer se kupac najčešće javi u radnji.
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, useToast } from '@/components/admin/ui'
import type { ClaimKind, ClaimView } from '@/lib/shop/admin/claims'
import { apiGet, apiPost, errorMessage } from '@/lib/shop/api-client'
import { orderCodeLabel, parseOrderCode } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'
import { handleAuthError } from '../client'
import { PULT_INPUT, PULT_LABEL, orderApiPath, pultButton } from '../shared'

export const CLAIMS_API = '/api/admin/reklamacije'

export const CLAIM_KINDS: { value: ClaimKind; label: string; text: string }[] = [
  { value: 'reklamacija', label: 'Reklamacija', text: 'Roba nije ispravna ili nije ono što je poručeno.' },
  { value: 'odustanak', label: 'Odustanak', text: 'Kupac odustaje bez razloga, ima pravo 14 dana od prijema.' },
  { value: 'povrat', label: 'Drugi povrat', text: 'Dogovoren povrat iz nekog drugog razloga.' },
]

export function ClaimSheet({
  open,
  order,
  onClose,
  onSaved,
}: {
  open: boolean
  /** null = pita za broj porudžbine */
  order: { id: string; code: number } | null
  onClose: () => void
  onSaved: (claim: ClaimView) => void
}) {
  const toast = useToast()
  const [kind, setKind] = useState<ClaimKind>('reklamacija')
  const [code, setCode] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setKind('reklamacija')
    setCode('')
    setText('')
    setError(null)
  }, [open])

  async function save() {
    if (busy) return
    if (text.trim().length < 2) {
      setError('Upišite šta je kupac rekao.')
      return
    }
    const number = order ? order.code : parseOrderCode(code)
    if (!order && code.trim() && !number) {
      setError('Broj porudžbine nije ispravan.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const orderId = order ? order.id : number ? (await apiGet<StaffOrderDetail>(orderApiPath(number))).id : null
      const claim = await apiPost<ClaimView>(CLAIMS_API, { orderId, kind, description: text.trim() })
      toast.success('Upisano', kind === 'reklamacija' ? 'Kupcu treba odgovoriti u roku od 8 dana.' : undefined)
      onSaved(claim)
      onClose()
    } catch (err) {
      if (!handleAuthError(err)) setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title={order ? `Reklamacija za ${orderCodeLabel(order.code)}` : 'Nova reklamacija'}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={pultButton('ghost')}>
            Odustani
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className={pultButton('primary')}>
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            Upiši
          </button>
        </>
      }
    >
      {order ? null : (
        <div className="mb-4">
          <label htmlFor="reklamacija-broj" className={PULT_LABEL}>
            Broj porudžbine, ako ga kupac zna
          </label>
          <input id="reklamacija-broj" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="npr. 1001" className={PULT_INPUT} />
        </div>
      )}
      <fieldset>
        <legend className={PULT_LABEL}>Vrsta</legend>
        <div className="space-y-2">
          {CLAIM_KINDS.map((k) => (
            <label
              key={k.value}
              className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 ring-inset transition focus-within:ring-2 focus-within:ring-leaf-600 ${
                kind === k.value ? 'bg-leaf-50 ring-2 ring-leaf-600' : 'ring-1 ring-forest-900/15'
              }`}
            >
              <input type="radio" name="reklamacija-vrsta" checked={kind === k.value} onChange={() => setKind(k.value)} className="h-5 w-5 shrink-0 accent-leaf-700" />
              <span className="leading-snug">
                <span className="block text-base font-bold text-forest-900">{k.label}</span>
                <span className="block text-sm text-forest-900/65">{k.text}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-4">
        <label htmlFor="reklamacija-opis" className={PULT_LABEL}>
          Šta je kupac rekao
        </label>
        <textarea
          id="reklamacija-opis"
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(null)
          }}
          placeholder="Koji artikal, šta nije u redu i šta kupac traži"
          className={`${PULT_INPUT} resize-none py-3`}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
