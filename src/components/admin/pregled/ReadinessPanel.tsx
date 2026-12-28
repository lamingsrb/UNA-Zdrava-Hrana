'use client'

// Šta je u prodavnici podešeno, a šta nedostaje (prsten napretka i spisak sa linkovima), i brojevi kataloga.
import { CheckCircle2, ChevronRight, Circle } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ADMIN } from '@/components/admin/ui'
import type { AdminStats, ReadinessKey } from '@/lib/shop/admin/stats'
import { formatDateTime, formatNumber, formatRsd } from '@/lib/shop/format'
import { ProgressRing } from './primitives'
import { productsLabel } from './format'

interface ItemCopy {
  title: string
  detail: ReactNode
  href: string
}

function copyFor(key: ReadinessKey, data: AdminStats): ItemCopy {
  const { settings, catalog, team } = data
  switch (key) {
    case 'store_open':
      return {
        title: settings.storeOpen ? 'Prodavnica prima porudžbine' : settings.closedReason === 'uskoro' ? 'Prodavnica još nije puštena u rad' : 'Prodavnica je zatvorena',
        detail: settings.storeOpen ? 'Kupci mogu da poruče.' : 'Kupci razgledaju, ali ne mogu da poruče. Otvara se u Podešavanjima.',
        href: '/admin/podesavanja',
      }
    case 'seller_ids':
      return {
        title: 'PIB i matični broj',
        detail:
          settings.hasPib && settings.hasMb
            ? 'Upisani su i vide se u uslovima kupovine.'
            : 'Zakon traži da ih kupac vidi u uslovima kupovine.',
        href: '/admin/podesavanja',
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
        detail: methods ? `${methods.charAt(0).toUpperCase()}${methods.slice(1)}, ${fee}.` : 'Nijedan način isporuke nije uključen.',
        href: '/admin/podesavanja',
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
      }
    case 'workers':
      return {
        title: 'Nalozi za radnice',
        detail:
          team.workers > 0
            ? `${formatNumber(team.workers)} ${team.workers === 1 ? 'nalog' : 'naloga'}${
                team.workersPendingFirstLogin > 0 ? `, ${formatNumber(team.workersPendingFirstLogin)} čeka prvu prijavu` : ''
              }.`
            : 'Napravite naloge da bi radnice videle porudžbine u Pultu.',
        href: '/admin/tim',
      }
    case 'announcement':
    default:
      return {
        title: 'Obaveštenje za kupce',
        detail: settings.announcement ? 'Prikazuje se na vrhu prodavnice.' : 'Nije obavezno, na primer radno vreme za praznike.',
        href: '/admin/podesavanja',
      }
  }
}

export function ReadinessPanel({ data, className = '' }: { data: AdminStats; className?: string }) {
  const { readiness, catalog } = data
  const ready = readiness.done === readiness.total

  const catalogTiles: Array<{ label: string; value: number; href: string }> = [
    { label: 'Artikala na sajtu', value: catalog.activeProducts, href: '/admin/proizvodi?status=aktivni' },
    { label: 'Na akciji', value: catalog.activeOffers, href: '/admin/proizvodi?akcije=1' },
    { label: 'Istaknuto', value: catalog.featured, href: '/admin/proizvodi?istaknuto=1' },
    { label: 'Bez fotografije', value: catalog.activeWithoutPhoto, href: '/admin/proizvodi?status=aktivni&foto=bez' },
    { label: 'Trenutno nema', value: catalog.outOfStock, href: '/admin/proizvodi?status=aktivni&stanje=nema' },
    { label: 'Skriveno', value: catalog.inactiveProducts, href: '/admin/proizvodi?status=neaktivni' },
  ]

  return (
    <section data-testid="admin-readiness" aria-labelledby="spremnost-naslov" className={`${ADMIN.card} grid gap-5 p-5 sm:p-6 xl:grid-cols-2 xl:gap-8 ${className}`}>
      <div>
        <div className="flex items-center gap-4">
          <ProgressRing value={readiness.total ? readiness.done / readiness.total : 0} size={72} stroke={8} label={`Spremnost prodavnice: ${readiness.percent}%`}>
            <span className="text-[17px] font-extrabold tabular-nums text-forest-900">{readiness.percent}%</span>
          </ProgressRing>
          <div className="min-w-0">
            <h2 id="spremnost-naslov" className="text-lg font-extrabold leading-snug tracking-tight text-forest-900">
              {ready ? 'Prodavnica je potpuno podešena' : `Prodavnica: podešeno ${readiness.done} od ${readiness.total}`}
            </h2>
            <p className="mt-0.5 text-sm text-forest-900/65">{ready ? 'Ostaje samo da pratite porudžbine.' : 'Dodirnite stavku koja nedostaje.'}</p>
          </div>
        </div>
        <ul className="-mx-2 mt-3">
          {readiness.items.map((item) => {
            const copy = copyFor(item.key, data)
            return (
              <li key={item.key}>
                <Link href={copy.href} className={`group flex min-h-[56px] items-center gap-3 rounded-2xl px-2 py-1.5 transition hover:bg-forest-900/[0.03] ${ADMIN.focus}`}>
                  {item.done ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-leaf-700" aria-hidden="true" />
                  ) : (
                    <Circle className={`h-6 w-6 shrink-0 ${item.optional ? 'text-forest-900/30' : 'text-honey-700'}`} aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block text-[15px] font-bold text-forest-900">
                      {copy.title}
                      <span className="sr-only">{item.done ? ', urađeno' : ', nije urađeno'}</span>
                    </span>
                    <span className="block text-sm text-forest-900/65">{copy.detail}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-forest-900/30 transition group-hover:text-forest-900/70" aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="flex flex-col max-sm:hidden">
        <h3 className="text-lg font-extrabold tracking-tight text-forest-900">Katalog</h3>
        <ul className="mt-3 grid flex-1 grid-cols-3 gap-2 xl:auto-rows-fr xl:grid-cols-2 xl:gap-3">
          {catalogTiles.map((tile) => (
            <li key={tile.label} className="min-w-0">
              <Link href={tile.href} className={`flex h-full flex-col justify-center rounded-2xl bg-forest-900/[0.035] px-3.5 py-3 transition xl:px-5 hover:bg-forest-900/[0.06] ${ADMIN.focus}`}>
                <span className="block text-[22px] font-extrabold leading-tight tracking-tight tabular-nums text-forest-900 xl:text-[26px]">{formatNumber(tile.value)}</span>
                <span className="mt-0.5 block truncate text-[13px] font-semibold text-forest-900/60">{tile.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        {catalog.priceCaptureAt ? (
          <p className="mt-3 text-sm text-forest-900/65">
            Cene iz kase su očitane {formatDateTime(catalog.priceCaptureAt)}.
            {catalog.priceCaptureFresh ? null : <span className="font-bold text-honey-800"> Čeka se novo očitavanje.</span>}
          </p>
        ) : null}
      </div>
    </section>
  )
}
