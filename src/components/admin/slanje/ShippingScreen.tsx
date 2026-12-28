'use client'

// Slanje: šta ide kuriru, šta putuje, koliko otkupnine još nije stiglo i veza sa Poštom.
// Podaci: GET /api/admin/slanje; predaja kuriru je isti ekran koji koriste i radnice.
import { AlertTriangle, ArrowRight, Check, ExternalLink, Loader2, PackageCheck, RefreshCw, Settings2, Truck } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ADMIN, AdminPageHeader, Button, EmptyState, IconButton, SegmentedControl, Skeleton, useApiData, useConfirm, useToast } from '@/components/admin/ui'
import { CourierScreen } from '@/components/pult/CourierScreen'
import { orderApiPath } from '@/components/pult/shared'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { formatDate, formatRsd, orderCodeLabel, plural, timeAgo } from '@/lib/shop/format'
import type { ShippingBoard } from '@/lib/shop/shipping'
import type { StaffOrderListItem } from '@/lib/shop/types'
import { CodPanel } from './CodPanel'
import { PostSettings } from './PostSettings'
import { BOARD_API, SHIPPING_PATH, type PostRequestInfo, type ShippingTab } from './shared'

const REFRESH_MS = 30000
const orderHref = (code: number) => `/admin/porudzbine/${code}`

export function ShippingScreen({ initialTab, initial, courierName, seller }: { initialTab: ShippingTab; initial: ShippingBoard | null; courierName: string; seller: PostRequestInfo }) {
  const [tab, setTab] = useState<ShippingTab>(initialTab)
  const { data, error, refreshing, reload, setData } = useApiData<ShippingBoard>(BOARD_API, { refreshMs: REFRESH_MS, initial })

  useEffect(() => setTab(initialTab), [initialTab])

  function open(next: ShippingTab) {
    setTab(next)
    window.history.replaceState(window.history.state, '', next === 'slanje' ? SHIPPING_PATH : `${SHIPPING_PATH}?deo=${next}`)
  }

  const count = (value: number) => (value > 0 ? value : null)

  return (
    <>
      <AdminPageHeader
        title="Slanje"
        actions={
          <>
            <IconButton
              label="Osveži"
              variant="secondary"
              onClick={() => void reload()}
              disabled={refreshing}
              icon={<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />}
            />
            <Button
              variant="secondary"
              aria-pressed={tab === 'podesavanja'}
              className={tab === 'podesavanja' ? '!bg-leaf-100 !text-leaf-800' : ''}
              onClick={() => open(tab === 'podesavanja' ? 'slanje' : 'podesavanja')}
              icon={<Settings2 className="h-4 w-4" aria-hidden="true" />}
            >
              Pošta
            </Button>
          </>
        }
      />
      <SegmentedControl<ShippingTab>
        value={tab}
        onChange={open}
        ariaLabel="Deo slanja"
        wide
        className="mb-4"
        options={[
          { value: 'slanje', label: 'Za kurira', count: data ? count(data.ready.length) : null },
          { value: 'putuje', label: 'Na putu', count: data ? count(data.onTheWay.length) : null },
          { value: 'otkupnina', label: 'Otkupnina', count: data ? count(data.cod.open.length) : null },
        ]}
      />

      {!data ? (
        error ? (
          <div role="alert" className={`${ADMIN.card} p-6 text-center`}>
            <p className="font-bold text-forest-900">{errorMessage(error, 'Podaci o slanju trenutno ne mogu da se učitaju.')}</p>
            <Button className="mt-4" onClick={() => void reload()}>
              Pokušaj ponovo
            </Button>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <span className="sr-only">Učitavam slanje…</span>
            <Skeleton className="h-24 rounded-[24px]" />
            <Skeleton className="h-64 rounded-[24px]" />
          </div>
        )
      ) : tab === 'slanje' ? (
        <>
          {data.packing > 0 ? (
            <Link
              href="/admin/porudzbine?nacin=kurir"
              className={`${ADMIN.card} mb-3 flex min-h-[52px] items-center gap-3 px-4 text-[15px] font-semibold text-forest-900/75 transition hover:ring-forest-900/20 ${ADMIN.focus}`}
            >
              <PackageCheck className="h-5 w-5 shrink-0 text-forest-900/50" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                Još {data.packing} {plural(data.packing, 'porudžbina za kurira nije spakovana', 'porudžbine za kurira nisu spakovane', 'porudžbina za kurira nije spakovano')}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-forest-900/35" aria-hidden="true" />
            </Link>
          ) : null}
          <CourierScreen
            heading={false}
            handovers={data.handovers}
            carrier={data.settings.carrier}
            defaultWeightG={data.settings.defaultWeightG}
            courierName={data.settings.carrier === 'post_express' ? 'Post Express' : courierName}
            orderHref={orderHref}
            onHandedOver={() => void reload()}
          />
        </>
      ) : tab === 'putuje' ? (
        <OnTheWay board={data} onChanged={() => void reload()} />
      ) : tab === 'otkupnina' ? (
        <CodPanel cod={data.cod} dueDays={data.settings.codDueDays} orderHref={orderHref} onChanged={() => void reload()} />
      ) : (
        <PostSettings
          board={data}
          seller={seller}
          onSaved={(settings) => {
            setData((current) => (current ? { ...current, settings } : current))
            void reload()
          }}
        />
      )}
    </>
  )
}

