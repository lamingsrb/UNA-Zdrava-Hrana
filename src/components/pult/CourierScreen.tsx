'use client'

// Predaja kuriru: svi spakovani paketi na jednom mestu, brojevi pošiljaka, adresnice i jedan dodir da
// svi izabrani pređu u „Poslata" i dobiju spisak za potpis.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, ClipboardList, Loader2, Printer, Truck } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useApiData, useConfirm, useToast } from '@/components/admin/ui'
import { apiPost, errorMessage, withQuery } from '@/lib/shop/api-client'
import { formatDateTime, formatRsd, formatWeight, orderCodeLabel, plural } from '@/lib/shop/format'
import type { HandoverView } from '@/lib/shop/shipping'
import type { Carrier, StaffOrderDetail, StaffOrderListItem } from '@/lib/shop/types'
import { usePultLive, type PultOrdersResponse } from './PultLiveProvider'
import { handleAuthError } from './client'
import {
  HANDOVER_API,
  ORDERS_API,
  PULT_CARD,
  PULT_FOCUS,
  PULT_INPUT,
  PULT_LABEL,
  SHIPMENTS_API,
  customerName,
  pultButton,
  pultHandoverPath,
  pultLabelsPath,
  pultOrderPath,
} from './shared'

const LIST_PATH = withQuery(ORDERS_API, { status: 'spakovana', method: 'kurir', order: 'oldest', limit: 200 })
const REFRESH_MS = 15000

/** Zašto paket ne može kuriru (null = može). */
function blocker(order: StaffOrderListItem, carrier: Carrier): string | null {
  const parcel = order.shipment
  if (parcel && parcel.state !== 'saved') return parcel.state === 'failed' || parcel.state === 'review' ? 'Pošta nije primila paket' : 'Čeka se broj od Pošte'
  if (!parcel && carrier === 'post_express') return 'Nema adresnicu'
  return null
}

