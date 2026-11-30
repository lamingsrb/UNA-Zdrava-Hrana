'use client'

// „Spremnost prodavnice": šta je urađeno pre puštanja u rad (prsten napretka + spisak sa linkovima)
// i brojevi kataloga. Najvažnije kada još nema porudžbina — tada je ovo prvi pogled vlasnika.
import { CheckCircle2, ChevronRight, Circle, Info } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { AdminStats, ReadinessKey } from '@/lib/shop/admin/stats'
import { formatNumber, formatRsd } from '@/lib/shop/format'
import { ProgressRing } from './primitives'
import { productsLabel } from './format'

interface ItemCopy {
  title: string
  detail: ReactNode
  href: string
  action: string
}

function copyFor(key: ReadinessKey, data: AdminStats): ItemCopy {
  const { settings, catalog, team } = data
  switch (key) {
    case 'store_open':
      return {
        title: settings.storeOpen ? 'Prodavnica prima porudžbine' : 'Prodavnica je zatvorena',
        detail: settings.storeOpen ? 'Kupci mogu da poruče.' : 'Kupci vide proizvode, ali ne mogu da poruče.',
        href: '/admin/podesavanja',
        action: 'Podešavanja',
      }
    case 'seller_ids':
      return {
        title: 'PIB i matični broj',
        detail:
          settings.hasPib && settings.hasMb
            ? 'Upisani su — prikazuju se u uslovima kupovine.'
            : 'Upišite ih — obavezni su na stranama sa uslovima kupovine.',
        href: '/admin/podesavanja',
        action: 'Upiši',
      }
    case 'delivery': {
      const fee =
        settings.deliveryFee === null
          ? 'kupac plaća kuriru po cenovniku kurirske službe'
          : settings.deliveryFee === 0
            ? 'dostava je besplatna'
            : `dostava ${formatRsd(settings.deliveryFee)}${
                settings.freeDeliveryOver ? `, besplatna od ${formatRsd(settings.freeDeliveryOver)}` : ''
              }`
      const methods = [settings.courierEnabled ? 'kurir' : null, settings.pickupEnabled ? 'preuzimanje u radnji' : null]
        .filter(Boolean)
        .join(' i ')
      return {
        title: 'Dostava i preuzimanje',
        detail: methods ? `${methods.charAt(0).toUpperCase()}${methods.slice(1)} · ${fee}.` : 'Nijedan način isporuke nije uključen.',
        href: '/admin/podesavanja',
        action: 'Podesi',
      }
    }
    case 'photos':
      return {
        title: 'Fotografije proizvoda',
        detail:
          catalog.activeProducts > 0
            ? `${formatNumber(catalog.activeWithPhoto)} od ${productsLabel(catalog.activeProducts)} ima fotografiju.`
            : 'Još nema aktivnih proizvoda.',
        href: '/admin/proizvodi/fotografisanje',
        action: 'Fotografiši',
      }
    case 'workers':
      return {
        title: 'Nalozi za radnice',
        detail:
          team.workers > 0
            ? `${formatNumber(team.workers)} ${team.workers === 1 ? 'nalog' : 'naloga'}${
                team.workersPendingFirstLogin > 0 ? ` · ${formatNumber(team.workersPendingFirstLogin)} čeka prvu prijavu` : ''
              }.`
            : 'Napravite naloge da bi radnice videle porudžbine u Pultu.',
        href: '/admin/tim',
        action: 'Tim',
      }
    case 'announcement':
    default:
      return {
        title: 'Obaveštenje za kupce',
        detail: settings.announcement ? 'Prikazuje se na vrhu prodavnice.' : 'Neobavezno — npr. radno vreme za praznike.',
        href: '/admin/podesavanja',
        action: 'Napiši',
      }
  }
}

