// Kontrolna tabla — lista proizvoda (?q=, ?kategorija=<id>|bez, ?status=aktivni|neaktivni,
// ?foto=sa|bez, ?istaknuto=1, ?sort=, ?strana=). Prva strana se čita na serveru.
import type { Metadata } from 'next'
import Link from 'next/link'
import { Camera, LayoutGrid, Plus } from 'lucide-react'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { ProductsScreen } from '@/components/admin/katalog/ProductsScreen'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import {
  CATEGORIES_PATH,
  NEW_PRODUCT_PATH,
  PRODUCTS_PATH,
  QUICK_PHOTO_PATH,
  adminProductQueryString,
  parseAdminProductQuery,
  searchParamsGetter,
  withQueryString,
  type AdminCategory,
  type AdminProductListResult,
} from '@/components/admin/katalog/shared'
import { AdminPageHeader, buttonClasses } from '@/components/admin/ui'
import { listAdminCategories, listAdminProducts } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Proizvodi',
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null

  const query = parseAdminProductQuery(searchParamsGetter(searchParams))
  let initial: AdminProductListResult | null = null
  let categories: AdminCategory[] = []
  if (access.status === 'ok') {
    try {
      const loaded = await Promise.all([listAdminProducts(query), listAdminCategories()])
      initial = loaded[0]
      categories = loaded[1]
    } catch (err) {
      logCatalogError('lista proizvoda', err)
      initial = null
    }
  }

  return (
    <>
      <AdminPageHeader
        eyebrow="Katalog"
        title="Proizvodi"
        description="Cene, stanje, vidljivost i fotografije. Izmene odmah važe u prodavnici."
        actions={
          <>
            <Link href={CATEGORIES_PATH} className={buttonClasses('ghost', 'md', 'min-h-11')}>
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
              Kategorije
            </Link>
            <Link href={QUICK_PHOTO_PATH} className={buttonClasses('secondary', 'md', 'min-h-11')}>
              <Camera className="h-4 w-4" aria-hidden="true" />
              Fotografisanje
            </Link>
            <Link href={NEW_PRODUCT_PATH} className={buttonClasses('primary', 'md', 'min-h-11')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novi proizvod
            </Link>
          </>
        }
      />
      {initial ? (
        <ProductsScreen initial={initial} initialQuery={query} categories={categories} />
      ) : (
        <CatalogUnavailable retryHref={withQueryString(PRODUCTS_PATH, adminProductQueryString(query))} />
      )}
    </>
  )
}
