// Vodoravni niz kategorija (čipovi) — na stranici kategorije i u praznim stanjima pretrage.
// Skroluje se unutar sopstvenog okvira, pa stranica nema vodoravni skrol ni na 360 px.
import Link from 'next/link'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { toneClasses } from '@/components/shop/ui/tones'
import type { PublicCategory } from '@/lib/shop/types'
import { SHOP_BASE, categoryUrl } from '@/lib/shop/urls'

export type ChipCategory = Pick<PublicCategory, 'slug' | 'name' | 'icon' | 'tone'>

export interface CategoryChipsProps {
  categories: ChipCategory[]
  activeSlug?: string | null
  /** prikaži čip "Sve" koji vodi na početak prodavnice */
  showAll?: boolean
  label?: string
  /** wrap = prelamanje u redove (prazno stanje), scroll = jedan red koji se skroluje */
  layout?: 'scroll' | 'wrap'
  className?: string
}

export function CategoryChips({
  categories,
  activeSlug = null,
  showAll = true,
  label = 'Kategorije',
  layout = 'scroll',
  className = '',
}: CategoryChipsProps) {
  if (!categories.length) return null
  const base =
    'inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 font-sans text-sm font-bold transition-colors'
  const list =
    layout === 'scroll'
      ? '-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10 [&::-webkit-scrollbar]:hidden'
      : 'flex flex-wrap justify-center gap-2'

  return (
    <nav aria-label={label} className={`min-w-0 ${className}`}>
      <ul className={list}>
        {showAll ? (
          <li className="shrink-0">
            <Link href={SHOP_BASE} className={`${base} bg-paper text-forest-900 ring-1 ring-cream-200 hover:bg-cream-200`}>
              Sve
            </Link>
          </li>
        ) : null}
        {categories.map((category) => {
          const active = category.slug === activeSlug
          const tone = toneClasses(category.tone)
          return (
            <li key={category.slug} className="shrink-0">
              <Link
                href={categoryUrl(category.slug)} prefetch={false}
                aria-current={active ? 'page' : undefined}
                className={`${base} ${
                  active
                    ? 'bg-forest-900 text-cream-50 shadow-soft'
                    : 'bg-paper text-forest-900 ring-1 ring-cream-200 hover:bg-cream-200'
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${
                    active ? 'bg-cream-50/15 text-honey-300' : `${tone.soft} ${tone.icon}`
                  }`}
                >
                  <CategoryIcon icon={category.icon} className="h-4 w-4" />
                </span>
                {category.name}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
