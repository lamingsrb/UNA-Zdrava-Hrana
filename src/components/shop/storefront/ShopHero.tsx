// Uvod prodavnice: jedna tema prema dobu godine, sa crtežima robe i jednim dugmetom. Dok prodavnica čeka
// otvaranje, na tom mestu je kartica uvezana mašnom. Na širokom ekranu pored nje stoje dve manje kartice.
// Serverska komponenta; ulazna animacija je CSS.
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { ProductArt } from '@/components/shop/ui/ProductArt'
import type { ArtInput } from '@/lib/shop/product-art'
import { belgradeDay } from '@/lib/shop/format'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl, CATEGORIES_URL, SHOP_BASE } from '@/lib/shop/urls'
import { listHref } from './list-params'
import { OpeningCard } from './OpeningCard'

interface Theme {
  /** prvi dan teme, "MM-DD" */
  from: string
  title: string
  text: string
  cta: string
  slug: string
  background: string
  art: ArtInput[]
}

const THEMES: Theme[] = [
  {
    from: '01-20',
    title: 'Topli čaj, dobar med',
    text: 'Listovi, korenje i plodovi na gram, i med iz naših krajeva.',
    cta: 'Čajevi i kafa',
    slug: 'cajevi-i-kafa',
    background: 'from-[#7A3E1D] to-[#4A2310]',
    art: [
      { name: 'Čaj od nane', unit: 'kg', tone: 'leaf', icon: 'coffee' },
      { name: 'Med livadski 900 g', tone: 'honey', icon: 'honey' },
      { name: 'Čaj od šipka 50 g', tone: 'rose', icon: 'coffee' },
    ],
  },
  {
    from: '03-01',
    title: 'Posna trpeza sa ukusom',
    text: 'Semenke, mahunarke, namazi i sve za posne kolače.',
    cta: 'Orašasti i semenke',
    slug: 'orasasti-plodovi-semenke',
    background: 'from-[#2C6A43] to-[#17432C]',
    art: [
      { name: 'Semenke bundeve', unit: 'kg', tone: 'leaf', icon: 'nut' },
      { name: 'Tahini 300 g', tone: 'honey', icon: 'honey' },
      { name: 'Urme', unit: 'kg', tone: 'orange', icon: 'nut' },
    ],
  },
  {
    from: '05-01',
    title: 'Užina za put i plažu',
    text: 'Orasi, suvo voće i sokovi, spakovani koliko vam treba.',
    cta: 'Orašasti i semenke',
    slug: 'orasasti-plodovi-semenke',
    background: 'from-[#1E6E72] to-[#0F4347]',
    art: [
      { name: 'Badem', unit: 'kg', tone: 'orange', icon: 'nut' },
      { name: 'Sok od borovnice 0,75 l', tone: 'violet', icon: 'cup-soda' },
      { name: 'Suve kajsije', unit: 'kg', tone: 'orange', icon: 'nut' },
    ],
  },
  {
    from: '09-01',
    title: 'Zdrava užina za školu',
    text: 'Štanglice, žitarice i orašasti plodovi za svaki dan.',
    cta: 'Slatkiši i grickalice',
    slug: 'slatkisi-i-grickalice',
    background: 'from-[#B4571B] to-[#7A3410]',
    art: [
      { name: 'Ovsena štanglica 40 g', tone: 'amber', icon: 'candy' },
      { name: 'Lešnik', unit: 'kg', tone: 'orange', icon: 'nut' },
      { name: 'Musli sa voćem 400 g', tone: 'rose', icon: 'wheat' },
    ],
  },
  {
    from: '11-10',
    title: 'Sve za slavu i praznike',
    text: 'Orasi, kakao, kore i ukrasi. Meru birate vi, od 100 grama.',
    cta: 'Za torte i kolače',
    slug: 'za-torte-i-proslave',
    background: 'from-[#1F5B3B] to-[#0F2E1E]',
    art: [
      { name: 'Orah jezgro', unit: 'kg', tone: 'orange', icon: 'nut' },
      { name: 'Med livadski 900 g', tone: 'honey', icon: 'honey' },
      { name: 'Kakao prah 200 g', tone: 'amber', icon: 'cake' },
    ],
  },
]

function themeFor(day: string): Theme {
  const md = day.slice(5)
  let found = THEMES[THEMES.length - 1]
  THEMES.forEach((theme) => {
    if (theme.from <= md) found = theme
  })
  return found
}

