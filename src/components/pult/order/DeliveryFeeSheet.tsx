'use client'

// Vlasnik menja ko plaća dostavu za jednu porudžbinu i koliko.
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal } from '@/components/admin/ui'
import { errorMessage } from '@/lib/shop/api-client'
import type { StaffOrderDetail } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { PULT_FOCUS, PULT_INPUT, pultButton } from '../shared'

type Payer = 'kurir' | 'radnja' | 'iznos'

export function DeliveryFeeSheet({
  open,
  order,
  onClose,
  run,
}: {
  open: boolean
  order: StaffOrderDetail
  onClose: () => void
  run: (action: StaffOrderActionInput) => Promise<StaffOrderDetail | null>
}) {
  const [payer, setPayer] = useState<Payer>('kurir')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setPayer(order.deliveryFee === null ? 'kurir' : order.deliveryFee === 0 ? 'radnja' : 'iznos')
    setAmount(order.deliveryFee ? String(order.deliveryFee) : '')
    setError(null)
    // početne vrednosti se uzimaju samo pri otvaranju
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function save() {
    if (busy) return
    const fee = payer === 'kurir' ? null : payer === 'radnja' ? 0 : Number(amount.replace(',', '.'))
    if (fee !== null && payer === 'iznos' && !(fee > 0)) {
      setError('Upišite iznos dostave.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (await run({ action: 'delivery_fee', deliveryFee: fee })) onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const options: { value: Payer; label: string; hint: string }[] = [
    { value: 'kurir', label: 'Kupac plaća kuriru', hint: 'Po cenovniku kurirske službe, van našeg iznosa.' },
    { value: 'radnja', label: 'Plaća radnja', hint: 'Kupcu piše da je dostava besplatna.' },
    { value: 'iznos', label: 'Kupac plaća nama', hint: 'Dodaje se na iznos koji kurir naplaćuje.' },
  ]

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title="Dostava"
      size="sm"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={pultButton('ghost')}>
            Odustani
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className={pultButton('primary')}>
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            Sačuvaj
          </button>
        </>
      }
    >
      <div role="radiogroup" aria-label="Ko plaća dostavu" className="space-y-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={payer === option.value}
            onClick={() => setPayer(option.value)}
            className={`block w-full rounded-2xl px-4 py-3 text-left ring-inset transition ${PULT_FOCUS} ${
              payer === option.value ? 'bg-leaf-50 ring-2 ring-leaf-600' : 'bg-white ring-1 ring-forest-900/15 hover:ring-forest-900/30'
            }`}
          >
            <span className="block text-[15px] font-bold text-forest-900">{option.label}</span>
            <span className="block text-[13px] leading-snug text-forest-900/60">{option.hint}</span>
          </button>
        ))}
      </div>
      {payer === 'iznos' ? (
        <div className="mt-3">
          <label htmlFor="dostava-iznos" className="sr-only">
            Iznos dostave u dinarima
          </label>
          <input
            id="dostava-iznos"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Iznos u dinarima"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={PULT_INPUT}
          />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
