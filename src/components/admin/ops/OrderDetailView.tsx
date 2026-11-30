'use client'

// Kontrolna tabla — jedna porudžbina: svi prelazi iz allowedTransitions (napred, nazad, vraćena,
// otkazivanje sa obaveznim razlogom), kurir i broj pošiljke, interna napomena, zaduženje, stavke sa
// POS šiframa, kupac, iznosi (prvobitno i posle pakovanja) i istorija promena.
// Stavke se označavaju u Pultu. Sve izmene: POST /api/pult/porudzbine/{id} → ceo StaffOrderDetail.
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Hash,
  Mail,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Store,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { handleSessionError } from '@/components/admin/ui/session'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Chip,
  Field,
  IconButton,
  Modal,
  Panel,
  Select,
  TextArea,
  TextInput,
  buttonClasses,
  useConfirm,
  useToast,
} from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { apiGet, apiPost, errorMessage, isShopApiError } from '@/lib/shop/api-client'
import {
  deliveryMethodLabel,
  formatDateTime,
  formatPhoneDisplay,
  formatQty,
  formatRsd,
  orderCodeLabel,
  plural,
  timeAgo,
} from '@/lib/shop/format'
import {
  TONE_DARK,
  allowedTransitions,
  forwardFlow,
  isBackward,
  nextActionLabel,
  nextStatus,
  statusHint,
  statusLabel,
  statusTone,
} from '@/lib/shop/order-status'
import type { OrderEventView, OrderItemView, OrderStatus, StaffOrderDetail, StaffRole } from '@/lib/shop/types'
import { ACTOR_LABELS, PAYMENT_LABELS, ROLE_LABELS, eventKindLabel, initials } from './labels'
import { itemMotion } from './motion'

export interface AssignableStaff {
  id: string
  displayName: string
  role: StaffRole
}

type OrderAction =
  | { action: 'set_status'; from: OrderStatus; to: OrderStatus; reason: string | null }
  | { action: 'courier'; courierName: string | null; trackingNumber: string | null }
  | { action: 'note'; internalNote: string | null }
  | { action: 'assign'; staffId: string | null }

const POLL_MS = 30000
const REASON_MAX = 300
const NOTE_MAX = 1000
const COURIER_MAX = 80
const CANCEL_SUGGESTIONS = [
  'Kupac je odustao od porudžbine.',
  'Poručeni artikli trenutno nisu dostupni.',
  'Kupac nije dostupan na telefonu.',
]

function stepTimes(order: StaffOrderDetail): Record<OrderStatus, string | null> {
  return {
    nova: order.createdAt,
    u_pripremi: order.confirmedAt,
    spakovana: order.packedAt,
    poslata: order.shippedAt,
    isporucena: order.deliveredAt,
    vracena: order.returnedAt,
    otkazana: order.cancelledAt,
  }
}

function eventDot(event: OrderEventView): string {
  if (event.toStatus) return TONE_DARK[statusTone(event.toStatus)].dot
  if (event.actorType === 'customer') return 'bg-violet-300'
  return 'bg-cream-200/40'
}

