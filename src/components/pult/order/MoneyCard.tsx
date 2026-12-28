'use client'

// Novac: šta kupac plaća, da li je račun iskucan u kasi i da li je otkupnina stigla na račun.
import { BadgeCheck, Loader2, Receipt } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '@/components/admin/ui'
import { errorMessage } from '@/lib/shop/api-client'
import { belgradeDay, formatDate, formatRsd, formatTime } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { PULT_CARD, PULT_INPUT, pultButton } from '../shared'

function Row({ label, value, strike }: { label: string; value: string; strike?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[15px] text-forest-900/75">
      <span>{label}</span>
      <span className={`font-bold tabular-nums ${strike ? 'text-forest-900/50 line-through' : 'text-forest-900'}`}>{value}</span>
    </div>
  )
}

function deliveryText(order: StaffOrderDetail): string {
  if (order.deliveryFee === null) return 'kupac plaća kuriru'
  return order.deliveryFee === 0 ? 'besplatna' : formatRsd(order.deliveryFee)
}

export function MoneyCard({
  order,
  owner,
  run,
  onDeliveryFee,
}: {
  order: StaffOrderDetail
  owner: boolean
  run: (action: StaffOrderActionInput) => Promise<StaffOrderDetail | null>
  /** vlasnik menja cenu dostave (null = ne može u ovom koraku) */
  onDeliveryFee: (() => void) | null
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [number, setNumber] = useState('')
  const kurir = order.deliveryMethod === 'kurir'
  const changed = Math.abs(order.subtotal - order.originalSubtotal) >= 0.5
  const working = order.status !== 'nova' && order.status !== 'otkazana'
  const cod = kurir && order.paymentMethod === 'pouzece' && order.status === 'isporucena'

  async function act(action: StaffOrderActionInput) {
    if (busy) return
    setBusy(true)
    try {
      await run(action)
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Iznos" className={`${PULT_CARD} p-4`}>
      <div className="space-y-1.5">
        {changed ? <Row label="Prvobitno poručeno" value={formatRsd(order.originalSubtotal)} strike /> : null}
        <Row label="Artikli" value={formatRsd(order.subtotal)} />
        {kurir ? (
          <div className="flex items-baseline justify-between gap-3 text-[15px] text-forest-900/75">
            <span>
              Dostava
              {onDeliveryFee ? (
                <button type="button" onClick={onDeliveryFee} className="ml-2 font-bold text-leaf-700 underline-offset-2 hover:underline">
                  izmeni
                </button>
              ) : null}
            </span>
            <span className="font-bold text-forest-900">{deliveryText(order)}</span>
          </div>
        ) : null}
        {order.refundAmount ? <Row label="Vraćeno kupcu" value={`−${formatRsd(order.refundAmount)}`} /> : null}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-forest-900/[0.07] pt-3">
        <span className="text-base font-extrabold text-forest-900">{kurir ? 'Kurir naplaćuje' : 'Naplata u radnji'}</span>
        <span className="text-[26px] font-extrabold leading-none tabular-nums tracking-tight text-forest-900">{formatRsd(order.total)}</span>
      </div>

      {working ? (
        <div className="mt-4 border-t border-forest-900/[0.07] pt-3">
          {order.receiptAt ? (
            <div className="flex items-center gap-2.5">
              <BadgeCheck className="h-6 w-6 shrink-0 text-leaf-700" aria-hidden="true" />
              <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-forest-900">
                Iskucano u kasi
                <span className="block text-sm font-medium text-forest-900/60">
                  {formatDate(order.receiptAt)} u {formatTime(order.receiptAt)}
                  {order.receiptNumber ? `, račun ${order.receiptNumber}` : ''}
                </span>
              </p>
              <button type="button" onClick={() => void act({ action: 'receipt', done: false })} disabled={busy} className={pultButton('ghost', 'min-h-[44px] px-3 text-sm')}>
                Poništi
              </button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                void act({ action: 'receipt', done: true, receiptNumber: number.trim() || null })
              }}
              className="flex gap-2"
            >
              <label htmlFor="racun-broj" className="sr-only">
                Broj računa sa kase
              </label>
              <input
                id="racun-broj"
                autoComplete="off"
                maxLength={60}
                placeholder="Broj računa"
                value={number}
                onChange={(event) => setNumber(event.target.value)}
                className={`${PULT_INPUT} min-w-0 flex-1`}
              />
              <button type="submit" disabled={busy} className={pultButton('secondary', 'shrink-0 px-4')}>
                {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : <Receipt className="h-5 w-5" aria-hidden="true" />}
                Iskucano
              </button>
            </form>
          )}
        </div>
      ) : null}

      {cod ? (
        <div className="mt-3 flex items-center gap-2.5 border-t border-forest-900/[0.07] pt-3">
          <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-forest-900">
            {order.codPaidAt ? 'Otkupnina je stigla' : 'Otkupnina još nije stigla'}
            <span className="block text-sm font-medium text-forest-900/60">
              {order.codPaidAt
                ? `${formatRsd(order.codPaidAmount)}, ${formatDate(`${order.codPaidAt}T12:00:00Z`)}`
                : 'Čeka se uplata na račun radnje.'}
            </span>
          </p>
          {owner ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void act({ action: 'cod_paid', amount: null, paidAt: order.codPaidAt ? null : belgradeDay() })}
              className={pultButton(order.codPaidAt ? 'ghost' : 'soft', 'min-h-[44px] shrink-0 px-3.5 text-sm')}
            >
              {order.codPaidAt ? 'Poništi' : 'Stigla je danas'}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
