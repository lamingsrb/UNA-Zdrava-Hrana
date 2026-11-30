'use client'

// Ekran jedne porudžbine u Pultu: radnica kuca artikle na kasi, štiklira spakovano, meri artikle na
// meru i pomera porudžbinu kroz korake. Server proverava svako pravilo — poruke servera se
// prikazuju doslovno (na srpskom su). Na telefonu je glavno dugme zalepljeno za dno ekrana.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  History,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Printer,
  RotateCcw,
  Store,
  Truck,
  User,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Modal, useConfirm, useToast } from '@/components/admin/ui'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiGet, apiPost, errorMessage, isAbortError, isShopApiError } from '@/lib/shop/api-client'
import {
  formatDateTime,
  formatPhoneDisplay,
  formatRsd,
  formatTime,
  itemsLabel,
  orderCodeLabel,
  plural,
  timeAgo,
} from '@/lib/shop/format'
import { allowedTransitions, previousStatus, statusLabel } from '@/lib/shop/order-status'
import type { OrderItemView, OrderStatus, StaffOrderDetail } from '@/lib/shop/types'
import { OrderItemRow } from './OrderItemRow'
import { useServerNow } from './PultLiveProvider'
import { handleAuthError } from './client'
import {
  PULT_CARD,
  PULT_FOCUS,
  PULT_HOME,
  PULT_INPUT,
  PULT_LABEL,
  WAIT_PILL,
  customerName,
  orderApiPath,
  paymentLabel,
  pultButton,
  pultSlipPath,
  waitTone,
  type PultAction,
  type PultButtonVariant,
} from './shared'

const REFRESH_MS = 20000

interface PrimaryAction {
  to: OrderStatus
  label: string
  variant: PultButtonVariant
  icon: ReactNode
}

function primaryFor(order: StaffOrderDetail): PrimaryAction | null {
  const kurir = order.deliveryMethod === 'kurir'
  let action: PrimaryAction | null = null
  if (order.status === 'nova') {
    action = { to: 'u_pripremi', label: 'Preuzmi porudžbinu', variant: 'honey', icon: <User className="h-6 w-6" aria-hidden="true" /> }
  } else if (order.status === 'u_pripremi') {
    action = { to: 'spakovana', label: 'Spakovano', variant: 'leaf', icon: <PackageCheck className="h-6 w-6" aria-hidden="true" /> }
  } else if (order.status === 'spakovana') {
    action = kurir
      ? { to: 'poslata', label: 'Predato kuriru', variant: 'primary', icon: <Truck className="h-6 w-6" aria-hidden="true" /> }
      : { to: 'isporucena', label: 'Kupac preuzeo', variant: 'primary', icon: <Store className="h-6 w-6" aria-hidden="true" /> }
  } else if (order.status === 'poslata') {
    action = { to: 'isporucena', label: 'Isporučeno', variant: 'primary', icon: <PackageCheck className="h-6 w-6" aria-hidden="true" /> }
  }
  if (action && allowedTransitions(order.status, order.deliveryMethod).indexOf(action.to) < 0) return null
  return action
}

function eventText(event: StaffOrderDetail['events'][number], order: StaffOrderDetail): string {
  if (event.kind === 'status' && event.toStatus) {
    const label = statusLabel(event.toStatus, order.deliveryMethod)
    return event.message ? `${label} — ${event.message}` : label
  }
  return event.message || 'Izmena porudžbine'
}

