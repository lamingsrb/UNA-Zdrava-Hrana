// Četiri odgovora koja kupac traži pre prve porudžbine: kako stiže, kada plaća, gde je radnja, koga da
// pozove. Vrednosti dolaze iz podešavanja prodavnice.
import { MapPin, Phone, ShieldCheck, Truck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { deliveryFeeSentence } from '@/lib/shop/format'
import type { PublicSettings } from '@/lib/shop/types'
import { site } from '@/lib/site'

export function TrustStrip({ settings, title, className = '' }: { settings: PublicSettings; title?: string; className?: string }) {
  const { weekdays, sunday } = site.hours
  const items: { icon: LucideIcon; title: string; body: ReactNode }[] = []
  if (settings.courierEnabled) {
    items.push({ icon: Truck, title: 'Šaljemo širom Srbije', body: settings.deliveryTimeText || deliveryFeeSentence(settings) })
  }
  items.push({ icon: ShieldCheck, title: 'Plaćate kad stigne', body: settings.pickupEnabled ? 'Gotovinom, kuriru ili u radnji.' : 'Gotovinom, kuriru na vratima.' })
  if (settings.pickupEnabled) {
    items.push({ icon: MapPin, title: 'Preuzmite u radnji', body: `Kragujevac, ${site.address.landmarkInline}. Pon–sub ${weekdays.opens}–${weekdays.closes}, ned ${sunday.opens}–${sunday.closes}.` })
  }
  items.push({
    icon: Phone,
    title: 'Tu smo za pitanja',
    body: (
      <a href={`tel:${site.phones.landline.e164}`} className="-my-2 inline-flex min-h-[40px] items-center font-bold text-leaf-700">
        {site.phones.landline.display}
      </a>
    ),
  })

  const list = (
    <ul className="grid gap-x-4 gap-y-4 rounded-[26px] bg-white p-4 ring-1 ring-forest-900/[0.06] min-[480px]:grid-cols-2 lg:grid-cols-4 lg:p-7">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <li key={item.title} className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 font-sans text-[13px] leading-snug text-forest-800/75">
              <p className="text-sm font-bold text-forest-900">{item.title}</p>
              {item.body}
            </div>
          </li>
        )
      })}
    </ul>
  )
  if (!title) return <div className={className}>{list}</div>
  return (
    <section aria-labelledby="kupovina-naslov" className={className}>
      <h2 id="kupovina-naslov" className="mb-3 font-display text-xl font-semibold text-forest-900 lg:mb-4 lg:text-[26px]">
        {title}
      </h2>
      {list}
    </section>
  )
}