function SideCard({ href, title, text, art, className }: { href: string; title: string; text: string; art: ArtInput; className: string }) {
  return (
    <Link href={href} prefetch={false} className={`group relative flex min-h-0 flex-1 items-center overflow-hidden rounded-[28px] p-6 ${className}`}>
      <span className="relative z-10 max-w-[62%]">
        <span className="block font-display text-2xl font-semibold leading-tight text-forest-900">{title}</span>
        <span className="mt-1.5 block font-sans text-sm leading-snug text-forest-800/75">{text}</span>
        <span className="mt-3 inline-flex items-center gap-1.5 font-sans text-sm font-bold text-leaf-800">
          Pogledajte <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
        </span>
      </span>
      <ProductArt {...art} plain className="absolute -bottom-3 right-2 h-[92%] transition-transform duration-500 group-hover:-translate-y-1 motion-reduce:transition-none" />
    </Link>
  )
}

function ThemeCard({ theme, known }: { theme: Theme; known: boolean }) {
  return (
    <section aria-labelledby="uvod-naslov" className={`relative isolate overflow-hidden rounded-[26px] bg-gradient-to-br ${theme.background} text-white lg:rounded-[32px]`}>
      <div className="relative z-10 flex h-full max-w-[66%] flex-col justify-center p-5 motion-safe:animate-hero-in sm:max-w-[56%] lg:p-12">
        <h2 id="uvod-naslov" className="font-display text-[25px] font-semibold leading-[1.08] text-balance sm:text-4xl lg:text-[52px] lg:leading-[1.12]">
          {theme.title}
        </h2>
        <p className="mt-2 font-sans text-[13px] leading-snug text-white/80 sm:text-base lg:mt-4 lg:max-w-md lg:text-lg">{theme.text}</p>
        <Link
          href={known ? categoryUrl(theme.slug) : CATEGORIES_URL}
          prefetch={false}
          className="mt-3.5 inline-flex h-11 items-center gap-2 self-start whitespace-nowrap rounded-full bg-white px-4 font-sans text-sm font-extrabold text-forest-900 transition-transform active:scale-95 lg:mt-7 lg:h-[52px] lg:px-7 lg:text-base"
        >
          {known ? theme.cta : 'Kategorije'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 w-[56%] sm:w-1/2">
        <span className="absolute bottom-[-30%] right-[-12%] aspect-square h-[130%] rounded-full bg-white/10" />
        <ProductArt {...theme.art[1]} plain className="absolute bottom-[34%] right-[6%] h-[56%] motion-safe:animate-float-slow [animation-delay:-3s]" />
        <ProductArt {...theme.art[2]} plain className="absolute bottom-[3%] right-[44%] h-[50%] motion-safe:animate-float-slow [animation-delay:-5s] max-sm:hidden" />
        <ProductArt {...theme.art[0]} plain className="absolute bottom-[-2%] right-[2%] h-[64%] sm:right-[8%]" />
      </div>
    </section>
  )
}

export function ShopHero({ categories, looseCount, opening = false }: { categories: Pick<PublicCategory, 'slug'>[]; looseCount: number; opening?: boolean }) {
  const theme = themeFor(belgradeDay())
  const known = categories.some((c) => c.slug === theme.slug)

  return (
    <div className="grid gap-4 lg:h-[380px] lg:grid-cols-[minmax(0,1fr)_380px]">
      {opening ? <OpeningCard art={theme.art} /> : <ThemeCard theme={theme} known={known} />}

      <div className="hidden flex-col gap-4 lg:flex">
        <SideCard
          href={listHref(SHOP_BASE, { naMeru: true })}
          title="Kupujte na meru"
          text={looseCount ? `${looseCount} artikala merimo na gram, od 100 g.` : 'Merimo na gram, od 100 g.'}
          art={{ name: 'Badem', unit: 'kg', tone: 'orange', icon: 'nut' }}
          className="bg-[#FBE7D8]"
        />
        <SideCard
          href={known && theme.slug === 'cajevi-i-kafa' ? categoryUrl('med-i-namazi') : categoryUrl('cajevi-i-kafa')}
          title={theme.slug === 'cajevi-i-kafa' ? 'Med i namazi' : 'Čajevi i kafa'}
          text={theme.slug === 'cajevi-i-kafa' ? 'Bagremov, livadski, šumski i domaći namazi.' : 'Domaće trave, zeleni čajevi i mlevena kafa.'}
          art={{ name: '', tone: 'leaf', icon: theme.slug === 'cajevi-i-kafa' ? 'honey' : 'coffee' }}
          className="bg-[#E4F1E6]"
        />
      </div>
    </div>
  )
}
