'use client'

// Ekran jedne porudžbine: od preuzimanja u rad do predaje kuriru. Isti ekran koriste radnica u Pultu i
// vlasnik u Kontrolnoj tabli (vlasnik ima i cenu dostave, otkupninu, vraćanje otkazane i brisanje podataka).
// Pravila proverava server, a njegove poruke se prikazuju doslovno.
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Loader2, MoreHorizontal, PackageCheck, Plus, Printer, Store, Truck, UserCheck, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, useConfirm, useToast } from '@/components/admin/ui'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiGet, apiPost, errorMessage, isAbortError, isShopApiError } from '@/lib/shop/api-client'
import { formatDateTime, formatQty, formatRsd, itemsLabel, keepUnits, orderCodeLabel, plural, timeAgo } from '@/lib/shop/format'
import { allowedTransitions, previousStatus, statusLabel } from '@/lib/shop/order-status'
import type { Carrier, OrderItemView, OrderStatus, StaffOrderDetail, StaffProduct, StaffRole } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { ProductSearch } from './ProductSearch'
import { usePultLive, useServerNow } from './PultLiveProvider'
import { QuantityInput } from './QuantityInput'
import { handleAuthError } from './client'
import { ClaimSheet } from './order/ClaimSheet'
import { CustomerCard } from './order/CustomerCard'
import { DeliveryFeeSheet } from './order/DeliveryFeeSheet'
import { DetailsForm } from './order/DetailsForm'
import { ItemSheet } from './order/ItemSheet'
import { MoneyCard } from './order/MoneyCard'
import { NoteCard } from './order/NoteCard'
import { OrderAlerts } from './order/OrderAlerts'
import { OrderItemRow } from './order/OrderItemRow'
import { OrderMenu, type MenuAction } from './order/OrderMenu'
import { ParcelCard } from './order/ParcelCard'
import { ReasonSheet } from './order/ReasonSheet'
import { ReturnSheet } from './order/ReturnSheet'
import {
  PULT_CARD,
  SUBSTITUTION_WISH,
  WAIT_PILL,
  orderApiPath,
  paymentLabel,
  pultButton,
  pultIconButton,
  pultSlipPath,
  pultWorksheetPath,
  waitTone,
  type PultButtonVariant,
} from './shared'

const REFRESH_MS = 20000

interface PrimaryAction {
  to: OrderStatus
  label: string
  variant: PultButtonVariant
  icon: LucideIcon
}

function primaryFor(order: StaffOrderDetail): PrimaryAction | null {
  const kurir = order.deliveryMethod === 'kurir'
  let action: PrimaryAction | null = null
  if (order.status === 'nova') action = { to: 'u_pripremi', label: 'Preuzmi porudžbinu', variant: 'honey', icon: UserCheck }
  else if (order.status === 'u_pripremi') action = { to: 'spakovana', label: 'Spakovano', variant: 'primary', icon: PackageCheck }
  else if (order.status === 'spakovana') {
    action = kurir
      ? { to: 'poslata', label: 'Predato kuriru', variant: 'primary', icon: Truck }
      : { to: 'isporucena', label: 'Kupac preuzeo', variant: 'primary', icon: Store }
  } else if (order.status === 'poslata') action = { to: 'isporucena', label: 'Isporučeno', variant: 'primary', icon: PackageCheck }
  if (action && allowedTransitions(order.status, order.deliveryMethod).indexOf(action.to) < 0) return null
  return action
}

function notReady(item: OrderItemView): boolean {
  return item.status === 'ok' && (!item.picked || (item.unit === 'kg' && item.packedQuantity === null))
}

