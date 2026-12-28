// Pločice kategorija sa crtežom. `rail` = dva reda koja se prevlače prstom (početna na telefonu), na
// širokom ekranu mreža; `grid` = strana „Kategorije", gde ceo izbor staje na jedan ekran telefona.
import Link from 'next/link'
import { ProductArt } from '@/components/shop/ui/ProductArt'
import { toneClasses } from '@/components/shop/ui/tones'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl } from '@/lib/shop/urls'
import { shortCategoryName } from './labels'

export type TileCategory = Pick<PublicCategory, 'slug' | 'name' | 'icon' | 'tone' | 'productCount'>

const LIST = {
  rail: 'shop-rail grid auto-cols-[84px] grid-flow-col grid-rows-2 gap-x-2.5 gap-y-3 lg:mx-0 lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-9 lg:grid-rows-none lg:gap-x-3 lg:gap-y-5 lg:overflow-visible lg:px-0',
  grid: 'grid grid-cols-3 gap-x-2.5 gap-y-3 min-[560px]:grid-cols-4 md:grid-cols-6 lg:gap-x-4 lg:gap-y-6',
}

export function CategoryTiles({ categories, variant, className = '' }: { categories: TileCategory[]; variant: keyof typeof LIST; className?: string }) {
  const grid = variant === 'grid'
  return (
    <ul className={`${LIST[variant]} ${className}`}>
      {categories.map((category) => (
        <li key={category.slug} className="min-w-0">
          <Link
            href={categoryUrl(category.slug)}
            prefetch={false}
            data-testid="shop-category-card"
            className="group block rounded-[20px] text-center transition-transform active:scale-95 motion-reduce:transition-none"
          >
            <span
              className={`flex items-center justify-center overflow-hidden rounded-[20px] ${toneClasses(category.tone).tile} ${
                grid ? 'h-[clamp(62px,8.7svh,104px)] lg:h-auto lg:aspect-[4/3]' : 'aspect-[84/66] lg:aspect-square'
              }`}
            >
              <ProductArt
                name=""
                icon={category.icon}
                tone={category.tone}
                plain
                className="h-[84%] w-[84%] transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            </span>
            <span className="mt-1.5 line-clamp-2 block font-sans text-xs font-bold leading-tight text-forest-900 lg:text-[13px]">
              {shortCategoryName(category.name)}
            </span>
            {grid ? (
              <span className="block font-sans text-[11px] font-semibold tabular-nums text-forest-800/55">{category.productCount}</span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  )
}
