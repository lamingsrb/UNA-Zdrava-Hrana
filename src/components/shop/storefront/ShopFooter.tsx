// Podnožje prodavnice: kontakt i radno vreme, pravne strane i veza sa glavnim sajtom. Na telefonu je
// zbijeno (linkovi teku u redu, bez kolona) i ostavlja mesta donjoj navigaciji.
import { Clock, MapPin, Phone } from 'lucide-react'
import Image from 'next/image'
import { siteHref } from '@/lib/shop/hosting'
import { LEGAL_LINKS } from '@/lib/shop/urls'
import { site } from '@/lib/site'

const SITE_LINKS = [
  { href: '/#o-nama', label: 'O nama' },
  { href: '/recepti', label: 'Recepti' },
  { href: '/blog', label: 'Blog' },
  { href: '/#kontakt', label: 'Kontakt' },
]

export function ShopFooter() {
  const { weekdays, sunday } = site.hours
  const link = 'inline-flex min-h-[36px] items-center font-sans text-sm text-cream-100/75 transition-colors hover:text-white'
  const links = 'flex flex-wrap gap-x-5 sm:block'
  return (
    <footer className="mt-10 bg-forest-950 pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-cream-100/75 lg:mt-20 lg:pb-0">
      <div className="container-shop grid gap-3 py-6 sm:grid-cols-2 sm:gap-6 sm:py-8 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:gap-10 lg:py-14">
        <div>
          <div className="flex items-center gap-3">
            <Image src="/una-logo.svg" alt="" width={40} height={40} className="h-10 w-10" />
            <span className="font-display text-xl font-bold text-white">UNA zdrava hrana</span>
          </div>
          <p className="mt-2 max-w-xs font-sans text-sm leading-relaxed sm:mt-3">
            Prodavnica u Kragujevcu, {site.address.landmarkInline}, već {site.yearsInBusiness} godina.
          </p>
        </div>
        <ul className="grid grid-cols-2 items-center gap-x-4 border-b border-white/10 pb-3 sm:block sm:space-y-1 sm:border-0 sm:pb-0" aria-label="Kontakt">
          <li>
            <a href={`tel:${site.phones.landline.e164}`} className={`${link} gap-2.5 font-bold text-white`}>
              <Phone className="h-4 w-4 text-honey-300" aria-hidden="true" />
              {site.phones.landline.display}
            </a>
          </li>
          <li className="order-last col-span-2">
            <a href={site.maps.directionsUrl} target="_blank" rel="noopener noreferrer" className={`${link} gap-2.5`}>
              <MapPin className="h-4 w-4 shrink-0 text-honey-300" aria-hidden="true" />
              {site.address.street}, {site.address.city}
            </a>
          </li>
          <li className="flex gap-2.5 font-sans text-sm sm:pt-1.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-honey-300" aria-hidden="true" />
            <span className="tabular-nums">
              Pon–sub {weekdays.opens}–{weekdays.closes}
              <br />
              Nedelja {sunday.opens}–{sunday.closes}
            </span>
          </li>
        </ul>
        <nav aria-label="Kupovina" className={links}>
          {LEGAL_LINKS.map((item) => (
            <a key={item.href} href={item.href} className={`${link} sm:flex`}>
              {item.label}
            </a>
          ))}
        </nav>
        <nav aria-label="Sajt UNA" className={`${links} -mt-3 sm:mt-0`}>
          {SITE_LINKS.map((item) => (
            <a key={item.href} href={siteHref(item.href)} className={`${link} sm:flex`}>
              {item.label}
            </a>
          ))}
        </nav>
      </div>
      <p className="border-t border-white/10 py-3 text-center sm:py-4 font-sans text-xs text-cream-100/55">
        © {new Date().getFullYear()} {site.name}
      </p>
    </footer>
  )
}