export function PultOrderScreen({
  initialOrder,
  staff,
  carrier,
  defaultWeightG,
  backHref,
}: {
  initialOrder: StaffOrderDetail
  staff: { id: string; role: StaffRole }
  carrier: Carrier
  defaultWeightG: number
  backHref: string
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()
  const now = useServerNow(30000)
  const live = usePultLive()
  const owner = staff.role === 'admin'

  const [order, setOrder] = useState<StaffOrderDetail>(initialOrder)
  const [busyItems, setBusyItems] = useState<Record<string, true>>({})
  const [statusBusy, setStatusBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [sheetItem, setSheetItem] = useState<string | null>(null)
  const [panel, setPanel] = useState<'menu' | 'cancel' | 'restore' | 'return' | 'claim' | 'details' | 'add' | 'fee' | null>(null)
  const [addProduct, setAddProduct] = useState<StaffProduct | null>(null)
  const [addQuantity, setAddQuantity] = useState(1)
  const [adding, setAdding] = useState(false)

  const code = order.code
  const pendingRef = useRef(0)
  // svaka izmena povećava verziju; osvežavanje koje je krenulo pre izmene ne sme da je pregazi
  const versionRef = useRef(0)
  const overlapRef = useRef(false)

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (pendingRef.current > 0) return
      const version = versionRef.current
      try {
        const fresh = await apiGet<StaffOrderDetail>(orderApiPath(code), signal)
        if (pendingRef.current === 0 && versionRef.current === version) setOrder(fresh)
      } catch (err) {
        if (!isAbortError(err)) handleAuthError(err)
      }
    },
    [code],
  )

  // osvežavanje na 20 s dok je kartica vidljiva (druga radnica može da radi na istoj porudžbini)
  useEffect(() => {
    let timer = 0
    let controller: AbortController | null = null
    const tick = () => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        if (controller) controller.abort()
        controller = new AbortController()
        void reload(controller.signal)
      }
      timer = window.setTimeout(tick, REFRESH_MS)
    }
    timer = window.setTimeout(tick, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearTimeout(timer)
      if (controller) controller.abort()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [reload])

  /** Izvršava zahtev koji vraća svežu porudžbinu; null = preusmereno na prijavu. Greške idu pozivaocu. */
  const perform = useCallback(
    async (request: () => Promise<StaffOrderDetail>): Promise<StaffOrderDetail | null> => {
      pendingRef.current += 1
      versionRef.current += 1
      if (pendingRef.current > 1) overlapRef.current = true
      try {
        const fresh = await request()
        pendingRef.current -= 1
        if (pendingRef.current === 0) {
          if (overlapRef.current) {
            overlapRef.current = false
            void reload()
          } else {
            setOrder(fresh)
          }
        }
        return fresh
      } catch (err) {
        pendingRef.current -= 1
        // 409/404: neko je u međuvremenu promenio porudžbinu, pa ekran odmah prikazuje stvarno stanje
        const conflict = isShopApiError(err) && (err.status === 409 || err.status === 404)
        if (pendingRef.current === 0 && (overlapRef.current || conflict)) {
          overlapRef.current = false
          void reload()
        }
        if (handleAuthError(err)) return null
        throw err
      }
    },
    [reload],
  )

  const send = useCallback(
    (action: StaffOrderActionInput) => perform(() => apiPost<StaffOrderDetail>(orderApiPath(code), action)),
    [perform, code],
  )

  function markItemBusy(id: string, busy: boolean) {
    setBusyItems((current) => {
      const next = { ...current }
      if (busy) next[id] = true
      else delete next[id]
      return next
    })
  }

  function patchItem(id: string, patch: Partial<OrderItemView>) {
    setOrder((current) => ({ ...current, items: current.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }))
  }

  async function pick(item: OrderItemView, picked: boolean) {
    const before = { picked: item.picked, pickedAt: item.pickedAt }
    patchItem(item.id, { picked, pickedAt: picked ? new Date().toISOString() : null })
    markItemBusy(item.id, true)
    try {
      await send({ action: 'item_picked', itemId: item.id, picked })
    } catch (err) {
      patchItem(item.id, before)
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      markItemBusy(item.id, false)
    }
  }

  async function saveWeight(item: OrderItemView, kg: number | null, confirmed = false): Promise<boolean> {
    markItemBusy(item.id, true)
    try {
      const fresh = await send({ action: 'item_weight', itemId: item.id, packedQuantity: kg, confirmed: confirmed || undefined })
      if (!fresh) return false
      // izmereno znači i spakovano
      if (kg !== null && !item.picked) await send({ action: 'item_picked', itemId: item.id, picked: true })
      return true
    } catch (err) {
      const details = isShopApiError(err) ? (err.details as { reason?: string } | undefined) : undefined
      if (!confirmed && kg !== null && details && details.reason === 'weight_check') {
        markItemBusy(item.id, false)
        const yes = await confirm({
          title: `Izmereno ${formatQty(kg, 'kg')}?`,
          description: `Poručeno je ${formatQty(item.quantity, 'kg')}. Kupac bi platio ${formatRsd(Math.round(item.unitPrice * kg))} umesto ${formatRsd(Math.round(item.unitPrice * item.quantity))}.`,
          confirmLabel: 'Tačno je',
          cancelLabel: 'Ispraviću',
          tone: 'honey',
        })
        return yes ? saveWeight(item, kg, true) : false
      }
      toast.error('Težina nije sačuvana', errorMessage(err))
      return false
    } finally {
      markItemBusy(item.id, false)
    }
  }

  async function changeStatus(to: OrderStatus, reason?: string): Promise<boolean> {
    if (statusBusy) return false
    setStatusBusy(true)
    setActionError(null)
    try {
      // šalje se i status sa ekrana: ako ga je neko u međuvremenu promenio, server vraća 409
      const fresh = await send({ action: 'set_status', from: order.status, to, reason: reason || null })
      if (!fresh) return false
      live.refresh()
      return true
    } catch (err) {
      setActionError(errorMessage(err))
      return false
    } finally {
      setStatusBusy(false)
    }
  }

  /** Vodi do prve stavke koja nije gotova. */
  function showUnfinished(item: OrderItemView) {
    const row = document.querySelector(`[data-testid="pick-item-${item.id}"]`)
    if (row) row.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    const needsWeight = item.unit === 'kg' && item.packedQuantity === null
    toast.info(needsWeight ? 'Upišite težinu sa vage' : 'Još nije spakovano', item.name)
    const field = needsWeight ? document.getElementById(`tezina-${item.id}`) : null
    if (field) field.focus({ preventScroll: true })
  }

  async function runPrimary(action: PrimaryAction) {
    if (action.to === 'spakovana') {
      const waiting = order.items.filter(notReady)[0]
      if (waiting) {
        showUnfinished(waiting)
        return
      }
    }
    if ((action.to === 'poslata' || (action.to === 'isporucena' && order.deliveryMethod === 'preuzimanje')) && !order.receiptAt) {
      const yes = await confirm({
        title: 'Da li je račun iskucan u kasi?',
        description: `${formatRsd(order.subtotal)} za ${itemsLabel(order.itemCount)}. Bez računa roba izlazi iz radnje, a prodaja nije zabeležena.`,
        confirmLabel: 'Iskucan je',
        cancelLabel: 'Nije još',
      })
      if (!yes) return
      try {
        if (!(await send({ action: 'receipt', done: true }))) return
      } catch (err) {
        setActionError(errorMessage(err))
        return
      }
    }
    await changeStatus(action.to)
  }

  async function onMenu(action: MenuAction) {
    setPanel(null)
    if (action === 'cancel') return setPanel('cancel')
    if (action === 'restore') return setPanel('restore')
    if (action === 'return') return setPanel('return')
    if (action === 'claim') return setPanel('claim')
    if (action === 'back') {
      const prev = previousStatus(order.status, order.deliveryMethod)
      if (prev) await changeStatus(prev)
      return
    }
    if (action === 'returned') {
      const yes = await confirm({
        title: 'Paket se vratio u radnju?',
        description: 'Kupac ga nije preuzeo. Proverite robu pre nego što je vratite na policu.',
        confirmLabel: 'Vratio se',
        cancelLabel: 'Odustani',
        tone: 'danger',
      })
      if (yes) await changeStatus('vracena')
      return
    }
    const yes = await confirm(
      action === 'new_link'
        ? {
            title: 'Poništiti stari link?',
            description: 'Ko ima stari link više neće videti porudžbinu. Novi link kopirate iz istog menija.',
            confirmLabel: 'Poništi link',
            cancelLabel: 'Odustani',
          }
        : {
            title: 'Obrisati lične podatke?',
            description: 'Ime, telefon, adresa i napomene se brišu zauvek. Artikli i iznosi ostaju u evidenciji.',
            confirmLabel: 'Obriši',
            cancelLabel: 'Odustani',
            tone: 'danger',
          },
    )
    if (!yes) return
    try {
      if (await send({ action })) toast.success(action === 'new_link' ? 'Stari link više ne važi' : 'Lični podaci su obrisani')
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
    }
  }

  async function addItem() {
    if (!addProduct || adding) return
    setAdding(true)
    try {
      const fresh = await send({ action: 'item_add', productId: addProduct.id, quantity: addQuantity })
      if (fresh) {
        toast.success(`Dodato: ${addProduct.name}`, `Novi iznos ${formatRsd(fresh.total)}`)
        setPanel(null)
        setAddProduct(null)
      }
    } catch (err) {
      toast.error('Nije dodato', errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  // ---------- izvedeni podaci ----------
  const kurir = order.deliveryMethod === 'kurir'
  const editable = order.status === 'nova' || order.status === 'u_pripremi'
  const okItems = order.items.filter((it) => it.status === 'ok')
  const ready = okItems.filter((it) => !notReady(it)).length
  const allReady = okItems.length > 0 && ready === okItems.length
  const pct = okItems.length > 0 ? Math.round((ready / okItems.length) * 100) : 0
  const primary = primaryFor(order)
  const wait = waitTone(order.createdAt, order.status, now)
  const itemsSaving = Object.keys(busyItems).length > 0
  const names: Record<string, string> = {}
  order.items.forEach((it) => {
    names[it.id] = it.name
  })
  const activeItem = sheetItem ? order.items.filter((it) => it.id === sheetItem)[0] || null : null
  const canEditDetails = editable || order.status === 'spakovana'
  const printPath = editable ? pultWorksheetPath(code, true) : pultSlipPath(code, true)

  return (
    <div className={primary ? 'pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-0' : 'pb-8 lg:pb-0'}>
      {/* ---------- zaglavlje ---------- */}
      <div className="sticky top-0 z-30 -mx-4 flex h-14 items-center gap-1 bg-canvas/95 px-2 backdrop-blur-md sm:-mx-6 sm:px-4 lg:static lg:mx-0 lg:mb-3 lg:h-auto lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
        <Link href={backHref} aria-label="Nazad na porudžbine" className={pultIconButton('relative')}>
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          {live.counts && live.counts.nova > (order.status === 'nova' ? 1 : 0) ? (
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-honey-500 ring-2 ring-canvas" aria-label="Ima novih porudžbina" />
          ) : null}
        </Link>
        <h1 className="mr-1 shrink-0 text-xl font-extrabold tabular-nums tracking-tight text-forest-900 lg:text-2xl">{orderCodeLabel(code)}</h1>
        <StatusBadge status={order.status} method={order.deliveryMethod} className="min-w-0" />
        <span className="ml-auto" />
        <a href={printPath} target="_blank" rel="noopener" data-testid="pult-print" aria-label={editable ? 'Štampaj radni list' : 'Štampaj otpremnicu'} title={editable ? 'Štampaj radni list' : 'Štampaj otpremnicu'} className={pultIconButton()}>
          <Printer className="h-[22px] w-[22px]" aria-hidden="true" />
        </a>
        <button type="button" onClick={() => setPanel('menu')} aria-label="Još radnji" className={pultIconButton()}>
          <MoreHorizontal className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>

      <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-forest-900/65">
        <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold tabular-nums ${WAIT_PILL[wait]}`}>{now === null ? formatDateTime(order.createdAt) : timeAgo(order.createdAt, now)}</span>
        <span>
          {kurir ? 'Kurirom' : 'Preuzimanje u radnji'}, {paymentLabel(order.paymentMethod).toLowerCase()}
          {order.source === 'telefon' ? ', upisana telefonom' : ''}
        </span>
        {order.assignedToName ? (
          <span>
            Pakuje: {order.assignedToName}
            {order.assignedTo === staff.id ? ' (vi)' : ''}
          </span>
        ) : null}
      </p>

      <OrderAlerts order={order} />

      <div className="mt-3 flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5">
        {/* ---------- artikli ---------- */}
        <section aria-labelledby="stavke-naslov" className={`min-w-0 lg:order-none lg:col-start-1 lg:row-start-1 ${editable ? 'order-2' : 'order-4'}`}>
          <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
            <h2 id="stavke-naslov" className="text-base font-extrabold text-forest-900">
              {itemsLabel(okItems.length)}
            </h2>
            {editable ? <p className="text-right text-[13px] font-medium text-forest-900/55">Dodirnite kad je spakovano</p> : null}
          </div>
          <ul className="space-y-2">
            {order.items.map((item) => (
              <OrderItemRow
                key={item.id}
                item={item}
                replaces={item.replacesItemId ? names[item.replacesItemId] || null : null}
                editable={editable}
                busy={Boolean(busyItems[item.id])}
                onPick={(it, picked) => void pick(it, picked)}
                onWeight={(it, kg) => saveWeight(it, kg)}
                onMore={(it) => setSheetItem(it.id)}
              />
            ))}
          </ul>
          {editable ? (
            <div className="mt-2 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setAddProduct(null)
                  setPanel('add')
                }}
                className={pultButton('ghost', 'w-full border border-dashed border-forest-900/20')}
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                Dodaj artikal
              </button>
              <p className="px-1 text-[13px] font-medium text-forest-900/60">{SUBSTITUTION_WISH[order.substitution]}</p>
            </div>
          ) : null}
        </section>

        {/* ---------- sa strane: korak, kupac, novac, paket, napomena ---------- */}
        <aside className="contents lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-3">
          {primary || actionError ? (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-forest-900/[0.08] bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:sticky lg:top-[84px] lg:z-10 lg:rounded-[24px] lg:border-0 lg:p-4 lg:ring-1 lg:ring-forest-900/[0.07] print:hidden">
              <div className="mx-auto max-w-xl space-y-2.5 lg:max-w-none">
                {actionError ? (
                  <p role="alert" className="text-sm font-semibold leading-snug text-rose-700">
                    {actionError}
                  </p>
                ) : null}
                {editable && okItems.length > 0 ? (
                  <div className="flex items-center gap-3">
                    <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-forest-900/[0.08]">
                      <motion.div
                        className="h-full rounded-full bg-leaf-600"
                        initial={false}
                        animate={{ width: `${pct}%` }}
                        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 30 }}
                      />
                    </div>
                    <span className="shrink-0 text-sm font-extrabold tabular-nums text-forest-900">
                      {ready} od {okItems.length}
                    </span>
                  </div>
                ) : null}
                {primary ? (
                  <button
                    type="button"
                    data-testid="pult-next-action"
                    onClick={() => void runPrimary(primary)}
                    disabled={statusBusy || itemsSaving}
                    className={pultButton(primary.to === 'spakovana' && !allReady ? 'soft' : primary.variant, 'min-h-[56px] w-full text-lg')}
                  >
                    {statusBusy ? <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" /> : <primary.icon className="h-6 w-6" aria-hidden="true" />}
                    {primary.label}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="order-1 lg:order-none">
            <CustomerCard order={order} onEdit={canEditDetails ? () => setPanel('details') : null} />
          </div>
          {kurir ? (
            <div className="order-2 empty:hidden lg:order-none">
              <ParcelCard order={order} carrier={carrier} defaultWeightG={defaultWeightG} perform={perform} refresh={() => void reload()} />
            </div>
          ) : null}
          <div className="order-3 lg:order-none">
            <MoneyCard
              order={order}
              owner={owner}
              run={send}
              onDeliveryFee={owner && kurir && (editable || order.status === 'spakovana') ? () => setPanel('fee') : null}
            />
          </div>
          <div className="order-5 lg:order-none">
            <NoteCard order={order} run={send} />
          </div>
        </aside>
      </div>

      <ItemSheet item={activeItem} order={order} onClose={() => setSheetItem(null)} run={send} />
      <OrderMenu open={panel === 'menu'} order={order} owner={owner} onClose={() => setPanel(null)} onAction={(action) => void onMenu(action)} />
      <DetailsForm open={panel === 'details'} order={order} onClose={() => setPanel(null)} run={send} />
      <ReturnSheet open={panel === 'return'} order={order} onClose={() => setPanel(null)} run={send} />
      <ClaimSheet open={panel === 'claim'} order={order} onClose={() => setPanel(null)} onSaved={() => void reload()} />
      <DeliveryFeeSheet open={panel === 'fee'} order={order} onClose={() => setPanel(null)} run={send} />
      <ReasonSheet
        open={panel === 'cancel'}
        title="Otkazati porudžbinu?"
        description="Kupac vidi razlog na stranici svoje porudžbine. Ako možete, prvo ga pozovite."
        placeholder="npr. artikla više nema, dogovoreno telefonom"
        confirmLabel="Otkaži porudžbinu"
        danger
        onClose={() => setPanel(null)}
        onSubmit={async (reason) => {
          await send({ action: 'set_status', from: order.status, to: 'otkazana', reason })
          live.refresh()
        }}
      />
      <ReasonSheet
        open={panel === 'restore'}
        title="Vratiti porudžbinu u rad?"
        description="Vraća se u korak u kom je bila pre otkazivanja ili povrata."
        placeholder="npr. otkazana greškom"
        confirmLabel="Vrati u rad"
        onClose={() => setPanel(null)}
        onSubmit={async (reason) => {
          await send({ action: 'restore', reason })
          live.refresh()
        }}
      />
      <Modal
        open={panel === 'add'}
        onClose={() => (adding ? undefined : setPanel(null))}
        title={addProduct ? 'Koliko?' : 'Dodaj artikal'}
        footer={
          addProduct ? (
            <>
              <button type="button" onClick={() => setAddProduct(null)} disabled={adding} className={pultButton('ghost', 'mr-auto px-3')}>
                Nazad
              </button>
              <button type="button" onClick={() => void addItem()} disabled={adding} className={pultButton('primary')}>
                {adding ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
                Dodaj, {formatRsd(Math.round(addProduct.price * addQuantity))}
              </button>
            </>
          ) : undefined
        }
      >
        {addProduct ? (
          <div className="flex items-center justify-between gap-4 py-2">
            <div className="min-w-0">
              <p className="text-base font-bold leading-snug text-forest-900">{keepUnits(addProduct.name)}</p>
              <p className="text-sm text-forest-900/60">
                {formatRsd(addProduct.price)}
                {addProduct.unit === 'kg' ? ' za kg' : ' po komadu'}
              </p>
            </div>
            <QuantityInput id="dodata-kolicina" unit={addProduct.unit} value={addQuantity} onChange={setAddQuantity} label="Količina" />
          </div>
        ) : (
          <div className="min-h-[52vh] sm:min-h-[380px]">
            <ProductSearch
              onPick={(product) => {
                setAddProduct(product)
                setAddQuantity(product.unit === 'kom' ? 1 : product.minQty)
              }}
              isAdded={(id) => okItems.some((it) => it.productId === id)}
              autoFocus
              inputId="dodaj-artikal"
            />
          </div>
        )}
      </Modal>
    </div>
  )
}
