// Uvod početne dok prodavnica čeka zvanično otvaranje: kartica uvezana kao poklon, sa robom sezone ispod mašne.
// Serverska komponenta; ulazna animacija je CSS.
import { ArrowRight, MapPin } from 'lucide-react'
import Link from 'next/link'
import { ProductArt } from '@/components/shop/ui/ProductArt'
import type { ArtInput } from '@/lib/shop/product-art'
import { SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'
import { listHref } from './list-params'
import { Bow, Ribbon } from './OpeningRibbon'

export function OpeningCard({ art }: { art: ArtInput[] }) {
  return (
    <section aria-labelledby="uvod-naslov" data-testid="shop-opening" className="relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br from-[#1F5B3B] to-[#0F2E1E] text-white lg:rounded-[32px]">
      <div className="relative z-10 flex h-full max-w-[64%] flex-col justify-center p-5 motion-safe:animate-hero-in sm:max-w-[56%] lg:p-8 xl:p-12">
        <h2 id="uvod-naslov" className="font-display text-[25px] font-semibold leading-[1.08] text-balance sm:text-4xl lg:text-[38px] lg:leading-[1.12] xl:text-[52px]">
          Još malo pa otvaramo
        </h2>
        <p className="mt-2 text-pretty font-sans text-[13px] leading-snug text-white/85 sm:text-base lg:mt-4 lg:max-w-md xl:text-lg">
          Police su pune, samo još da vežemo mašnu. Razgledajte slobodno, a do otvaranja svratite u radnju.
        </p>
        <div className="mt-3.5 flex flex-wrap items-center gap-2.5 lg:mt-7">
          <Link
            href={listHref(SHOP_BASE, { sve: true })}
            prefetch={false}
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 font-sans text-sm font-extrabold text-forest-900 transition-transform active:scale-95 lg:h-[52px] lg:px-7 lg:text-base"
          >
            Razgledajte
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <a
            href={site.maps.directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 font-sans text-sm font-bold text-white ring-1 ring-white/30 transition-colors hover:bg-white/10 sm:inline-flex lg:h-[52px] lg:px-6 lg:text-base"
          >
            <MapPin className="h-4 w-4 text-honey-300" aria-hidden="true" />
            Naša radnja
          </a>
        </div>
      </div>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <ProductArt {...art[1]} plain className="absolute bottom-[-3%] right-[25%] h-[42%] sm:right-[27%] lg:h-[46%]" />
        <ProductArt {...art[0]} plain className="absolute bottom-[-4%] right-[3%] h-[50%] lg:right-[5%] lg:h-[56%]" />
        <Ribbon className="absolute left-[82%] top-[34%] h-[30px] w-[160%] -translate-x-1/2 -translate-y-1/2 rotate-[38deg] shadow-[0_10px_24px_-8px_rgb(0_0_0/0.55)] sm:left-[80%] lg:h-[54px]" />
        <span className="absolute left-[82%] top-[34%] block w-[132px] -translate-x-1/2 -translate-y-[45%] -rotate-[14deg] drop-shadow-[0_10px_14px_rgb(0_0_0/0.45)] sm:left-[80%] sm:w-[190px] lg:w-[280px]">
          <Bow lively className="block w-full" />
        </span>
      </div>
    </section>
  )
}