export function ReadinessPanel({ data, className = '' }: { data: AdminStats; className?: string }) {
  const { readiness, catalog } = data
  const ready = readiness.done === readiness.total

  const catalogTiles: Array<{ label: string; value: number; href: string }> = [
    { label: 'Aktivnih proizvoda', value: catalog.activeProducts, href: '/admin/proizvodi?status=aktivni' },
    { label: 'Kategorija', value: catalog.categoriesWithProducts, href: '/admin/kategorije' },
    { label: 'Bez fotografije', value: catalog.activeWithoutPhoto, href: '/admin/proizvodi?foto=bez' },
    { label: 'Istaknutih', value: catalog.featured, href: '/admin/proizvodi?istaknuto=1' },
    { label: 'Samo u radnji', value: catalog.pickupOnly, href: '/admin/proizvodi' },
    { label: 'Nema na stanju', value: catalog.outOfStock, href: '/admin/proizvodi' },
  ]

  return (
    <section
      data-testid="admin-readiness"
      aria-labelledby="spremnost-naslov"
      className={`relative overflow-hidden rounded-3xl bg-forest-900/60 p-5 ring-1 ring-cream-100/10 sm:p-6 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`glow-blob -right-20 -top-24 h-56 w-56 ${ready ? 'bg-leaf-400/15' : 'bg-honey-400/10'}`}
      />
      <div className="relative flex items-center gap-5">
        <ProgressRing
          value={readiness.total ? readiness.done / readiness.total : 0}
          size={104}
          stroke={10}
          label={`Spremnost prodavnice: ${readiness.percent}%`}
        >
          <span className="font-display text-2xl font-semibold text-cream-50">{readiness.percent}%</span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-cream-200/55">Spremnost prodavnice</p>
          <h2 id="spremnost-naslov" className="mt-1 font-display text-xl leading-snug text-cream-50">
            {ready ? 'Sve je spremno za porudžbine' : `Urađeno ${readiness.done} od ${readiness.total}`}
          </h2>
          <p className="mt-1 text-sm text-cream-200/65">
            {ready ? 'Ostaje samo da pratite porudžbine.' : 'Dovršite preostale korake — svaki vodi pravo na podešavanje.'}
          </p>
        </div>
      </div>

      <ul className="relative mt-5 space-y-1.5">
        {readiness.items.map((item) => {
          const copy = copyFor(item.key, data)
          const infoOnly = item.key === 'delivery' && item.done && data.settings.deliveryFee === null
          return (
            <li key={item.key}>
              <Link
                href={copy.href}
                className="group flex min-h-[56px] items-center gap-3 rounded-2xl px-3 py-2 transition hover:bg-cream-100/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
              >
                {item.done ? (
                  infoOnly ? (
                    <Info className="h-5 w-5 shrink-0 text-sky-300" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-leaf-300" aria-hidden="true" />
                  )
                ) : (
                  <Circle className={`h-5 w-5 shrink-0 ${item.optional ? 'text-cream-200/30' : 'text-honey-300'}`} aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-cream-50">
                    {copy.title}
                    {item.optional ? <span className="ml-1.5 text-xs font-normal text-cream-200/45">neobavezno</span> : null}
                    <span className="sr-only">{item.done ? ' — urađeno' : ' — nije urađeno'}</span>
                  </span>
                  <span className="block text-xs leading-relaxed text-cream-200/60">{copy.detail}</span>
                </span>
                <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-leaf-300 sm:inline-flex">
                  {copy.action}
                  <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="relative mt-5 border-t border-cream-100/10 pt-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-cream-200/55">Katalog</p>
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {catalogTiles.map((tile) => (
            <li key={tile.label} className="min-w-0">
              <Link
                href={tile.href}
                className="block min-h-[56px] rounded-2xl bg-forest-950/50 px-3 py-2.5 ring-1 ring-inset ring-cream-100/[0.08] transition hover:ring-cream-100/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300"
              >
                <span className="block truncate text-xs text-cream-200/55">{tile.label}</span>
                <span className="mt-0.5 block font-display text-xl font-semibold tabular-nums text-cream-50">
                  {formatNumber(tile.value)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