// ---------- na putu ----------

function OnTheWay({ board, onChanged }: { board: ShippingBoard; onChanged: () => void }) {
  // server i pregledač moraju da ispišu isto, pa se vreme računa tek u pregledaču
  const [now, setNow] = useState(() => Date.parse(board.generatedAt))
  useEffect(() => setNow(Date.now()), [board])
  const problemOf = (id: string) => board.problems.filter((p) => p.id === id)[0] || null
  const waiting = board.problems.filter((p) => !board.onTheWay.some((o) => o.id === p.id))
  // prvo paketi koji traže poziv kupcu ili Pošti
  const rows = board.onTheWay.slice().sort((a, b) => Number(Boolean(problemOf(b.id))) - Number(Boolean(problemOf(a.id))))

  return (
    <div className="space-y-5">
      {waiting.length ? (
        <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06]`}>
          {waiting.map((p) => (
            <li key={p.id}>
              <Link href={orderHref(p.code)} className={`flex min-h-[60px] items-center gap-3 rounded-[24px] px-4 py-2 ${ADMIN.focus}`}>
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-[15px] leading-snug">
                  <span className="font-extrabold text-forest-900">{orderCodeLabel(p.code)}</span>{' '}
                  <span className="font-semibold text-rose-700">{p.text}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-forest-900/35" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length ? (
        <>
          <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06]`}>
            {rows.map((order) => {
              const problem = problemOf(order.id)
              return <WayRow key={order.id} order={order} problem={problem ? problem.text : null} now={now} onChanged={onChanged} />
            })}
          </ul>
          <p className="px-1 text-sm text-forest-900/60">
            Kod kupaca je {formatRsd(board.cod.onTheWayTotal)} otkupnine koju kurir tek treba da naplati.
          </p>
        </>
      ) : waiting.length ? null : (
        <div className={ADMIN.card}>
          <EmptyState icon={<Truck aria-hidden="true" />} title="Nijedan paket nije na putu" description="Paketi se pojave ovde kad ih radnica preda kuriru." />
        </div>
      )}

      {board.returned.length ? (
        <section aria-labelledby="vraceni">
          <h2 id="vraceni" className="mb-2 px-1 text-lg font-extrabold tracking-tight text-forest-900">
            Vraćeno u poslednjih 45 dana
          </h2>
          <ul className={`${ADMIN.card} divide-y divide-forest-900/[0.06]`}>
            {board.returned.map((order) => (
              <li key={order.id}>
                <Link href={orderHref(order.code)} className={`flex min-h-[56px] items-center gap-3 rounded-[24px] px-4 py-2 ${ADMIN.focus}`}>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-forest-900">
                    <span className="tabular-nums">{orderCodeLabel(order.code)}</span> {order.firstName} {order.lastName}
                  </span>
                  <span className="shrink-0 text-sm text-forest-900/60">{formatDate(order.updatedAt)}</span>
                  <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-forest-900">{formatRsd(order.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function WayRow({ order, problem, now, onChanged }: { order: StaffOrderListItem; problem: string | null; now: number; onChanged: () => void }) {
  const confirm = useConfirm()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const parcel = order.shipment

  async function delivered() {
    const yes = await confirm({
      title: `${orderCodeLabel(order.code)} je isporučena?`,
      description: `Kupac je preuzeo paket i platio ${formatRsd(order.total)}. Iznos prelazi u otkupninu koju čekate na računu.`,
      confirmLabel: 'Isporučena je',
      cancelLabel: 'Nije još',
    })
    if (!yes) return
    setBusy(true)
    try {
      await apiPost(orderApiPath(order.code), { action: 'set_status', from: 'poslata', to: 'isporucena', reason: null })
      toast.success(`${orderCodeLabel(order.code)} je isporučena`)
      onChanged()
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
      <Link href={orderHref(order.code)} className={`min-w-0 flex-1 basis-56 rounded-xl leading-snug ${ADMIN.focus}`}>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-[15px] font-bold text-forest-900">
            <span className="font-extrabold tabular-nums">{orderCodeLabel(order.code)}</span> {order.firstName} {order.lastName}
          </span>
          <span className="shrink-0 text-[15px] font-extrabold tabular-nums text-forest-900">{formatRsd(order.total)}</span>
        </span>
        <span className="mt-0.5 block text-sm text-forest-900/65">
          {order.city}
          {order.shippedAt ? `, predato ${timeAgo(order.shippedAt, now)}` : ''}
          {parcel && parcel.lastEventText ? `. ${parcel.lastEventText}` : ''}
        </span>
        {problem ? <span className="mt-0.5 block text-sm font-bold text-rose-700">{problem}</span> : null}
      </Link>
      <span className="flex shrink-0 items-center gap-2">
        {parcel && parcel.trackingUrl ? (
          <a
            href={parcel.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex h-11 items-center gap-1.5 rounded-2xl px-3 text-sm font-bold text-leaf-700 transition hover:bg-leaf-50 ${ADMIN.focus}`}
          >
            <span className="tabular-nums">{parcel.trackingNumber}</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : parcel && parcel.trackingNumber ? (
          <span className="px-1 text-sm font-semibold tabular-nums text-forest-900/65">{parcel.trackingNumber}</span>
        ) : null}
        <Button variant="secondary" disabled={busy} onClick={() => void delivered()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
          Isporučeno
        </Button>
      </span>
    </li>
  )
}