export function OrderDetailView({
  initialOrder,
  team,
  currentStaffId,
  defaultCourierName,
}: {
  initialOrder: StaffOrderDetail
  /** aktivni članovi tima (isti izvor kao GET /api/admin/tim) */
  team: AssignableStaff[]
  currentStaffId: string
  /** naziv kurirske službe iz podešavanja — predlog za polje "Kurirska služba" */
  defaultCourierName: string | null
}) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const confirm = useConfirm()
  const orderId = initialOrder.id

  const [order, setOrder] = useState<StaffOrderDetail>(initialOrder)
  const [busy, setBusy] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [updatedAt, setUpdatedAt] = useState(() => Date.now())

  const [courierName, setCourierName] = useState(initialOrder.courierName || '')
  const [tracking, setTracking] = useState(initialOrder.trackingNumber || '')
  const [note, setNote] = useState(initialOrder.internalNote || '')
  const [assignDraft, setAssignDraft] = useState<string | null>(null)
  const savedRef = useRef({
    courierName: initialOrder.courierName || '',
    tracking: initialOrder.trackingNumber || '',
    note: initialOrder.internalNote || '',
  })

  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)

  const busyRef = useRef(false)
  const versionRef = useRef(0)

  // nova verzija porudžbine; polja koja korisnik nije menjao prate sačuvane vrednosti
  const applyOrder = useCallback((next: StaffOrderDetail) => {
    const saved = savedRef.current
    const fresh = {
      courierName: next.courierName || '',
      tracking: next.trackingNumber || '',
      note: next.internalNote || '',
    }
    setCourierName((value) => (value.trim() === saved.courierName ? fresh.courierName : value))
    setTracking((value) => (value.trim() === saved.tracking ? fresh.tracking : value))
    setNote((value) => (value.trim() === saved.note ? fresh.note : value))
    savedRef.current = fresh
    setOrder(next)
    setUpdatedAt(Date.now())
    setNow(Date.now())
  }, [])

  const reload = useCallback(
    async (manual: boolean) => {
      if (busyRef.current) return
      const version = versionRef.current
      if (manual) setRefreshing(true)
      try {
        const next = await apiGet<StaffOrderDetail>(`/api/pult/porudzbine/${orderId}`)
        if (version !== versionRef.current || busyRef.current) return
        applyOrder(next)
      } catch (err) {
        if (handleSessionError(err)) return
        if (manual) toast.error('Porudžbina nije osvežena', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
      } finally {
        if (manual) setRefreshing(false)
        setNow(Date.now())
      }
    },
    [applyOrder, orderId, toast],
  )

  const perform = useCallback(
    async (key: string, action: OrderAction, success: string): Promise<boolean> => {
      if (busyRef.current) return false
      busyRef.current = true
      versionRef.current += 1
      setBusy(key)
      let done = false
      let stale = false
      try {
        const next = await apiPost<StaffOrderDetail>(`/api/pult/porudzbine/${orderId}`, action)
        applyOrder(next)
        toast.success(success)
        done = true
      } catch (err) {
        if (handleSessionError(err)) return false
        toast.error('Izmena nije sačuvana', errorMessage(err, 'Pokušajte ponovo za trenutak.'))
        // neko je u međuvremenu promenio porudžbinu: ekran odmah prikazuje stvarno stanje
        stale = isShopApiError(err) && (err.status === 409 || err.status === 404)
      } finally {
        busyRef.current = false
        setBusy(null)
      }
      if (stale) void reload(false)
      return done
    },
    [applyOrder, orderId, reload, toast],
  )

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') void reload(false)
    }, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reload])

  const method = order.deliveryMethod
  const flow = forwardFlow(method)
  const currentIndex = flow.indexOf(order.status)
  const times = stepTimes(order)
  const transitions = allowedTransitions(order.status, method)
  const next = nextStatus(order.status, method)
  const forwardTo = next && transitions.indexOf(next) >= 0 ? next : null
  const backwardTargets = transitions.filter(
    (to) => to !== 'otkazana' && to !== 'vracena' && to !== forwardTo && isBackward(order.status, to, method),
  )
  const otherTargets = transitions.filter(
    (to) => to !== 'otkazana' && to !== 'vracena' && to !== forwardTo && backwardTargets.indexOf(to) < 0,
  )
  const canCancel = transitions.indexOf('otkazana') >= 0
  const canReturn = transitions.indexOf('vracena') >= 0
  const terminalNote = order.status === 'otkazana' || order.status === 'vracena'

  const okItems = order.items.filter((item) => item.status === 'ok')
  const missingCount = order.items.length - okItems.length
  const pickedOk = okItems.filter((item) => item.picked).length
  const unpicked = okItems.length - pickedOk
  const packBlocked = forwardTo === 'spakovana' && (okItems.length === 0 || unpicked > 0)
  const itemsEditable = order.status === 'nova' || order.status === 'u_pripremi'

  const courierDirty =
    courierName.trim() !== (order.courierName || '') || tracking.trim() !== (order.trackingNumber || '')
  const noteDirty = note.trim() !== (order.internalNote || '')
  const assignValue = assignDraft !== null ? assignDraft : order.assignedTo || ''
  const assigneeMissing = Boolean(order.assignedTo) && !team.some((member) => member.id === order.assignedTo)

  const events = useMemo(
    () =>
      order.events
        .slice()
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id),
    [order.events],
  )

  const customerName = `${order.firstName} ${order.lastName}`.trim() || 'Kupac'
  const subtotalChanged = Math.abs(order.originalSubtotal - order.subtotal) >= 0.005
  const isOtherBusy = (key: string) => busy !== null && busy !== key

  const goForward = async () => {
    if (!forwardTo) return
    // upisan (i još nesačuvan) broj pošiljke se računa — čuva se pre promene statusa, kao u Pultu
    if (forwardTo === 'poslata' && !tracking.trim()) {
      const proceed = await confirm({
        title: 'Pošiljka nema broj za praćenje',
        description: 'Broj pošiljke možete upisati i kasnije, u delu „Pošiljka“. Označiti porudžbinu kao poslatu?',
        confirmLabel: 'Označi kao poslatu',
        tone: 'honey',
      })
      if (!proceed) return
    }
    if (forwardTo === 'poslata' && courierDirty) {
      const saved = await perform(
        'courier',
        { action: 'courier', courierName: courierName.trim() || null, trackingNumber: tracking.trim() || null },
        'Podaci o pošiljci su sačuvani',
      )
      if (!saved) return
    }
    await perform(
      'forward',
      { action: 'set_status', from: order.status, to: forwardTo, reason: null },
      `Status: ${statusLabel(forwardTo, method)}`,
    )
  }

  const goTo = async (to: OrderStatus, backward: boolean) => {
    if (backward) {
      const proceed = await confirm({
        title: `Vratiti porudžbinu na „${statusLabel(to, method)}“?`,
        description: 'Koristite za ispravku greške. Kupac vidi trenutni status, a promena se beleži u istoriji.',
        confirmLabel: 'Vrati status',
        tone: 'honey',
      })
      if (!proceed) return
    }
    await perform(`to:${to}`, { action: 'set_status', from: order.status, to, reason: null }, `Status: ${statusLabel(to, method)}`)
  }

  const markReturned = async () => {
    const proceed = await confirm({
      title: 'Označiti porudžbinu kao vraćenu?',
      description: 'Koristite kada se pošiljka vratila u radnju — kupac je nije preuzeo ili ju je vratio.',
      confirmLabel: 'Označi kao vraćenu',
      tone: 'danger',
    })
    if (!proceed) return
    await perform(
      'vracena',
      { action: 'set_status', from: order.status, to: 'vracena', reason: null },
      'Porudžbina je označena kao vraćena',
    )
  }

  const openCancel = () => {
    setReasonError(null)
    setCancelOpen(true)
  }

  const closeCancel = () => {
    if (busy === 'cancel') return
    setCancelOpen(false)
  }

  const submitCancel = async () => {
    const text = reason.replace(/\s+/g, ' ').trim()
    if (!text) {
      setReasonError('Upišite razlog otkazivanja — kupac će ga videti.')
      if (reasonRef.current) reasonRef.current.focus()
      return
    }
    if (text.length > REASON_MAX) {
      setReasonError(`Razlog može imati najviše ${REASON_MAX} znakova.`)
      return
    }
    setReasonError(null)
    const done = await perform(
      'cancel',
      { action: 'set_status', from: order.status, to: 'otkazana', reason: text },
      'Porudžbina je otkazana',
    )
    if (done) {
      setCancelOpen(false)
      setReason('')
    }
  }

  const saveCourier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!courierDirty) return
    const name = courierName.trim()
    const number = tracking.trim()
    await perform(
      'courier',
      { action: 'courier', courierName: name || null, trackingNumber: number || null },
      'Podaci o pošiljci su sačuvani',
    )
  }

  const saveNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!noteDirty) return
    const text = note.trim()
    await perform('note', { action: 'note', internalNote: text || null }, text ? 'Interna napomena je sačuvana' : 'Interna napomena je obrisana')
  }

  const assign = async (staffId: string) => {
    const member = team.filter((candidate) => candidate.id === staffId)[0]
    setAssignDraft(staffId)
    await perform(
      'assign',
      { action: 'assign', staffId: staffId || null },
      staffId ? `Zaduženje: ${member ? member.displayName : 'član tima'}` : 'Zaduženje je uklonjeno',
    )
    setAssignDraft(null)
  }

  return (
    <>
      <AdminPageHeader
        backHref="/admin/porudzbine"
        backLabel="Porudžbine"
        eyebrow={<span suppressHydrationWarning>Primljena {formatDateTime(order.createdAt)}</span>}
        title={`Porudžbina ${orderCodeLabel(order.code)}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge status={order.status} method={method} theme="dark" size="md" pulse={order.status === 'nova'} />
            <span>
              {customerName} · {deliveryMethodLabel(method)}
            </span>
          </span>
        }
        actions={
          <>
            <Link href={`/pult/porudzbina/${order.code}`} className={buttonClasses('secondary', 'md')}>
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              Otvori u Pultu
            </Link>
            <a
              href={`/pult/porudzbina/${order.code}/otpremnica?print=1`}
              target="_blank"
              rel="noopener"
              className={buttonClasses('ghost', 'md')}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Štampaj otpremnicu
            </a>
          </>
        }
      />

      <div
        data-testid="admin-order-detail"
        data-status={order.status}
        className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]"
      >
        <div className="min-w-0 space-y-5">
          <Panel
            title="Status"
            description={statusHint(order.status, method)}
            actions={
              <div className="flex items-center gap-1">
                <span className={`hidden text-xs sm:inline ${ADMIN.subtle}`} suppressHydrationWarning>
                  osveženo {timeAgo(new Date(updatedAt), now)}
                </span>
                <IconButton
                  label="Osveži porudžbinu"
                  onClick={() => void reload(true)}
                  disabled={refreshing || busy !== null}
                  icon={<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />}
                />
              </div>
            }
          >
            <ol
              aria-label="Tok porudžbine"
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${flow.length}, minmax(0, 1fr))` }}
            >
              {flow.map((step, index) => {
                const at = times[step]
                const done = currentIndex >= 0 ? index < currentIndex : Boolean(at)
                const current = index === currentIndex
                return (
                  <li
                    key={step}
                    aria-current={current ? 'step' : undefined}
                    className="relative flex flex-col items-center text-center"
                  >
                    {index > 0 ? (
                      <span
                        aria-hidden="true"
                        className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${
                          done || current ? 'bg-leaf-400/70' : 'bg-cream-100/10'
                        }`}
                      />
                    ) : null}
                    <span
                      className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                        done
                          ? 'bg-leaf-400 text-forest-950'
                          : current
                            ? 'bg-forest-950 text-leaf-200 ring-2 ring-leaf-400'
                            : 'bg-forest-950 text-cream-200/50 ring-1 ring-cream-100/15'
                      }`}
                    >
                      {done ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                      {current && !reduce && !terminalNote ? (
                        <motion.span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full ring-2 ring-leaf-400/60"
                          initial={{ scale: 1, opacity: 0.7 }}
                          animate={{ scale: 1.45, opacity: 0 }}
                          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                        />
                      ) : null}
                    </span>
                    <span
                      className={`mt-2 text-[11px] font-semibold leading-tight ${
                        current ? 'text-cream-50' : done ? 'text-cream-100/80' : 'text-cream-200/45'
                      }`}
                    >
                      {statusLabel(step, method)}
                      <span className="sr-only">{done ? ' — završeno' : current ? ' — trenutno' : ' — sledi'}</span>
                    </span>
                    {at && (done || current) ? (
                      <time
                        dateTime={at}
                        className="mt-0.5 hidden text-[10px] tabular-nums text-cream-200/45 sm:block"
                        suppressHydrationWarning
                      >
                        {formatDateTime(at)}
                      </time>
                    ) : null}
                  </li>
                )
              })}
            </ol>

            {terminalNote ? (
              <div role="status" className="mt-5 flex gap-3 rounded-2xl bg-rose-500/10 p-4 ring-1 ring-rose-400/25">
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-rose-100">
                    {order.status === 'otkazana' ? 'Porudžbina je otkazana' : 'Porudžbina je vraćena'}
                    {times[order.status] ? (
                      <span className="font-normal text-rose-100/70" suppressHydrationWarning>
                        {' '}
                        · {formatDateTime(times[order.status])}
                      </span>
                    ) : null}
                  </p>
                  {order.status === 'otkazana' && order.cancelReason ? (
                    <p className="mt-1 whitespace-pre-line text-sm text-rose-100/80">Razlog: {order.cancelReason}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {itemsEditable ? (
              <div className={`mt-5 flex gap-3 p-4 text-sm ${ADMIN.inset}`}>
                <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-leaf-300" aria-hidden="true" />
                <p className="min-w-0 leading-relaxed text-cream-100/85">
                  Artikle označava radnica u Pultu.{' '}
                  {okItems.length > 0
                    ? `Spakovano ${pickedOk} od ${okItems.length}`
                    : 'Nijedan artikal nije na stanju'}
                  {missingCount > 0 ? `, nema ${missingCount}` : ''}.{' '}
                  <Link href={`/pult/porudzbina/${order.code}`} className={`font-semibold ${ADMIN.link}`}>
                    Otvori u Pultu
                  </Link>
                </p>
              </div>
            ) : null}

            {transitions.length > 0 ? (
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                {forwardTo ? (
                  <Button
                    size="lg"
                    onClick={() => void goForward()}
                    loading={busy === 'forward'}
                    disabled={isOtherBusy('forward') || packBlocked}
                    iconRight={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    data-testid="admin-order-next"
                  >
                    {nextActionLabel(order.status, method) || statusLabel(forwardTo, method)}
                  </Button>
                ) : null}
                {backwardTargets.map((to) => (
                  <Button
                    key={to}
                    variant="secondary"
                    onClick={() => void goTo(to, true)}
                    loading={busy === `to:${to}`}
                    disabled={isOtherBusy(`to:${to}`)}
                    icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                  >
                    Vrati na „{statusLabel(to, method)}“
                  </Button>
                ))}
                {otherTargets.map((to) => (
                  <Button
                    key={to}
                    variant="secondary"
                    onClick={() => void goTo(to, false)}
                    loading={busy === `to:${to}`}
                    disabled={isOtherBusy(`to:${to}`)}
                    iconRight={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  >
                    {statusLabel(to, method)}
                  </Button>
                ))}
                {canReturn ? (
                  <Button
                    variant="secondary"
                    onClick={() => void markReturned()}
                    loading={busy === 'vracena'}
                    disabled={isOtherBusy('vracena')}
                    icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                    data-testid="admin-order-returned"
                  >
                    Označi kao vraćenu
                  </Button>
                ) : null}
                {canCancel ? (
                  <Button
                    variant="danger"
                    onClick={openCancel}
                    disabled={busy !== null}
                    icon={<XCircle className="h-4 w-4" aria-hidden="true" />}
                    data-testid="admin-order-cancel"
                    className="sm:ml-auto"
                  >
                    Otkaži porudžbinu
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className={`mt-5 text-sm ${ADMIN.muted}`}>Ovo je završni status — dalje promene nisu moguće.</p>
            )}

            {packBlocked ? (
              <p className="mt-3 text-xs leading-relaxed text-honey-200/90">
                {okItems.length === 0
                  ? 'Nijedan artikal nije na stanju, pa se porudžbina ne može spakovati. Otkažite je ili u Pultu vratite artikle koji su ipak tu.'
                  : `Još ${unpicked} ${plural(unpicked, 'artikal nije spakovan', 'artikla nisu spakovana', 'artikala nije spakovano')} — označite ${plural(unpicked, 'ga', 'ih', 'ih')} u Pultu.`}
              </p>
            ) : null}
          </Panel>

          <Panel
            title="Stavke"
            description={`${order.items.length} ${plural(order.items.length, 'artikal', 'artikla', 'artikala')}${
              okItems.length > 0 && order.status !== 'otkazana' ? ` · spakovano ${pickedOk} od ${okItems.length}` : ''
            }${missingCount > 0 ? ` · nema ${missingCount}` : ''}`}
            padded={false}
          >
            <ul className="divide-y divide-cream-100/[0.06]">
              {order.items.map((item, index) => (
                <motion.li key={item.id} {...itemMotion(reduce, index)} className="flex gap-3 px-4 py-4 sm:px-5">
                  <ItemLine item={item} />
                </motion.li>
              ))}
            </ul>
          </Panel>

          <Panel title="Iznos">
            <dl className="space-y-2.5 text-sm">
              {subtotalChanged ? (
                <SummaryRow label="Poručeno" value={<span className="line-through">{formatRsd(order.originalSubtotal)}</span>} muted />
              ) : null}
              <SummaryRow label={subtotalChanged ? 'Stavke posle pakovanja' : 'Stavke'} value={formatRsd(order.subtotal)} />
              <SummaryRow
                label="Dostava"
                value={
                  method === 'preuzimanje'
                    ? 'Bez dostave — preuzimanje'
                    : order.deliveryFee === null
                      ? 'Po cenovniku kurira'
                      : order.deliveryFee === 0
                        ? 'Besplatna'
                        : formatRsd(order.deliveryFee)
                }
              />
              <div className="border-t border-cream-100/[0.08] pt-3">
                <SummaryRow label="Ukupno" value={formatRsd(order.total)} strong />
              </div>
              <SummaryRow label="Plaćanje" value={PAYMENT_LABELS[order.paymentMethod]} />
            </dl>
            {method === 'kurir' && order.deliveryFee === null ? (
              <p className={`mt-3 text-xs ${ADMIN.subtle}`}>Ukupno ne uključuje dostavu — kupac je plaća kuriru.</p>
            ) : null}
            {subtotalChanged ? (
              <p className={`mt-2 text-xs ${ADMIN.subtle}`}>
                Iznos se promenio posle pakovanja (merenje artikala na meru ili artikli kojih nema).
              </p>
            ) : null}
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel
            title="Kupac"
            actions={
              order.customerId ? (
                <Link
                  href={`/admin/kupci?kupac=${order.customerId}`}
                  className={`inline-flex min-h-[44px] items-center rounded-xl px-2 text-sm font-semibold ${ADMIN.link} ${ADMIN.focus}`}
                >
                  Profil kupca
                </Link>
              ) : null
            }
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-leaf-400/15 text-sm font-bold text-leaf-200 ring-1 ring-leaf-300/20"
              >
                {initials(customerName)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-cream-50">{customerName}</p>
                <p className={`text-xs ${ADMIN.muted}`}>
                  {order.previousOrders > 0
                    ? `${order.previousOrders} ${plural(order.previousOrders, 'ranija porudžbina', 'ranije porudžbine', 'ranijih porudžbina')}`
                    : 'Prva porudžbina'}
                </p>
              </div>
            </div>
            <ul className="mt-4 space-y-1 text-sm">
              <li>
                <a
                  href={`tel:${order.phone}`}
                  className={`-mx-2 flex min-h-[44px] items-center gap-3 rounded-xl px-2 text-cream-100 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
                >
                  <Phone className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                  <span className="tabular-nums">{formatPhoneDisplay(order.phone)}</span>
                </a>
              </li>
              {order.email ? (
                <li>
                  <a
                    href={`mailto:${order.email}`}
                    className={`-mx-2 flex min-h-[44px] items-center gap-3 rounded-xl px-2 text-cream-100 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
                  >
                    <Mail className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                    <span className="min-w-0 truncate">{order.email}</span>
                  </a>
                </li>
              ) : null}
              <li className="flex gap-3 py-2 text-cream-100">
                {method === 'kurir' ? (
                  <>
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                    <span className="min-w-0 leading-relaxed">
                      {order.address || 'Adresa nije upisana'}
                      <br />
                      {[order.postalCode, order.city].filter(Boolean).join(' ')}
                    </span>
                  </>
                ) : (
                  <>
                    <Store className="mt-0.5 h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                    <span>Lično preuzimanje u radnji</span>
                  </>
                )}
              </li>
            </ul>
            {order.note ? (
              <div className="mt-3 rounded-2xl bg-violet-500/10 p-3.5 ring-1 ring-violet-400/20">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-200/80">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Napomena kupca
                </p>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-cream-100">{order.note}</p>
              </div>
            ) : null}
          </Panel>

          {method === 'kurir' ? (
            <Panel title="Pošiljka" description="Kurirska služba i broj za praćenje pošiljke.">
              <form onSubmit={saveCourier} className="space-y-3" noValidate>
                <Field label="Kurirska služba" htmlFor="order-courier-name">
                  <TextInput
                    id="order-courier-name"
                    value={courierName}
                    onChange={(event) => setCourierName(event.target.value)}
                    maxLength={COURIER_MAX}
                    autoComplete="off"
                    placeholder={defaultCourierName || 'Naziv kurirske službe'}
                  />
                </Field>
                {defaultCourierName && !courierName.trim() ? (
                  <button
                    type="button"
                    onClick={() => setCourierName(defaultCourierName)}
                    className={`-mt-1 inline-flex min-h-[44px] items-center rounded-xl px-2 text-xs font-semibold ${ADMIN.link} ${ADMIN.focus}`}
                  >
                    Upiši „{defaultCourierName}“
                  </button>
                ) : null}
                <Field label="Broj pošiljke" htmlFor="order-tracking">
                  <TextInput
                    id="order-tracking"
                    value={tracking}
                    onChange={(event) => setTracking(event.target.value)}
                    maxLength={COURIER_MAX}
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                  />
                </Field>
                <Button
                  type="submit"
                  variant="secondary"
                  loading={busy === 'courier'}
                  disabled={!courierDirty || isOtherBusy('courier')}
                  className="w-full"
                  data-testid="admin-order-courier-save"
                >
                  Sačuvaj pošiljku
                </Button>
              </form>
            </Panel>
          ) : null}

          <Panel title="Zaduženje" description="Ko pakuje ovu porudžbinu.">
            <Field label="Član tima" htmlFor="order-assignee">
              <Select
                id="order-assignee"
                value={assignValue}
                onChange={(event) => void assign(event.target.value)}
                disabled={busy !== null}
                data-testid="admin-order-assign"
              >
                <option value="">Bez zaduženja</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName}
                    {member.id === currentStaffId ? ' (vi)' : ''} — {ROLE_LABELS[member.role]}
                  </option>
                ))}
                {assigneeMissing && order.assignedTo ? (
                  <option value={order.assignedTo}>{order.assignedToName || 'Član tima'} (nalog nije aktivan)</option>
                ) : null}
              </Select>
            </Field>
          </Panel>

          <Panel title="Interna napomena" description="Vidi je samo tim.">
            <form onSubmit={saveNote} noValidate>
              <label htmlFor="order-internal-note" className="sr-only">
                Interna napomena
              </label>
              <TextArea
                id="order-internal-note"
                rows={4}
                value={note}
                maxLength={NOTE_MAX}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Npr. pozvati kupca pre slanja"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className={`text-xs tabular-nums ${ADMIN.subtle}`}>
                  {note.length}/{NOTE_MAX}
                </span>
                <Button
                  type="submit"
                  variant="secondary"
                  loading={busy === 'note'}
                  disabled={!noteDirty || isOtherBusy('note')}
                  data-testid="admin-order-note-save"
                >
                  Sačuvaj napomenu
                </Button>
              </div>
            </form>
          </Panel>

          <Panel
            title="Istorija"
            description={
              events.length > 0
                ? `${events.length} ${plural(events.length, 'zapis', 'zapisa', 'zapisa')}, najnoviji prvi`
                : undefined
            }
          >
            {events.length === 0 ? (
              <p className={`text-sm ${ADMIN.muted}`}>Još nema zabeleženih promena.</p>
            ) : (
              <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[6px] before:top-2 before:w-px before:bg-cream-100/10">
                {events.map((event, index) => (
                  <motion.li key={event.id} {...itemMotion(reduce, index)} className="relative pl-7">
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-1 h-3.5 w-3.5 rounded-full ring-4 ring-forest-900 ${eventDot(event)}`}
                    />
                    <p className="text-sm font-semibold text-cream-50">{eventKindLabel(event.kind)}</p>
                    {event.fromStatus || event.toStatus ? (
                      <p className="mt-0.5 text-xs text-cream-200/75">
                        {event.fromStatus ? statusLabel(event.fromStatus, method) : '—'} →{' '}
                        {event.toStatus ? statusLabel(event.toStatus, method) : '—'}
                      </p>
                    ) : null}
                    {event.message ? (
                      <p className="mt-1 whitespace-pre-line break-words text-sm text-cream-100/85">{event.message}</p>
                    ) : null}
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-cream-200/50">
                      <span>
                        {ACTOR_LABELS[event.actorType]}
                        {event.actorName ? ` · ${event.actorName}` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={event.createdAt} title={formatDateTime(event.createdAt)} suppressHydrationWarning>
                        {timeAgo(event.createdAt, now)}
                      </time>
                    </p>
                  </motion.li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={closeCancel}
        title="Otkaži porudžbinu"
        description="Kupac će videti razlog otkazivanja na stranici svoje porudžbine."
        size="sm"
        initialFocusRef={reasonRef}
        footer={
          <>
            <Button variant="ghost" onClick={closeCancel} disabled={busy === 'cancel'}>
              Odustani
            </Button>
            <Button
              variant="danger"
              onClick={() => void submitCancel()}
              loading={busy === 'cancel'}
              data-testid="admin-order-cancel-confirm"
            >
              Otkaži porudžbinu
            </Button>
          </>
        }
      >
        <Field
          label="Razlog otkazivanja"
          htmlFor="order-cancel-reason"
          required
          error={reasonError}
          aside={
            <span className="tabular-nums">
              {reason.length}/{REASON_MAX}
            </span>
          }
        >
          <TextArea
            ref={reasonRef}
            id="order-cancel-reason"
            rows={3}
            value={reason}
            maxLength={REASON_MAX}
            invalid={Boolean(reasonError)}
            onChange={(event) => {
              setReason(event.target.value)
              if (reasonError) setReasonError(null)
            }}
          />
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          {CANCEL_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => {
                setReason(suggestion)
                setReasonError(null)
              }}
              className={`min-h-[44px] rounded-xl bg-cream-100/[0.06] px-3 text-left text-xs font-semibold text-cream-100/85 ring-1 ring-cream-100/10 transition hover:bg-cream-100/[0.1] ${ADMIN.focus}`}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </Modal>
    </>
  )
}

function SummaryRow({
  label,
  value,
  strong = false,
  muted = false,
}: {
  label: string
  value: ReactNode
  strong?: boolean
  muted?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className={strong ? 'font-semibold text-cream-50' : muted ? 'text-cream-200/45' : 'text-cream-200/70'}>{label}</dt>
      <dd
        className={`text-right tabular-nums ${
          strong
            ? 'font-display text-2xl text-cream-50'
            : muted
              ? 'text-cream-200/45'
              : 'font-semibold text-cream-100'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

function ItemLine({ item }: { item: OrderItemView }) {
  const missing = item.status === 'nedostaje'
  return (
    <>
      <ProductImage
        imageId={item.imageId}
        name={item.name}
        compact
        className={`h-14 w-14 shrink-0 overflow-hidden rounded-2xl ${missing ? 'opacity-40 grayscale' : ''}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p
            className={`min-w-0 break-words text-[15px] font-semibold leading-snug ${
              missing ? 'text-cream-200/50 line-through' : 'text-cream-50'
            }`}
          >
            {item.name}
          </p>
          <p
            className={`shrink-0 text-[15px] font-bold tabular-nums ${
              missing ? 'text-cream-200/40 line-through' : 'text-cream-50'
            }`}
          >
            {formatRsd(item.lineTotal)}
          </p>
        </div>
        <p className={`mt-0.5 text-xs tabular-nums ${ADMIN.muted}`}>
          {formatQty(item.quantity, item.unit)} × {formatRsd(item.unitPrice)}
          {item.unit === 'kg' ? ' / kg' : ''}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {missing ? (
            <Chip tone="rose" icon={<XCircle aria-hidden="true" />}>
              Nema na stanju
            </Chip>
          ) : item.picked ? (
            <Chip
              tone="leaf"
              icon={<CheckCircle2 aria-hidden="true" />}
              title={item.pickedAt ? `Spakovano ${formatDateTime(item.pickedAt)}` : undefined}
            >
              Spakovano
            </Chip>
          ) : (
            <Chip tone="gray" icon={<Clock aria-hidden="true" />}>
              Čeka pakovanje
            </Chip>
          )}
          {item.unit === 'kg' && item.packedQuantity !== null ? (
            <Chip tone="honey" icon={<Scale aria-hidden="true" />}>
              izmereno {formatQty(item.packedQuantity, item.unit)}
            </Chip>
          ) : item.unit === 'kg' && !missing ? (
            <Chip tone="honey" icon={<Scale aria-hidden="true" />}>
              na meru
            </Chip>
          ) : null}
          <span className="inline-flex min-h-[26px] items-center gap-1 rounded-lg bg-cream-100/[0.05] px-2 font-mono text-[11px] text-cream-200/75">
            <Hash className="h-3 w-3" aria-hidden="true" />
            Šifra {item.sku}
          </span>
          {item.barcode ? (
            <span className="inline-flex min-h-[26px] items-center rounded-lg bg-cream-100/[0.05] px-2 font-mono text-[11px] text-cream-200/60">
              EAN {item.barcode}
            </span>
          ) : null}
        </div>
        {item.posName && item.posName !== item.name ? (
          <p className={`mt-1.5 text-[11px] ${ADMIN.subtle}`}>Naziv na kasi: {item.posName}</p>
        ) : null}
      </div>
    </>
  )
}