function ParcelNumber({
  order,
  defaultWeightG,
  onSaved,
}: {
  order: StaffOrderListItem
  defaultWeightG: number
  onSaved: (fresh: StaffOrderDetail) => void
}) {
  const toast = useToast()
  const current = (order.shipment && order.shipment.trackingNumber) || ''
  const [value, setValue] = useState(current)
  const [busy, setBusy] = useState(false)

  useEffect(() => setValue(current), [current])

  async function save() {
    const number = value.trim()
    if (busy || number === current) return
    setBusy(true)
    try {
      const fresh = order.shipment
        ? await apiPost<StaffOrderDetail>(`${SHIPMENTS_API}/${order.shipment.id}`, { action: 'number', trackingNumber: number || null })
        : await apiPost<StaffOrderDetail>(SHIPMENTS_API, { orderId: order.id, weightG: defaultWeightG, parcels: 1, note: null, trackingNumber: number })
      onSaved(fresh)
    } catch (err) {
      setValue(current)
      if (!handleAuthError(err)) toast.error('Broj nije sačuvan', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const id = `posiljka-${order.code}`
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        Broj pošiljke za {orderCodeLabel(order.code)}
      </label>
      <input
        id={id}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="done"
        maxLength={80}
        placeholder="Broj pošiljke"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          event.currentTarget.blur()
        }}
        className={`${PULT_INPUT} min-h-[44px] pr-11 text-[15px] tabular-nums`}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-leaf-700">
        {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : current && value.trim() === current ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" /> : null}
      </span>
    </div>
  )
}

export function CourierScreen({
  handovers,
  carrier,
  defaultWeightG,
  courierName,
  orderHref = pultOrderPath,
  heading = true,
  onHandedOver,
}: {
  handovers: HandoverView[]
  carrier: Carrier
  defaultWeightG: number
  courierName: string
  /** vlasnik porudžbinu otvara u Kontrolnoj tabli */
  orderHref?: (code: number) => string
  /** false kad je ekran deo druge stranice koja već ima naslov */
  heading?: boolean
  onHandedOver?: () => void
}) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()
  const live = usePultLive()
  const { data, error, loading, reload, setData } = useApiData<PultOrdersResponse>(LIST_PATH, { refreshMs: REFRESH_MS })
  const [skipped, setSkipped] = useState<Record<string, true>>({})
  const [courier, setCourier] = useState(courierName)
  const [busy, setBusy] = useState(false)

  const orders = useMemo(() => (data ? data.orders : []), [data])
  const chosen = orders.filter((order) => !skipped[order.id] && !blocker(order, carrier))
  const cod = chosen.reduce((sum, order) => sum + (order.shipment ? order.shipment.codAmount : order.total), 0)
  const weight = chosen.reduce((sum, order) => sum + (order.shipment ? order.shipment.weightG : defaultWeightG), 0)

  function toggle(id: string) {
    setSkipped((current) => {
      const next = { ...current }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  }

  function replace(fresh: StaffOrderDetail) {
    setData((current) => (current ? { ...current, orders: current.orders.map((o) => (o.id === fresh.id ? fresh : o)) } : current))
  }

  async function handOver() {
    if (busy || !chosen.length) return
    const noReceipt = chosen.filter((order) => !order.receiptAt)
    if (noReceipt.length) {
      const yes = await confirm({
        title: noReceipt.length === 1 ? 'Da li je račun iskucan?' : 'Da li su svi računi iskucani?',
        description: `U kasi nije označeno: ${noReceipt.map((order) => orderCodeLabel(order.code)).join(', ')}. Bez računa prodaja nije zabeležena.`,
        confirmLabel: 'Iskucano je',
        cancelLabel: 'Nije još',
      })
      if (!yes) return
    }
    setBusy(true)
    try {
      for (let i = 0; i < noReceipt.length; i++) {
        await apiPost(`${ORDERS_API}/${noReceipt[i].id}`, { action: 'receipt', done: true })
      }
      const { id } = await apiPost<{ id: number }>(HANDOVER_API, { orderIds: chosen.map((order) => order.id), courierName: courier.trim() || null })
      live.refresh()
      if (onHandedOver) onHandedOver()
      router.push(pultHandoverPath(id))
    } catch (err) {
      setBusy(false)
      if (!handleAuthError(err)) toast.error('Predaja nije upisana', errorMessage(err))
      void reload()
    }
  }

  return (
    <div className={chosen.length ? 'pb-24 lg:pb-0' : ''}>
      {heading ? (
        <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-forest-900">Predaja kuriru</h1>
          {orders.length ? (
            <span className="shrink-0 text-sm font-bold text-forest-900/60">
              {orders.length} {plural(orders.length, 'paket', 'paketa', 'paketa')}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
        <div className="min-w-0">
          {loading ? (
            <ul aria-hidden="true" className="space-y-2">
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-[92px] rounded-[22px] bg-forest-900/[0.05] motion-safe:animate-pulse" />
              ))}
            </ul>
          ) : error && !data ? (
            <div role="alert" className={`${PULT_CARD} p-6 text-center`}>
              <p className="text-base font-bold text-forest-900">{errorMessage(error, 'Paketi trenutno ne mogu da se učitaju.')}</p>
              <button type="button" onClick={() => void reload()} className={pultButton('primary', 'mt-4')}>
                Pokušaj ponovo
              </button>
            </div>
          ) : !orders.length ? (
            <div className="flex min-h-[34vh] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-[28px] bg-leaf-100 text-leaf-700">
                <Truck className="h-10 w-10" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-xl font-extrabold text-forest-900">Nema paketa za kurira</h2>
              <p className="mt-1.5 max-w-sm text-[15px] leading-relaxed text-forest-900/65">Kad porudžbinu označite kao spakovanu, pojavi se ovde.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              <AnimatePresence initial={false}>
                {orders.map((order) => {
                  const problem = blocker(order, carrier)
                  const selected = !problem && !skipped[order.id]
                  return (
                    <motion.li
                      key={order.id}
                      layout={reduce ? false : 'position'}
                      exit={{ opacity: 0 }}
                      className={`rounded-[22px] ring-1 transition-colors ${selected ? 'bg-white ring-leaf-400' : 'bg-white/60 ring-forest-900/[0.07]'}`}
                    >
                      <div className="flex items-stretch">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={selected}
                          aria-label={`${orderCodeLabel(order.code)}, ${customerName(order)}`}
                          disabled={Boolean(problem)}
                          onClick={() => toggle(order.id)}
                          className={`flex w-14 shrink-0 items-center justify-center rounded-l-[22px] ${PULT_FOCUS}`}
                        >
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-lg ring-2 ring-inset transition-colors ${
                              selected ? 'bg-leaf-700 text-white ring-leaf-700' : 'bg-white text-transparent ring-forest-900/20'
                            }`}
                          >
                            <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1 py-3 pr-4">
                          <Link href={orderHref(order.code)} className={`block rounded-lg ${PULT_FOCUS}`}>
                            <span className="flex items-baseline justify-between gap-3">
                              <span className="min-w-0 truncate text-base font-extrabold text-forest-900">{customerName(order)}</span>
                              <span className="shrink-0 text-base font-extrabold tabular-nums text-forest-900">{formatRsd(order.total)}</span>
                            </span>
                            <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm font-medium text-forest-900/65">
                              <span className="font-bold tabular-nums">{orderCodeLabel(order.code)}</span>
                              <span>· {order.city}</span>
                              <span>· {formatWeight(order.shipment ? order.shipment.weightG : defaultWeightG)}</span>
                              {order.shipment && order.shipment.labelPrintedAt ? <span>· adresnica odštampana</span> : null}
                            </span>
                          </Link>
                          {problem ? (
                            <p className="mt-1.5 text-sm font-bold text-rose-700">{problem}, otvorite porudžbinu</p>
                          ) : carrier === 'rucno' ? (
                            <div className="mt-2">
                              <ParcelNumber order={order} defaultWeightG={defaultWeightG} onSaved={replace} />
                            </div>
                          ) : (
                            <p className="mt-1 text-sm font-bold tabular-nums text-forest-900">{order.shipment ? order.shipment.trackingNumber : ''}</p>
                          )}
                        </div>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </div>

        <aside className="mt-5 space-y-3 lg:mt-0">
          {chosen.length ? (
            <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-forest-900/[0.08] bg-white px-4 py-3 lg:sticky lg:top-[84px] lg:rounded-[24px] lg:border-0 lg:p-4 lg:ring-1 lg:ring-forest-900/[0.07]">
              <div className="mx-auto max-w-xl lg:max-w-none">
                <p className="hidden text-[15px] font-semibold leading-snug text-forest-900/75 lg:block">
                  Izabrano {chosen.length} {plural(chosen.length, 'paket', 'paketa', 'paketa')}, {formatWeight(weight)}
                </p>
                <p className="hidden text-[26px] font-extrabold leading-tight tabular-nums tracking-tight text-forest-900 lg:block">{formatRsd(cod)}</p>
                <div className="hidden lg:mb-3 lg:mt-3 lg:block">
                  <label htmlFor="kurir-naziv" className={PULT_LABEL}>
                    Ko preuzima
                  </label>
                  <input id="kurir-naziv" value={courier} maxLength={80} autoComplete="off" placeholder="Kurirska služba" onChange={(event) => setCourier(event.target.value)} className={PULT_INPUT} />
                </div>
                <div className="flex gap-2 lg:flex-col-reverse">
                  <a href={pultLabelsPath(chosen.map((order) => order.id), true)} target="_blank" rel="noopener" className={pultButton('secondary', 'shrink-0 px-4')}>
                    <Printer className="h-5 w-5" aria-hidden="true" />
                    <span className="max-lg:sr-only">Adresnice</span>
                  </a>
                  <button type="button" onClick={() => void handOver()} disabled={busy} className={pultButton('primary', 'min-w-0 flex-1')}>
                    {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : <Truck className="h-5 w-5" aria-hidden="true" />}
                    <span className="whitespace-nowrap">Predato, {formatRsd(cod)}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {handovers.length ? (
            <section aria-labelledby="ranije-predaje" className={`${PULT_CARD} px-4 py-2`}>
              <h2 id="ranije-predaje" className="flex min-h-[44px] items-center gap-2 text-base font-extrabold text-forest-900">
                <ClipboardList className="h-5 w-5 text-forest-900/50" aria-hidden="true" />
                Ranije predaje
              </h2>
              <ul className="divide-y divide-forest-900/[0.06]">
                {handovers.map((h) => (
                  <li key={h.id}>
                    <Link href={pultHandoverPath(h.id)} className={`flex min-h-[56px] items-center gap-3 rounded-xl ${PULT_FOCUS}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold text-forest-900">{formatDateTime(h.createdAt)}</span>
                        <span className="block truncate text-sm text-forest-900/60">
                          {h.parcels} {plural(h.parcels, 'paket', 'paketa', 'paketa')}
                          {h.courierName ? `, ${h.courierName}` : ''}, {formatRsd(h.codTotal)}
                        </span>
                      </span>
                      <ArrowRight className="h-5 w-5 shrink-0 text-forest-900/35" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
