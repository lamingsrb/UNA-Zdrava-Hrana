// Kompaktan uvod online prodavnice sa znacima poverenja. Serverska komponenta — ulazna animacija je
// CSS (hero-in) i gasi se kada korisnik traži manje pokreta.
import { ArrowRight, Leaf, MapPin, ShieldCheck, Sprout, Truck } from 'lucide-react'
import { plural } from '@/lib/shop/format'
import type { PublicSettings } from '@/lib/shop/types'
import { site } from '@/lib/site'

export interface ShopHeroProps {
  settings: Pick<PublicSettings, 'courierEnabled' | 'pickupEnabled'>
}

/** Uvodna rečenica samo o načinima koji su zaista uključeni u podešavanjima. */
function introSentence(courier: boolean, pickup: boolean): string {
  if (courier && pickup) return 'Poručite za par klikova — šaljemo kurirskom službom širom Srbije ili preuzmite u radnji u Bresnici.'
  if (courier) return 'Poručite za par klikova — šaljemo kurirskom službom širom Srbije.'
  if (pickup) return 'Poručite za par klikova i preuzmite porudžbinu u našoj radnji u Bresnici.'
  return 'Pogledajte ponudu, a porudžbinu nam javite telefonom ili svratite u radnju u Bresnici.'
}

export function ShopHero({ settings }: ShopHeroProps) {
  const years = site.yearsInBusiness
  const chips: { key: string; label: string; icon: typeof Truck }[] = []
  if (settings.courierEnabled) chips.push({ key: 'dostava', label: 'Dostava širom Srbije', icon: Truck })
  chips.push({ key: 'pouzece', label: 'Plaćanje pouzećem', icon: ShieldCheck })
  if (settings.pickupEnabled) chips.push({ key: 'radnja', label: 'Preuzimanje u radnji', icon: MapPin })
  chips.push({ key: 'iskustvo', label: `${years} ${plural(years, 'godina', 'godine', 'godina')} iskustva`, icon: Leaf })

  return (
    <section
      aria-labelledby="prodavnica-naslov"
      className="relative isolate overflow-hidden rounded-[32px] bg-gradient-to-br from-leaf-700 via-leaf-800 to-forest-900 px-5 py-5 text-cream-50 shadow-lift sm:px-10 sm:py-12 lg:px-14"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-honey-400/25 blur-3xl" />
        <div className="absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-leaf-400/25 blur-3xl" />
        <Sprout className="absolute -bottom-6 right-6 hidden h-44 w-44 rotate-12 text-cream-50/[0.07] md:block" strokeWidth={1.2} />
        <Leaf className="absolute right-44 top-8 hidden h-20 w-20 -rotate-12 text-honey-300/20 lg:block" strokeWidth={1.4} />
      </div>

      <div className="max-w-2xl motion-safe:animate-hero-in">
        <p className="inline-flex items-center gap-2 rounded-full bg-cream-50/10 px-3 py-1.5 font-sans text-xs font-bold uppercase tracking-widest text-honey-200 ring-1 ring-cream-50/15">
          <span className="h-1.5 w-1.5 rounded-full bg-honey-300" aria-hidden="true" />
          Online prodavnica
        </p>
        <h1
          id="prodavnica-naslov"
          className="mt-3 font-display text-[1.7rem] font-semibold leading-[1.08] text-balance sm:text-5xl lg:text-[3.4rem]"
        >
          Zdrava hrana,{' '}
          <span className="text-honey-300">{settings.courierEnabled ? 'na vašim vratima.' : 'spremna za vas.'}</span>
        </h1>
        <p className="mt-2 max-w-xl font-sans text-sm sm:mt-4 leading-relaxed text-cream-50/85 sm:text-lg">
          {introSentence(settings.courierEnabled, settings.pickupEnabled)}
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-6">
          <a
            href="#kategorije"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-honey-400 px-6 font-sans text-sm font-extrabold text-forest-950 shadow-glow-honey transition-transform hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            Pogledajte kategorije
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
          <a
            href="#svi-proizvodi"
            className="inline-flex min-h-[48px] items-center rounded-full px-6 font-sans text-sm font-bold text-cream-50 ring-1 ring-cream-50/35 transition-colors hover:bg-cream-50/10"
          >
            Svi proizvodi
          </a>
        </div>
      </div>

      <ul className="mt-4 hidden flex-wrap gap-2 sm:mt-8 sm:flex" aria-label="Zašto kod nas">
        {chips.map((chip, index) => {
          const Icon = chip.icon
          return (
            <li
              key={chip.key}
              style={{ animationDelay: `${0.15 + index * 0.08}s` }}
              className="inline-flex items-center gap-2 rounded-full bg-cream-50/10 px-3.5 py-2 font-sans text-xs font-bold text-cream-50 ring-1 ring-cream-50/15 backdrop-blur-sm motion-safe:animate-hero-in sm:text-sm"
            >
              <Icon className="h-4 w-4 text-honey-300" aria-hidden="true" />
              {chip.label}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