export function PultOrderScreen({
  initialOrder,
  staffId,
  defaultCourierName,
}: {
  initialOrder: StaffOrderDetail
  staffId: string
  /** naziv kurirske službe iz podešavanja (predlog u formi za predaju kuriru) */
  defaultCourierName: string | null
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()
  const now = useServerNow(30000)

  const [order, setOrder] = useState<StaffOrderDetail>(initialOrder)
  const [busyItems, setBusyItems] = useState<Record<string, true>>({})
  const [statusBusy, setStatusBusy] = useState<OrderStatus | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [courierName, setCourierName] = useState(initialOrder.courierName || defaultCourierName || '')
  const [trackingNumber, setTrackingNumber] = useState(initialOrder.trackingNumber || '')
  const [note, setNote] = useState(initialOrder.internalNote || '')
  const [noteBusy, setNoteBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const code = order.code
  const pendingRef = useRef(0)
  // svaka izmena povećava verziju; osvežavanje koje je krenulo pre izmene ne sme da je pregazi
  const versionRef = useRef(0)
  const overlapRef = useRef(false)
  const noteDirtyRef = useRef(false)
  const courierDirtyRef = useRef(false)

  const applyFresh = useCallback((fresh: StaffOrderDetail) => {
    setOrder(fresh)
    if (!noteDirtyRef.current) setNote(fresh.internalNote || '')
    if (!courierDirtyRef.current) {
      if (fresh.courierName) setCourierName(fresh.courierName)
      setTrackingNumber(fresh.trackingNumber || '')
    }
  }, [])

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      if (pendingRef.current > 0) return
      const version = versionRef.current
      setRefreshing(true)
      try {
        const fresh = await apiGet<StaffOrderDetail>(orderApiPath(code), signal)
        if (pendingRef.current === 0 && versionRef.current === version) applyFresh(fresh)
      } catch (err) {
        if (isAbortError(err)) return
        handleAuthError(err)
      } finally {
        setRefreshing(false)
      }
    },
    [code, applyFresh],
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

  /** Šalje radnju; vraća svež detalj ili null (greška je prijavljena / preusmereno na prijavu). */
  const send = useCallback(
    async (action: PultAction): Promise<StaffOrderDetail | null> => {
      pendingRef.current += 1
      versionRef.current += 1
      if (pendingRef.current > 1) overlapRef.current = true
      try {
        const fresh = await apiPost<StaffOrderDetail>(orderApiPath(code), action)
        pendingRef.current -= 1
        if (pendingRef.current === 0) {
          if (overlapRef.current) {
            overlapRef.current = false
            void reload()
          } else {
            applyFresh(fresh)
          }
        }
        return fresh
      } catch (err) {
        pendingRef.current -= 1
        // 409/404: neko je u međuvremenu promenio porudžbinu — ekran odmah prikazuje stvarno stanje
        const conflict = isShopApiError(err) && (err.status === 409 || err.status === 404)
        if (pendingRef.current === 0 && (overlapRef.current || conflict)) {
          overlapRef.current = false
          void reload()
        }
        if (handleAuthError(err)) return null
        throw err
      }
    },
    [code, applyFresh, reload],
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
    setOrder((current) => ({
      ...current,
      items: current.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }))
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

  async function toggleMissing(item: OrderItemView, missing: boolean) {
    if (missing) {
      const yes = await confirm({
        title: 'Nema na stanju?',
        description: `„${item.name}" neće biti spakovan ni naplaćen, a iznos porudžbine se umanjuje. Kupac to vidi na stranici za praćenje.`,
        confirmLabel: 'Da, nema ga',
        cancelLabel: 'Odustani',
        tone: 'danger',
      })
      if (!yes) return
    }
    markItemBusy(item.id, true)
    try {
      const fresh = await send({ action: 'item_missing', itemId: item.id, missing })
      if (fresh) toast.info(missing ? 'Označeno: nema na stanju' : 'Artikal je vraćen u porudžbinu', `Novi iznos: ${formatRsd(fresh.total)}`)
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      markItemBusy(item.id, false)
    }
  }

  async function saveWeight(item: OrderItemView, kg: number | null): Promise<boolean> {
    markItemBusy(item.id, true)
    try {
      const fresh = await send({ action: 'item_weight', itemId: item.id, packedQuantity: kg })
      return fresh !== null
    } catch (err) {
      toast.error('Težina nije sačuvana', errorMessage(err))
      return false
    } finally {
      markItemBusy(item.id, false)
    }
  }

  async function changeStatus(to: OrderStatus, reason?: string | null): Promise<boolean> {
    if (statusBusy) return false
    setStatusBusy(to)
    setActionError(null)
    try {
      // predaja kuriru: prvo sačuvaj kurira i broj pošiljke ako su upisani/izmenjeni
      if (to === 'poslata') {
        const name = courierName.trim() || null
        const number = trackingNumber.trim() || null
        if (name !== (order.courierName || null) || number !== (order.trackingNumber || null)) {
          const saved = await send({ action: 'courier', courierName: name, trackingNumber: number })
          if (!saved) return false
          courierDirtyRef.current = false
        }
      }
      // šalje se i status sa ekrana: ako ga je druga radnica u međuvremenu promenila, server vraća 409
      const from = order.status
      const fresh = await send(reason ? { action: 'set_status', from, to, reason } : { action: 'set_status', from, to })
      if (!fresh) return false
      toast.success(`${orderCodeLabel(fresh.code)}: ${statusLabel(fresh.status, fresh.deliveryMethod)}`)
      return true
    } catch (err) {
      const message = errorMessage(err)
      setActionError(message)
      toast.error('Korak nije promenjen', message)
      return false
    } finally {
      setStatusBusy(null)
    }
  }

  async function runPrimary(action: PrimaryAction) {
    if (action.to === 'spakovana') {
      const weightless = order.items.filter((it) => it.status === 'ok' && it.unit === 'kg' && it.packedQuantity === null)
      if (weightless.length > 0) {
        const yes = await confirm({
          title: 'Težina nije upisana',
          description: `Za ${weightless.length} ${plural(weightless.length, 'artikal', 'artikla', 'artikala')} na meru nije upisana izmerena težina, pa iznos ostaje po poručenoj količini. Nastaviti?`,
          confirmLabel: 'Nastavi',
          cancelLabel: 'Upisaću težinu',
          tone: 'honey',
        })
        if (!yes) return
      }
    }
    await changeStatus(action.to)
  }

  async function stepBack() {
    const prev = previousStatus(order.status, order.deliveryMethod)
    if (!prev) return
    const yes = await confirm({
      title: 'Vratiti korak?',
      description: `Porudžbina se vraća u „${statusLabel(prev, order.deliveryMethod)}".`,
      confirmLabel: 'Vrati korak',
      cancelLabel: 'Odustani',
      tone: 'honey',
    })
    if (yes) await changeStatus(prev)
  }

  async function markReturned() {
    const yes = await confirm({
      title: 'Pošiljka je vraćena?',
      description: 'Označite ovo kada se paket vrati u radnju (kupac ga nije preuzeo).',
      confirmLabel: 'Da, vraćena je',
      cancelLabel: 'Odustani',
      tone: 'danger',
    })
    if (yes) await changeStatus('vracena')
  }

  async function submitCancel() {
    const reason = cancelReason.trim()
    if (reason.length < 3) {
      setCancelError('Upišite razlog — kupac će ga videti na stranici porudžbine.')
      return
    }
    setCancelError(null)
    const okDone = await changeStatus('otkazana', reason)
    if (okDone) {
      setCancelOpen(false)
      setCancelReason('')
    }
  }

  async function saveNote() {
    if (noteBusy) return
    setNoteBusy(true)
    try {
      const fresh = await send({ action: 'note', internalNote: note.trim() || null })
      if (fresh) {
        noteDirtyRef.current = false
        toast.success('Napomena je sačuvana')
      }
    } catch (err) {
      toast.error('Napomena nije sačuvana', errorMessage(err))
    } finally {
      setNoteBusy(false)
    }
  }

  // ---------- izvedeni podaci ----------
  const kurir = order.deliveryMethod === 'kurir'
  const editable = order.status === 'nova' || order.status === 'u_pripremi'
  const okItems = order.items.filter((it) => it.status === 'ok')
  const pickedCount = okItems.filter((it) => it.picked).length
  const allPicked = okItems.length > 0 && pickedCount === okItems.length
  const pct = okItems.length > 0 ? Math.round((pickedCount / okItems.length) * 100) : 0
  const primary = primaryFor(order)
  const transitions = allowedTransitions(order.status, order.deliveryMethod)
  const prev = previousStatus(order.status, order.deliveryMethod)
  const canGoBack = prev !== null && transitions.indexOf(prev) >= 0
  const canCancel = transitions.indexOf('otkazana') >= 0
  const canReturn = transitions.indexOf('vracena') >= 0
  const wait = waitTone(order.createdAt, order.status, now)
  const age = now === null ? formatTime(order.createdAt) : timeAgo(order.createdAt, now)
  const amountChanged = Math.abs(order.subtotal - order.originalSubtotal) >= 0.01
  const collectLabel = kurir ? 'Za naplatu pouzećem' : 'Za naplatu u radnji'
  const noteChanged = (note.trim() || null) !== (order.internalNote || null)

  // dok se čuva težina ili štiklira stavka, korak čeka (inače bi video staru težinu)
  const itemsSaving = Object.keys(busyItems).length > 0
  const primaryButton = primary ? (
    <button
      type="button"
      data-testid="pult-next-action"
      onClick={() => void runPrimary(primary)}
      disabled={statusBusy !== null || itemsSaving}
      className={pultButton(primary.variant, 'w-full text-xl')}
    >
      {statusBusy === primary.to ? <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" /> : primary.icon}
      {primary.label}
    </button>
  ) : null

  const progress =
    editable && okItems.length > 0 ? (
      <div>
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-ink/80">
            Spakovano {pickedCount} od {okItems.length}
          </span>
          <span className="tabular-nums text-ink/55">{pct}%</span>
        </div>
        <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-ink/[0.07]">
          <motion.div
            className={`h-full rounded-full ${allPicked ? 'bg-leaf-500' : 'bg-sky-500'}`}
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={reduce ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
      </div>
    ) : null

  return (
    <div className="pb-36 lg:pb-0">
      {/* ---------- zaglavlje ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={PULT_HOME} className={pultButton('ghost', '-ml-3 px-3 text-base')}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          Porudžbine
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void reload()}
            aria-label="Osveži porudžbinu"
            title="Osveži porudžbinu"
            className={pultButton('secondary', 'w-14 px-0')}
          >
            <RotateCcw className={`h-5 w-5 ${refreshing ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <a
            href={pultSlipPath(code, true)}
            target="_blank"
            rel="noopener"
            data-testid="pult-print"
            className={pultButton('secondary', 'text-base')}
          >
            <Printer className="h-5 w-5" aria-hidden="true" />
            <span>
              Štampaj <span className="hidden sm:inline">otpremnicu</span>
            </span>
          </a>
        </div>
      </div>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[30px] font-bold leading-none tracking-tight text-ink sm:text-[32px]">
            {orderCodeLabel(code)}
          </h1>
          <StatusBadge status={order.status} method={order.deliveryMethod} size="lg" pulse={reduce ? false : undefined} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${WAIT_PILL[wait]}`}>
            <Clock className="h-4 w-4" aria-hidden="true" />
            {age}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-ink/75 ring-1 ring-inset ring-ink/10">
            {kurir ? <Truck className="h-4 w-4" aria-hidden="true" /> : <Store className="h-4 w-4" aria-hidden="true" />}
            {kurir ? 'Dostava kurirom' : 'Preuzimanje u radnji'}
          </span>
          <span className="text-ink/60">
            {paymentLabel(order.paymentMethod)} · {formatDateTime(order.createdAt)}
          </span>
        </div>
      </header>

      {order.status === 'otkazana' && order.cancelReason ? (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-stone-100 px-4 py-3 text-base text-stone-800 ring-1 ring-inset ring-stone-200">
          <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">Otkazana:</span> {order.cancelReason}
          </span>
        </p>
      ) : null}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* ---------- stavke ---------- */}
        <section aria-labelledby="stavke-naslov" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="stavke-naslov" className="text-xl font-bold text-ink">
              Artikli <span className="font-semibold text-ink/50">· {itemsLabel(order.items.length)}</span>
            </h2>
            {editable ? (
              <p className="text-sm text-ink/60">Otkucajte na kasi i dodirnite red kad je artikal spakovan.</p>
            ) : null}
          </div>

          {order.status === 'nova' ? (
            <p className="rounded-2xl bg-honey-50 px-4 py-3 text-sm leading-relaxed text-honey-900 ring-1 ring-inset ring-honey-200">
              Porudžbina je nova. Dodirnite <span className="font-semibold">„Preuzmi porudžbinu"</span> da drugi znaju da je
              pakujete — ili samo počnite da štiklirate artikle.
            </p>
          ) : null}

          <ul className="space-y-3">
            {order.items.map((item) => (
              <OrderItemRow
                key={item.id}
                item={item}
                editable={editable}
                busy={!!busyItems[item.id]}
                onPick={(it, picked) => void pick(it, picked)}
                onMissing={(it, missing) => void toggleMissing(it, missing)}
                onWeight={saveWeight}
              />
            ))}
          </ul>

          <div className={`${PULT_CARD} space-y-2 p-5`}>
            {amountChanged ? (
              <div className="flex items-center justify-between text-base text-ink/55">
                <span>Prvobitno poručeno</span>
                <span className="tabular-nums line-through">{formatRsd(order.originalSubtotal)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-base text-ink/75">
              <span>Artikli</span>
              <span className="font-semibold tabular-nums">{formatRsd(order.subtotal)}</span>
            </div>
            {kurir ? (
              <div className="flex items-center justify-between text-base text-ink/75">
                <span>Dostava</span>
                <span className="font-semibold tabular-nums">
                  {order.deliveryFee === null ? 'kupac plaća kuriru' : order.deliveryFee === 0 ? 'besplatna' : formatRsd(order.deliveryFee)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t border-ink/[0.07] pt-3">
              <span className="text-lg font-bold text-ink">{collectLabel}</span>
              <span className="font-display text-3xl font-bold tabular-nums text-ink">{formatRsd(order.total)}</span>
            </div>
            {order.hasWeighted ? (
              <p className="text-sm text-ink/60">Ima artikala na meru — iznos se ažurira kada upišete izmerenu težinu.</p>
            ) : null}
          </div>
        </section>

        {/* ---------- kupac, radnje, napomena, istorija ---------- */}
        <aside className="min-w-0 space-y-5 lg:sticky lg:top-24">
          <section aria-label="Kupac" className={`${PULT_CARD} p-5`}>
            <p className="text-2xl font-bold leading-tight text-ink">{customerName(order)}</p>
            {order.previousOrders > 0 ? (
              <p className="mt-1 text-sm font-semibold text-leaf-700">
                Stalni kupac · {order.previousOrders}{' '}
                {plural(order.previousOrders, 'ranija porudžbina', 'ranije porudžbine', 'ranijih porudžbina')}
              </p>
            ) : (
              <p className="mt-1 text-sm text-ink/55">Prva porudžbina</p>
            )}
            <a href={`tel:${order.phone}`} className={pultButton('secondary', 'mt-4 w-full justify-start text-lg')}>
              <Phone className="h-5 w-5 text-leaf-700" aria-hidden="true" />
              {formatPhoneDisplay(order.phone)}
            </a>
            {order.email ? <p className="mt-3 break-all text-sm text-ink/65">{order.email}</p> : null}
            {kurir ? (
              <p className="mt-3 flex items-start gap-2 text-base leading-snug text-ink/85">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-ink/50" aria-hidden="true" />
                <span>
                  {order.address || 'Adresa nije upisana'}
                  <br />
                  {[order.postalCode, order.city].filter(Boolean).join(' ')}
                </span>
              </p>
            ) : null}
            {order.note ? (
              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-honey-50 px-4 py-3 text-base leading-snug text-honey-950 ring-2 ring-inset ring-honey-300">
                <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-honey-700" aria-hidden="true" />
                <span>
                  <span className="block text-xs font-bold uppercase tracking-wider text-honey-800">Napomena kupca</span>
                  {order.note}
                </span>
              </p>
            ) : null}
            <p className="mt-4 flex items-center gap-2 border-t border-ink/[0.06] pt-3 text-sm text-ink/65">
              <User className="h-4 w-4" aria-hidden="true" />
              {order.assignedToName ? (
                <span>
                  Pakuje: <span className="font-semibold text-ink">{order.assignedToName}</span>
                  {order.assignedTo === staffId ? ' (vi)' : ''}
                </span>
              ) : (
                'Niko još nije preuzeo'
              )}
            </p>
          </section>

          {kurir && (order.status === 'spakovana' || order.status === 'poslata' || order.courierName || order.trackingNumber) ? (
            <section aria-labelledby="kurir-naslov" className={`${PULT_CARD} space-y-4 p-5`}>
              <h2 id="kurir-naslov" className="flex items-center gap-2 text-lg font-bold text-ink">
                <Truck className="h-5 w-5" aria-hidden="true" />
                Kurir
              </h2>
              {order.status === 'spakovana' ? (
                <>
                  <div>
                    <label htmlFor="kurir-sluzba" className={PULT_LABEL}>
                      Kurirska služba (nije obavezno)
                    </label>
                    <input
                      id="kurir-sluzba"
                      value={courierName}
                      maxLength={80}
                      autoComplete="off"
                      onChange={(event) => {
                        courierDirtyRef.current = true
                        setCourierName(event.target.value)
                      }}
                      className={PULT_INPUT}
                    />
                  </div>
                  <div>
                    <label htmlFor="kurir-broj" className={PULT_LABEL}>
                      Broj pošiljke (nije obavezno)
                    </label>
                    <input
                      id="kurir-broj"
                      value={trackingNumber}
                      maxLength={80}
                      autoComplete="off"
                      inputMode="text"
                      onChange={(event) => {
                        courierDirtyRef.current = true
                        setTrackingNumber(event.target.value)
                      }}
                      className={PULT_INPUT}
                    />
                  </div>
                  <p className="text-sm text-ink/60">Kupac vidi kurira i broj pošiljke na stranici za praćenje.</p>
                </>
              ) : (
                <dl className="space-y-2 text-base">
                  <div>
                    <dt className="text-sm text-ink/55">Kurirska služba</dt>
                    <dd className="font-semibold text-ink">{order.courierName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-ink/55">Broj pošiljke</dt>
                    <dd className="break-all font-semibold text-ink">{order.trackingNumber || '—'}</dd>
                  </div>
                </dl>
              )}
            </section>
          ) : null}

          <section aria-label="Radnje" className={`${PULT_CARD} space-y-3 p-5`}>
            {primaryButton || progress ? (
              // jedno dugme (jedan data-testid): na telefonu zalepljeno za dno ekrana, na širem ekranu ovde
              <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/10 bg-cream-50/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_32px_-18px_rgb(16_27_20/0.35)] backdrop-blur lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none print:hidden">
                <div className="mx-auto max-w-xl space-y-2.5 lg:max-w-none lg:space-y-3">
                  {progress}
                  {primaryButton}
                </div>
              </div>
            ) : null}
            {!primary ? (
              <p className="text-base text-ink/70">
                {order.status === 'isporucena'
                  ? 'Porudžbina je završena.'
                  : order.status === 'otkazana'
                    ? 'Porudžbina je otkazana.'
                    : order.status === 'vracena'
                      ? 'Pošiljka je vraćena u radnju.'
                      : 'Nema sledećeg koraka.'}
              </p>
            ) : null}
            <AnimatePresence>
              {actionError ? (
                <motion.p
                  key={actionError}
                  role="alert"
                  initial={reduce ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-base font-semibold text-rose-800 ring-1 ring-inset ring-rose-200"
                >
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  {actionError}
                </motion.p>
              ) : null}
            </AnimatePresence>
            {canGoBack || canCancel || canReturn ? (
              <div className="grid gap-2 border-t border-ink/[0.06] pt-3 sm:grid-cols-2 lg:grid-cols-1">
                {canGoBack ? (
                  <button
                    type="button"
                    onClick={() => void stepBack()}
                    disabled={statusBusy !== null}
                    className={pultButton('secondary', 'w-full text-base')}
                  >
                    <RotateCcw className="h-5 w-5" aria-hidden="true" />
                    Vrati korak
                  </button>
                ) : null}
                {canReturn ? (
                  <button
                    type="button"
                    onClick={() => void markReturned()}
                    disabled={statusBusy !== null}
                    className={pultButton('danger', 'w-full text-base')}
                  >
                    <RotateCcw className="h-5 w-5" aria-hidden="true" />
                    Pošiljka vraćena
                  </button>
                ) : null}
                {canCancel ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelError(null)
                      setCancelOpen(true)
                    }}
                    disabled={statusBusy !== null}
                    className={pultButton('danger', 'w-full text-base')}
                  >
                    <XCircle className="h-5 w-5" aria-hidden="true" />
                    Otkaži porudžbinu
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          <section aria-labelledby="napomena-naslov" className={`${PULT_CARD} p-5`}>
            <label id="napomena-naslov" htmlFor="interna-napomena" className="block text-lg font-bold text-ink">
              Interna napomena
            </label>
            <p className="mt-0.5 text-sm text-ink/55">Vide je samo radnice i vlasnik, ne i kupac.</p>
            <textarea
              id="interna-napomena"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => {
                noteDirtyRef.current = true
                setNote(event.target.value)
              }}
              placeholder="npr. Kupac traži da se pozove pre slanja"
              className="mt-3 block w-full rounded-2xl bg-white px-4 py-3 text-base text-ink ring-1 ring-inset ring-ink/15 transition placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-leaf-500"
            />
            <button
              type="button"
              onClick={() => void saveNote()}
              disabled={noteBusy || !noteChanged}
              className={pultButton('secondary', 'mt-3 w-full text-base')}
            >
              {noteBusy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Sačuvaj napomenu
            </button>
          </section>

          {order.events.length > 0 ? (
            <section aria-labelledby="istorija-naslov" className={`${PULT_CARD} p-5`}>
              <h2 id="istorija-naslov" className="flex items-center gap-2 text-lg font-bold text-ink">
                <History className="h-5 w-5" aria-hidden="true" />
                Istorija
              </h2>
              <ol className="mt-3 space-y-3">
                {order.events
                  .slice()
                  .reverse()
                  .slice(0, 12)
                  .map((event) => (
                    <li key={event.id} className="flex gap-3 text-sm">
                      <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-ink/25" />
                      <span className="min-w-0">
                        <span className="block font-semibold text-ink/85">{eventText(event, order)}</span>
                        <span className="block text-ink/55">
                          {formatDateTime(event.createdAt)}
                          {event.actorName ? ` · ${event.actorName}` : event.actorType === 'customer' ? ' · kupac' : ''}
                        </span>
                      </span>
                    </li>
                  ))}
              </ol>
            </section>
          ) : null}
        </aside>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => (statusBusy ? undefined : setCancelOpen(false))}
        title="Otkazati porudžbinu?"
        description="Kupac će videti razlog na stranici svoje porudžbine. Pre otkazivanja ga po mogućstvu pozovite."
        size="md"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setCancelOpen(false)} className={pultButton('ghost', 'text-base')}>
              Odustani
            </button>
            <button
              type="button"
              onClick={() => void submitCancel()}
              disabled={statusBusy !== null}
              className={pultButton('dangerSolid', 'text-base')}
            >
              {statusBusy === 'otkazana' ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Otkaži porudžbinu
            </button>
          </div>
        }
      >
        <label htmlFor="razlog-otkazivanja" className={PULT_LABEL}>
          Razlog otkazivanja
        </label>
        <textarea
          id="razlog-otkazivanja"
          rows={3}
          maxLength={300}
          value={cancelReason}
          data-autofocus=""
          onChange={(event) => {
            setCancelReason(event.target.value)
            if (cancelError) setCancelError(null)
          }}
          placeholder="npr. Artikli trenutno nisu na stanju — dogovoreno telefonom"
          aria-invalid={cancelError ? true : undefined}
          aria-describedby={cancelError ? 'razlog-greska' : undefined}
          className={`block w-full rounded-2xl bg-white px-4 py-3 text-base text-ink ring-1 ring-inset ring-ink/15 transition placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-leaf-500 ${PULT_FOCUS}`}
        />
        {cancelError ? (
          <p id="razlog-greska" role="alert" className="mt-2 text-sm font-semibold text-rose-700">
            {cancelError}
          </p>
        ) : null}
      </Modal>
    </div>
  )
}
