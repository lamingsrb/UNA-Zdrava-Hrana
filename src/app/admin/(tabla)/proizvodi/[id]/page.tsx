// Kontrolna tabla — izmena proizvoda (/admin/proizvodi/123).
import type { Metadata } from 'next'
import { CatalogNotice, CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { ProductEditor } from '@/components/admin/katalog/ProductEditor'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import { PRODUCTS_PATH, productEditPath, type AdminCategory, type AdminProduct } from '@/components/admin/katalog/shared'
import { getAdminProduct, listAdminCategories } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Proizvod',
}

function parseId(raw: string): number | null {
  if (!/^\d{1,9}$/.test(raw)) return null
  const id = parseInt(raw, 10)
  return id > 0 ? id : null
}

export default async function EditProductPage({ params }: { params: { id: string } }) {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null
  const id = parseId(params.id)
  if (access.status === 'unavailable') return <CatalogUnavailable retryHref={id ? productEditPath(id) : PRODUCTS_PATH} />

  let product: AdminProduct | null = null
  let categories: AdminCategory[] = []
  if (id !== null) {
    try {
      const loaded = await Promise.all([getAdminProduct(id), listAdminCategories()])
      product = loaded[0]
      categories = loaded[1]
    } catch (err) {
      logCatalogError('proizvod', err)
      return <CatalogUnavailable retryHref={productEditPath(id)} />
    }
  }

  if (!product) {
    return (
      <CatalogNotice
        kind="missing"
        title="Proizvod nije pronađen"
        description="Možda je link pogrešan ili je proizvod u međuvremenu obrisan."
        primary={{ href: PRODUCTS_PATH, label: 'Nazad na proizvode' }}
      />
    )
  }
  return <ProductEditor key={product.id} product={product} categories={categories} />
}
