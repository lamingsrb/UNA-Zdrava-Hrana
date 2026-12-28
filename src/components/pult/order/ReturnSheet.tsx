'use client'

// Povrat robe: šta je kupac vratio, zašto i koliko mu je novca vraćeno.
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, useToast } from '@/components/admin/ui'
import { errorMessage } from '@/lib/shop/api-client'
import { formatQty, formatRsd, keepUnits } from '@/lib/shop/format'
import type { OrderItemView, StaffOrderDetail } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { QuantityInput } from '../QuantityInput'
import { PULT_INPUT, PULT_LABEL, pultButton } from '../shared'

function sent(item: OrderItemView): number {
  const quantity = item.packedQuantity !== null ? item.packedQuantity : item.quantity
  return Math.round((quantity - (item.returnedQuantity || 0)) * 1000) / 1000
}

export function ReturnSheet({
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
  const toast = useToast()
  const [picked, setPicked] = useState<Record<string, number>>({})
  const [reason, setReason] = useState('')
  /** null = predloženi iznos (vrednost vraćene robe) */
  const [refund, setRefund] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setPicked({})
    setReason('')
    setRefund(null)
    setError(null)
  }, [open])

  const items = order.items.filter((item) => item.status === 'ok' && sent(item) > 0)
  const value = items.reduce((sum, item) => sum + Math.round(item.unitPrice * (picked[item.id] || 0)), 0)
  const chosen = items.filter((item) => picked[item.id] > 0)

  function toggle(item: OrderItemView) {
    setPicked((current) => {
      const next = { ...current }
      if (next[item.id]) delete next[item.id]
      else next[item.id] = sent(item)
      return next
    })
  }

  async function save() {
    if (busy) return
    const amount = refund === null ? value : Number(refund.replace(/\./g, '').replace(',', '.'))
    if (!chosen.length) return setError('Označite šta je vraćeno.')
    if (reason.trim().length < 3) return setError('Upišite razlog.')
    if (!(amount >= 0)) return setError('Iznos nije ispravan.')
    setBusy(true)
    setError(null)
    try {
      const fresh = await run({
        action: 'return_items',
        items: chosen.map((item) => ({ itemId: item.id, quantity: picked[item.id] })),
        reason: reason.trim(),
        refundAmount: amount,
      })
      if (fresh) {
        toast.success('Povrat je upisan')
        onClose()
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title="Povrat robe"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={pultButton('ghost')}>
            Odustani
          </button>
          <button type="button" onClick={() => void save()} disabled={busy} className={pultButton('primary')}>
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            Upiši povrat
          </button>
        </>
      }
    >
      <ul className="divide-y divide-forest-900/[0.06]">
        {items.map((item) => (
          <li key={item.id} className="flex min-h-[60px] items-center gap-3 py-2">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={Boolean(picked[item.id])}
                onChange={() => toggle(item)}
                className="h-6 w-6 shrink-0 rounded-md accent-leaf-700"
              />
              <span className="min-w-0">
                <span className="line-clamp-2 text-[15px] font-bold leading-snug text-forest-900">{keepUnits(item.name)}</span>
                <span className="text-[13px] text-forest-900/60">
                  {formatQty(sent(item), item.unit)}, {formatRsd(Math.round(item.unitPrice * sent(item)))}
                </span>
              </span>
            </label>
            {picked[item.id] && (item.unit === 'kg' || sent(item) > 1) ? (
              <QuantityInput
                id={`povrat-${item.id}`}
                unit={item.unit}
                value={picked[item.id]}
                reference={sent(item)}
                max={sent(item)}
                onChange={(quantity) => setPicked((current) => ({ ...current, [item.id]: Math.min(quantity, sent(item)) }))}
                label="Vraćena količina"
              />
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <div>
          <label htmlFor="povrat-razlog" className={PULT_LABEL}>
            Razlog
          </label>
          <input
            id="povrat-razlog"
            maxLength={300}
            autoComplete="off"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="npr. oštećeno pakovanje"
            className={PULT_INPUT}
          />
        </div>
        <div>
          <label htmlFor="povrat-iznos" className={PULT_LABEL}>
            Vraćeno novca (RSD)
          </label>
          <input
            id="povrat-iznos"
            inputMode="decimal"
            autoComplete="off"
            value={refund === null ? String(value) : refund}
            onChange={(event) => setRefund(event.target.value)}
            className={`${PULT_INPUT} tabular-nums`}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
