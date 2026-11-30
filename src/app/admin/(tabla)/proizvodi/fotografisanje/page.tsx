// Kontrolna tabla — fotografisanje redom (?kategorija=<id> za samo jednu kategoriju).
import type { Metadata } from 'next'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { QuickPhoto } from '@/components/admin/katalog/QuickPhoto'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import { QUICK_PHOTO_PATH, type AdminCategory } from '@/components/admin/katalog/shared'
import { listAdminCategories } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Fotografisanje',
}

export default async function QuickPhotoPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null
  if (access.status === 'unavailable') return <CatalogUnavailable retryHref={QUICK_PHOTO_PATH} />

  let categories: AdminCategory[]
  try {
    categories = await listAdminCategories()
  } catch (err) {
    logCatalogError('kategorije za fotografisanje', err)
    return <CatalogUnavailable retryHref={QUICK_PHOTO_PATH} />
  }
  const raw = Array.isArray(searchParams.kategorija) ? searchParams.kategorija[0] : searchParams.kategorija
  const wanted = raw && /^\d{1,9}$/.test(raw) ? parseInt(raw, 10) : null
  const initialCategory = wanted !== null && categories.some((c) => c.id === wanted) ? wanted : null
  return <QuickPhoto categories={categories} initialCategory={initialCategory} />
}
