// Sve kategorije na jednom ekranu (kartica „Kategorije" u donjoj navigaciji).
import type { Metadata } from 'next'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { CategoryTiles } from '@/components/shop/storefront/CategoryTiles'
import { listHref } from '@/components/shop/storefront/list-params'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { getCategories } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatNumber } from '@/lib/shop/format'
import type { PublicCategory } from '@/lib/shop/types'
import { CATEGORIES_URL, SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Kategorije proizvoda',
  description: 'Orašasti plodovi, čajevi, med, žitarice, suplementi, začini, sve za torte i još mnogo toga u UNA prodavnici.',
  alternates: { canonical: CATEGORIES_URL },
}

export default async function CategoriesPage() {
  if (!isShopConfigured()) return <UnavailablePage retryHref={CATEGORIES_URL} />
  let categories: PublicCategory[]
  try {
    categories = await getCategories()
  } catch (err) {
    console.error('[prodavnica] kategorije nisu učitane:', err instanceof Error ? err.message : 'nepoznata greška')
    return <UnavailablePage retryHref={CATEGORIES_URL} />
  }
  const total = categories.reduce((sum, c) => sum + c.productCount, 0)

  return (
    <div className="container-shop pt-2.5 lg:pt-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold text-forest-900 lg:text-4xl">Kategorije</h1>
        <Link
          href={listHref(SHOP_BASE, { sve: true })}
          className="-mr-2 inline-flex h-11 items-center gap-1.5 px-2 font-sans text-sm font-bold text-leaf-700 hover:text-leaf-800"
        >
          Cela ponuda ({formatNumber(total)})
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <CategoryTiles categories={categories} variant="grid" className="mt-2 lg:mt-6" />
    </div>
  )
}
