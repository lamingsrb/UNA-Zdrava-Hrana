'use client'

// Paket za kurira: masa, broj pošiljke, adresnica i kretanje. Uz uključenu Poštu broj dodeljuje ona,
// inače ga radnica prepiše sa nalepnice.
import { AlertTriangle, Copy, ExternalLink, Loader2, Printer, RefreshCw, Truck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useConfirm, useToast } from '@/components/admin/ui'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { formatDateTime, formatRsd, formatWeight } from '@/lib/shop/format'
import type { Carrier, StaffOrderDetail } from '@/lib/shop/types'
import { QuantityInput } from '../QuantityInput'
import { PULT_CARD, PULT_FOCUS, PULT_INPUT, PULT_LABEL, SHIPMENTS_API, pultButton, pultLabelsPath, weightInputValue, parseWeightKg } from '../shared'

const WAITING_MS = 4000
/** kutija, papir i traka preko težine same robe */
const PACKAGING_G = 150

function suggestedWeight(order: StaffOrderDetail, defaultWeightG: number): number {
  if (order.estimatedWeightG === null) return defaultWeightG
  return Math.ceil((order.estimatedWeightG + PACKAGING_G) / 100) * 100
}

export function ParcelCard({
  order,
  carrier,
  defaultWeightG,
  perform,
  refresh,
}: {
  order: StaffOrderDetail
  carrier: Carrier
  defaultWeightG: number
  /** izvršava zahtev koji vraća svežu porudžbinu (null = preusmereno na prijavu) */
  perform: (request: () => Promise<StaffOrderDetail>) => Promise<StaffOrderDetail | null>
  refresh: () => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const parcel = order.shipment
  const [weight, setWeight] = useState(() => weightInputValue(suggestedWeight(order, defaultWeightG) / 1000))
  const [parcels, setParcels] = useState(1)
  const [number, setNumber] = useState('')
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const refreshRef = useRef(refresh)
  refreshRef.current = refresh

  const waiting = Boolean(parcel && (parcel.state === 'queued' || parcel.state === 'preparing' || parcel.state === 'submitting'))
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => refreshRef.current(), WAITING_MS)
    return () => window.clearInterval(timer)
  }, [waiting])

  async function call(name: string, path: string, body: unknown, done?: string): Promise<boolean> {
    if (busy) return false
    setBusy(name)
    setError(null)
    try {
      const fresh = await perform(() => apiPost<StaffOrderDetail>(path, body))
      if (!fresh) return false
      if (done) toast.success(done)
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setBusy(null)
    }
  }

  async function create() {
    const kg = parseWeightKg(weight, 1)
    if (kg === null) {
      setError('Upišite masu paketa, npr. 1,2.')
      return
    }
    await call('create', SHIPMENTS_API, {
      orderId: order.id,
      weightG: Math.max(1, Math.round(kg * 1000)),
      parcels,
      note: note.trim() || null,
      trackingNumber: number.trim() || null,
    })
  }

  async function saveNumber() {
    if (!parcel) return
    const saved = await call('number', `${SHIPMENTS_API}/${parcel.id}`, { action: 'number', trackingNumber: number.trim() || null }, 'Broj pošiljke je sačuvan')
    if (saved) setEditing(false)
  }

  async function cancel() {
    if (!parcel) return
    const yes = await confirm({
      title: 'Poništiti paket?',
      description:
        parcel.carrier === 'post_express'
          ? 'Odštampanu adresnicu bacite. Novi paket dobija novi broj.'
          : 'Porudžbina ostaje spakovana, a masa i broj pošiljke se brišu.',
      confirmLabel: 'Poništi paket',
      cancelLabel: 'Zadrži',
      tone: 'danger',
    })
    if (yes) await call('cancel', `${SHIPMENTS_API}/${parcel.id}`, { action: 'cancel' }, 'Paket je poništen')
  }

  async function copyNumber(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success('Broj je kopiran')
    } catch {
      toast.info(value)
    }
  }

  const spinner = <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
  const open = order.status === 'spakovana'
  const manual = carrier === 'rucno'

  let body = null
  if (!parcel && open) {
    body = (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void create()
        }}
        className="space-y-3"
      >
        <div className="flex items-end gap-3">
          <div className="w-32">
            <label htmlFor="paket-masa" className={PULT_LABEL}>
              Masa (kg)
            </label>
            <input
              id="paket-masa"
              inputMode="decimal"
              autoComplete="off"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              className={`${PULT_INPUT} tabular-nums`}
            />
          </div>
          {manual ? (
            <div>
              <span className={PULT_LABEL}>Broj paketa</span>
              <div className="flex h-[52px] items-center">
                <QuantityInput id="paket-komada" unit="kom" value={parcels} max={20} onChange={setParcels} label="Broj paketa" />
              </div>
            </div>
          ) : null}
        </div>
        {manual ? (
          <div>
            <label htmlFor="paket-broj" className={PULT_LABEL}>
              Broj pošiljke sa nalepnice
            </label>
            <input
              id="paket-broj"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={80}
              placeholder="Može i kasnije"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              className={PULT_INPUT}
            />
          </div>
        ) : null}
        <div>
          <label htmlFor="paket-napomena" className={PULT_LABEL}>
            Napomena za kurira
          </label>
          <input
            id="paket-napomena"
            autoComplete="off"
            maxLength={200}
            placeholder="Nije obavezno"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={PULT_INPUT}
          />
        </div>
        <button type="submit" disabled={busy !== null} className={pultButton('secondary', 'w-full')}>
          {busy === 'create' ? spinner : null}
          {manual ? 'Sačuvaj paket' : 'Prijavi Pošti i napravi adresnicu'}
        </button>
      </form>
    )
  } else if (parcel && waiting) {
    body = (
      <p role="status" className="flex items-center gap-3 text-[15px] font-semibold text-forest-900">
        {spinner}
        Pošta proverava adresu i dodeljuje broj.
      </p>
    )
  } else if (parcel && (parcel.state === 'failed' || parcel.state === 'review')) {
    body = (
      <div className="space-y-3">
        <p role="alert" className="flex items-start gap-2.5 rounded-2xl bg-rose-100 px-3.5 py-3 text-[15px] font-semibold leading-snug text-rose-900">
          <AlertTriangle className="mt-px h-5 w-5 shrink-0" aria-hidden="true" />
          {parcel.errorMessage || 'Pošta nije primila pošiljku.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void cancel()} disabled={busy !== null} className={pultButton('secondary')}>
            Poništi
          </button>
          <button
            type="button"
            onClick={() => void call('retry', `${SHIPMENTS_API}/${parcel.id}`, { action: 'retry' })}
            disabled={busy !== null}
            className={pultButton('primary')}
          >
            {busy === 'retry' ? spinner : <RefreshCw className="h-5 w-5" aria-hidden="true" />}
            Ponovi
          </button>
        </div>
      </div>
    )
  } else if (parcel) {
    const canEditNumber = parcel.carrier === 'rucno' && (open || order.status === 'poslata')
    body = (
      <div className="space-y-3">
        {editing || (!parcel.trackingNumber && canEditNumber) ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void saveNumber()
            }}
            className="flex items-end gap-2"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor="paket-novi-broj" className={PULT_LABEL}>
                Broj pošiljke
              </label>
              <input
                id="paket-novi-broj"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={80}
                value={number}
                onChange={(event) => setNumber(event.target.value)}
                className={PULT_INPUT}
              />
            </div>
            <button type="submit" disabled={busy !== null || (!number.trim() && !parcel.trackingNumber)} className={pultButton('primary')}>
              {busy === 'number' ? spinner : null}
              Sačuvaj
            </button>
          </form>
        ) : parcel.trackingNumber ? (
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 break-all text-lg font-extrabold tabular-nums tracking-wide text-forest-900">{parcel.trackingNumber}</p>
            <button
              type="button"
              aria-label="Kopiraj broj pošiljke"
              onClick={() => void copyNumber(parcel.trackingNumber || '')}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-forest-900/60 hover:bg-forest-900/5 ${PULT_FOCUS}`}
            >
              <Copy className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <p className="text-[15px] font-medium text-forest-900/75">
          {formatWeight(parcel.weightG)}
          {parcel.parcels > 1 ? `, ${parcel.parcels} paketa` : ''}
          {parcel.codAmount > 0 ? `, otkupnina ${formatRsd(parcel.codAmount)}` : ''}
          {parcel.postage !== null ? `, poštarina ${formatRsd(parcel.postage)}` : ''}
        </p>
        {parcel.lastEventText ? (
          <p className="text-[15px] font-bold text-forest-900">
            {parcel.lastEventText}
            {parcel.lastEventAt ? <span className="font-medium text-forest-900/60"> · {formatDateTime(parcel.lastEventAt)}</span> : null}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {open || order.status === 'poslata' ? (
            <a href={pultLabelsPath([order.id], true)} target="_blank" rel="noopener" className={pultButton('secondary', 'min-w-0 flex-1')}>
              <Printer className="h-5 w-5 shrink-0" aria-hidden="true" />
              Adresnica
            </a>
          ) : null}
          {parcel.trackingUrl ? (
            <a href={parcel.trackingUrl} target="_blank" rel="noopener noreferrer" className={pultButton('secondary', 'min-w-0 flex-1')}>
              <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
              Prati
            </a>
          ) : null}
        </div>
        {canEditNumber || (open && !parcel.handedOverAt) ? (
          <div className="-mb-1 flex flex-wrap gap-1">
            {canEditNumber && parcel.trackingNumber && !editing ? (
              <button
                type="button"
                onClick={() => {
                  setNumber(parcel.trackingNumber || '')
                  setEditing(true)
                }}
                className={pultButton('ghost', 'min-h-[44px] px-3 text-sm')}
              >
                Ispravi broj
              </button>
            ) : null}
            {open && !parcel.handedOverAt ? (
              <button type="button" onClick={() => void cancel()} disabled={busy !== null} className={pultButton('ghost', 'min-h-[44px] px-3 text-sm text-rose-700 hover:text-rose-800')}>
                Poništi paket
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  } else {
    return null
  }

  return (
    <section aria-labelledby="paket-naslov" className={`${PULT_CARD} p-4`}>
      <h2 id="paket-naslov" className="mb-3 flex items-center gap-2 text-base font-extrabold text-forest-900">
        <Truck className="h-5 w-5 text-forest-900/50" aria-hidden="true" />
        Paket{order.courierName ? ` · ${order.courierName}` : ''}
      </h2>
      {body}
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </section>
  )
}
