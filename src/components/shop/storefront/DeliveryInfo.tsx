// Traka "Dostava i preuzimanje": kurir, rok isporuke, cena dostave, prag besplatne dostave,
// najmanji iznos i radno vreme radnje. Sve vrednosti dolaze iz podešavanja prodavnice i site.ts.
import { Clock, MapPin, ShieldCheck, Truck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { courierDisplayName, deliveryFeeSentence, formatRsd } from '@/lib/shop/format'
import type { PublicSettings } from '@/lib/shop/types'
import { site } from '@/lib/site'

interface Tile {
  key: string
  icon: LucideIcon
  title: string
  body: ReactNode
}

export interface DeliveryInfoProps {
  settings: PublicSettings
  /** compact = okvir u stranici proizvoda (jedna kolona, bez naslova sekcije) */
  variant?: 'strip' | 'compact'
  className?: string
}

export function pickupHoursLines(): string[] {
  const { weekdays, sunday } = site.hours
  return [`${weekdays.label}: ${weekdays.opens}–${weekdays.closes}`, `${sunday.label}: ${sunday.opens}–${sunday.closes}`]
}

export function DeliveryInfo({ settings, variant = 'strip', className = '' }: DeliveryInfoProps) {
  const fee = deliveryFeeSentence({
    deliveryFee: settings.deliveryFee,
    freeDeliveryOver: settings.freeDeliveryOver,
    courierName: settings.courierName,
  })
  const cutoff = settings.orderCutoffText ? settings.orderCutoffText.trim() : ''
  // naziv kurira i rok isporuke prikazujemo samo kada ih je vlasnik upisao
  const courier = courierDisplayName(settings.courierName)

  const tiles: Tile[] = [
    {
      key: 'kurir',
      icon: Truck,
      title: settings.courierEnabled ? 'Dostava širom Srbije' : 'Dostava kurirom',
      body: settings.courierEnabled ? (
        <>
          <span className="block">
            {courier ? `Šaljemo putem kurirske službe ${courier}` : 'Šaljemo kurirskom službom na adrese u Srbiji'}
            {settings.deliveryTimeText ? ` — ${settings.deliveryTimeText}` : ''}.
          </span>
          <span className="mt-1 block">{fee}</span>
        </>
      ) : (
        <span className="block">
          Dostava kurirom trenutno nije dostupna
          {settings.pickupEnabled ? ' — porudžbinu možete da preuzmete u radnji.' : '.'}
        </span>
      ),
    },
    {
      key: 'preuzimanje',
      icon: MapPin,
      title: 'Preuzimanje u radnji',
      body: settings.pickupEnabled ? (
        <>
          <span className="block">
            {site.address.street}, {site.address.landmarkInline}.
          </span>
          {pickupHoursLines().map((line) => (
            <span key={line} className="block tabular-nums">
              {line}
            </span>
          ))}
        </>
      ) : (
        <span className="block">Lično preuzimanje u radnji trenutno nije dostupno.</span>
      ),
    },
    {
      key: 'placanje',
      icon: ShieldCheck,
      title: 'Plaćanje pouzećem',
      body: (
        <>
          <span className="block">Porudžbinu plaćate tek kada je preuzmete — kuriru ili u radnji.</span>
          {settings.minOrder > 0 ? (
            <span className="mt-1 block">Najmanji iznos porudžbine je {formatRsd(settings.minOrder)}.</span>
          ) : null}
        </>
      ),
    },
  ]
  if (cutoff) {
    tiles.push({ key: 'rok', icon: Clock, title: 'Rok za poručivanje', body: <span className="block">{cutoff}</span> })
  }

  if (variant === 'compact') {
    return (
      <ul className={`divide-y divide-cream-200 rounded-3xl border border-cream-200 bg-paper shadow-soft ${className}`}>
        {tiles.map((tile) => {
          const Icon = tile.icon
          return (
            <li key={tile.key} className="flex gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 font-sans text-sm leading-relaxed text-forest-800/80">
                <p className="font-bold text-forest-900">{tile.title}</p>
                {tile.body}
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section aria-labelledby="dostava-naslov" className={className}>
      <div className="overflow-hidden rounded-[28px] border border-cream-200 bg-cream-50 p-5 shadow-soft sm:p-8">
        <p className="font-sans text-xs font-bold uppercase tracking-widest text-leaf-700">Dostava i preuzimanje</p>
        <h2 id="dostava-naslov" className="mt-2 font-display text-2xl font-semibold text-forest-900 sm:text-3xl">
          Kako do vaše porudžbine
        </h2>
        <ul className={`mt-6 grid gap-3 sm:grid-cols-2 ${tiles.length > 3 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
          {tiles.map((tile) => {
            const Icon = tile.icon
            return (
              <li key={tile.key} className="flex gap-3 rounded-3xl bg-paper p-4 ring-1 ring-cream-200 sm:p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 font-sans text-sm leading-relaxed text-forest-800/80">
                  <p className="font-bold text-forest-900">{tile.title}</p>
                  {tile.body}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
