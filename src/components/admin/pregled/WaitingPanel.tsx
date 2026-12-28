'use client'

// „Šta čeka": sve što traži nečiju radnju, najhitnije prvo, i put porudžbine po koracima.
// Svaki red vodi pravo na mesto gde se to rešava.
import {
  Banknote,
  Check,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { ADMIN } from '@/components/admin/ui'
import type { AdminStats, StatsAlertKind } from '@/lib/shop/admin/stats'
import { formatDateTime, formatNumber, formatRsd, plural, timeAgo } from '@/lib/shop/format'
import { ordersLabel } from './format'

interface WaitingRow {
  key: string
  /** hitno je ono zbog čega kupac čeka ili novac kasni */
  urgent: boolean
  icon: LucideIcon
  title: string
  detail: string
  href: string
}

export function waitingRows(data: AdminStats, now: number): WaitingRow[] {
  const { today, owner, catalog } = data
  const alert = (kind: StatsAlertKind) => data.alerts.filter((a) => a.kind === kind)[0] || null
  const rows: WaitingRow[] = []
  const add = (urgent: boolean, key: string, icon: LucideIcon, title: string, detail: string, href: string) =>
    rows.push({ key, urgent, icon, title, detail, href })

  if (alert('store_closed')) {
    const soon = data.settings.closedReason === 'uskoro'
    add(!soon, 'zatvorena', Store, soon ? 'Prodavnica još nije puštena u rad' : 'Prodavnica je zatvorena', 'Kupci vide artikle, ali ne mogu da poruče.', '/admin/podesavanja')
  }
  if (alert('no_delivery_method')) add(true, 'isporuka', Truck, 'Nijedan način isporuke nije uključen', 'Uključite kurira ili preuzimanje u radnji.', '/admin/podesavanja')
  if (today.nova > 0) {
    const late = alert('nova_waiting')
    add(
      Boolean(late),
      'nova',
      ShoppingBag,
      `${formatNumber(today.nova)} ${plural(today.nova, 'nova porudžbina', 'nove porudžbine', 'novih porudžbina')}`,
      late && late.since ? `Najstarija je stigla ${timeAgo(late.since, now)}.` : 'Čeka da je neko preuzme u Pultu.',
      '/admin/porudzbine?status=nova',
    )
  }
  if (owner.shipmentProblems > 0) {
    add(
      true,
      'paketi',
      Truck,
      `${formatNumber(owner.shipmentProblems)} ${plural(owner.shipmentProblems, 'paket ima problem', 'paketa imaju problem', 'paketa ima problem')}`,
      'Pošta ga nije primila ili se vraća.',
      '/admin/slanje?deo=putuje',
    )
  }
  if (owner.claimsOpen > 0) {
    add(
      owner.claimsLate > 0,
      'reklamacije',
      RotateCcw,
      `${formatNumber(owner.claimsOpen)} ${plural(owner.claimsOpen, 'otvorena reklamacija', 'otvorene reklamacije', 'otvorenih reklamacija')}`,
      owner.claimsLate > 0 ? 'Zakonski rok za odgovor je prošao.' : 'Odgovor kupcu ide najkasnije za 8 dana.',
      '/admin/reklamacije',
    )
  }
  if (owner.codOverdueCount > 0) {
    add(true, 'otkupnina', Banknote, `Kasni otkupnina ${formatRsd(owner.codOverdue)}`, `Isporučeno, a nije legla na račun: ${ordersLabel(owner.codOverdueCount)}.`, '/admin/slanje?deo=otkupnina')
  }
  const packed = alert('packed_waiting')
  if (packed) add(false, 'spakovano', PackageCheck, `Kurira čeka duže od dana: ${ordersLabel(packed.count)}`, 'Spakovano je, a nije predato.', '/admin/slanje')
  if (owner.priceReviews > 0) {
    add(
      false,
      'cene',
      Tag,
      `${formatNumber(owner.priceReviews)} ${plural(owner.priceReviews, 'cena čeka', 'cene čekaju', 'cena čeka')} vašu odluku`,
      'U kasi je drugačija nego na sajtu.',
      '/admin/proizvodi/provera',
    )
  }
  if (owner.productRequests > 0) {
    add(
      false,
      'traze',
      HelpCircle,
      `${plural(owner.productRequests, 'Kupci traže', 'Kupci traže', 'Kupci traže')} ${formatNumber(owner.productRequests)} ${plural(owner.productRequests, 'artikal kog', 'artikla kojih', 'artikala kojih')} nema`,
      'Javite im čim roba stigne.',
      '/admin/proizvodi/provera?deo=trazeno',
    )
  }
  if (catalog.priceCaptureAt && !catalog.priceCaptureFresh) {
    add(false, 'kasa', Clock, 'Cene iz kase nisu sveže', `Poslednje su očitane ${formatDateTime(catalog.priceCaptureAt)}.`, '/admin/proizvodi/provera')
  }
  if (alert('seller_ids_missing')) add(false, 'pib', FileText, 'PIB i matični broj nisu upisani', 'Zakon traži da ih kupac vidi na sajtu.', '/admin/podesavanja')
  return rows.sort((a, b) => Number(b.urgent) - Number(a.urgent))
}

export function WaitingPanel({ data, now, className = '' }: { data: AdminStats; now: number; className?: string }) {
  const rows = waitingRows(data, now)
  return (
    <section data-testid="founder-shop-controls" aria-labelledby="pregled-ceka" className={`${ADMIN.card} p-2 ${className}`}>
      <h2 id="pregled-ceka" className="px-3 pb-1 pt-2.5 text-lg font-extrabold tracking-tight text-forest-900">
        Šta čeka
      </h2>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.key}>
              <Link href={row.href} className={`group flex min-h-[60px] items-center gap-3 rounded-2xl px-3 py-2 transition hover:bg-forest-900/[0.03] ${ADMIN.focus}`}>
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${row.urgent ? 'bg-rose-100 text-rose-700' : 'bg-honey-100 text-honey-800'}`}
                  aria-hidden="true"
                >
                  <row.icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="block text-[15px] font-bold text-forest-900">
                    {row.urgent ? <span className="sr-only">Hitno: </span> : null}
                    {row.title}
                  </span>
                  <span className="block text-sm text-forest-900/65">{row.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-forest-900/30 transition group-hover:text-forest-900/70" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-3 px-3 pb-3 pt-1.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf-100 text-leaf-800" aria-hidden="true">
            <Check className="h-5 w-5" />
          </span>
          <p className="text-[15px] font-semibold text-forest-900/75">Ništa ne čeka na vas.</p>
        </div>
      )}
    </section>
  )
}

/** Gde se sada nalaze porudžbine i novac za njih, istim redom kojim prolaze. */
export function FlowStrip({ data }: { data: AdminStats }) {
  const { today, owner } = data
  const steps: { key: string; label: string; value: string; on: boolean; href: string; money?: boolean }[] = [
    { key: 'nova', label: 'Nove', value: formatNumber(today.nova), on: today.nova > 0, href: '/admin/porudzbine?status=nova' },
    { key: 'pakuje', label: 'Pakuje se', value: formatNumber(today.uPripremi), on: today.uPripremi > 0, href: '/admin/porudzbine?status=u_pripremi' },
    { key: 'kurir', label: 'Čeka kurira', value: formatNumber(today.spakovanaKurir), on: today.spakovanaKurir > 0, href: '/admin/slanje' },
    {
      key: 'radnja',
      label: 'Čeka kupca',
      value: formatNumber(today.spakovanaPreuzimanje),
      on: today.spakovanaPreuzimanje > 0,
      href: '/admin/porudzbine?status=spakovana&nacin=preuzimanje',
    },
    { key: 'putuje', label: 'Na putu', value: formatNumber(today.naPutu), on: today.naPutu > 0, href: '/admin/slanje?deo=putuje' },
    { key: 'otkupnina', label: 'Čeka uplatu', value: formatRsd(owner.codOpen), on: owner.codOpen > 0, href: '/admin/slanje?deo=otkupnina', money: true },
  ]
  return (
    <nav aria-label="Porudžbine po koracima" className={`${ADMIN.card} grid grid-cols-3 overflow-hidden lg:grid-cols-6`}>
      {steps.map((step, i) => (
        <Link
          key={step.key}
          href={step.href}
          className={`flex min-h-[76px] min-w-0 flex-col justify-center border-forest-900/[0.06] px-3 py-3 transition hover:bg-forest-900/[0.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-leaf-600 sm:px-5 ${
            i % 3 ? 'border-l' : ''
          } ${i > 2 ? 'border-t lg:border-t-0' : ''} ${i === 3 ? 'lg:border-l' : ''}`}
        >
          <span
            className={`truncate font-extrabold leading-tight tracking-tight tabular-nums ${step.money ? 'text-[17px] sm:text-[22px]' : 'text-[26px]'} ${
              step.on ? 'text-forest-900' : 'text-forest-900/30'
            }`}
          >
            {step.value}
          </span>
          <span className="mt-0.5 truncate text-[13px] font-semibold text-forest-900/60">{step.label}</span>
        </Link>
      ))}
    </nav>
  )
}
