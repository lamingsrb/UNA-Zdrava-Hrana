// Strana porudžbine dok prodavnica ne prima porudžbine: nema obrasca, pa kupac ne upisuje podatke uzalud.
// Bez klijentskog koda; ako se prodavnica zatvori dok je obrazac otvoren, to javlja sam obrazac.
import { Clock, Phone } from 'lucide-react'
import Link from 'next/link'
import { Bow, Ribbon } from '@/components/shop/storefront/OpeningRibbon'
import type { StoreNotice } from '@/lib/shop/store-status'
import { CART_URL, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

const button = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 font-sans text-[15px] font-bold transition-colors'

export function StoreClosed({ notice }: { notice: StoreNotice }) {
  const { weekdays, sunday } = site.hours
  const soon = notice.reason === 'uskoro'
  return (
    <section
      aria-labelledby="zatvoreno-naslov"
      data-testid="checkout-store-closed"
      className={`relative mx-auto max-w-xl overflow-hidden rounded-[28px] bg-white px-6 pb-8 text-center ring-1 ring-forest-900/[0.06] sm:px-10 sm:pb-10 ${soon ? 'pt-[150px] sm:pt-[176px]' : 'pt-10'}`}
    >
      {soon ? (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[116px] bg-gradient-to-br from-[#1F5B3B] to-[#0F2E1E] sm:h-[136px]">
          <Ribbon className="absolute inset-x-0 bottom-[-15px] h-[30px]" />
          <span className="absolute bottom-0 left-1/2 block w-[150px] -translate-x-1/2 translate-y-[42%] drop-shadow-[0_8px_10px_rgb(0_0_0/0.3)] sm:w-[176px]">
            <Bow lively className="block w-full" />
          </span>
        </div>
      ) : (
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-honey-100 text-honey-700">
          <Clock className="h-7 w-7" aria-hidden="true" />
        </span>
      )}
      <h1 id="zatvoreno-naslov" className="mt-5 text-balance font-display text-[28px] font-semibold leading-tight text-forest-900 sm:text-4xl">
        {soon ? 'Još malo pa otvaramo' : 'Porudžbine trenutno ne primamo'}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-pretty font-sans text-[15px] leading-relaxed text-forest-800/80">
        {notice.text} {soon ? 'Korpa vas čeka na ovom uređaju, pa kad otvorimo samo nastavite.' : null}
      </p>
      <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
        <Link href={SHOP_BASE} className={`${button} bg-leaf-700 text-white hover:bg-leaf-800`}>
          Razgledajte dalje
        </Link>
        <Link href={CART_URL} className={`${button} text-leaf-800 ring-1 ring-forest-900/10 hover:bg-leaf-50`}>
          Moja korpa
        </Link>
      </div>
      <p className="mt-6 border-t border-forest-900/[0.07] pt-5 font-sans text-sm leading-relaxed text-forest-800/75">
        Radnja u Kragujevcu, {site.address.landmarkInline}, radi pon–sub {weekdays.opens}–{weekdays.closes} i ned {sunday.opens}–{sunday.closes}.{' '}
        <a href={`tel:${site.phones.landline.e164}`} className="inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-leaf-700">
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {site.phones.landline.display}
        </a>
      </p>
    </section>
  )
}
