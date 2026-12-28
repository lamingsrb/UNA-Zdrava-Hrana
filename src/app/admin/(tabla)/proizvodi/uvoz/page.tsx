// Kontrolna tabla: katalog dobavljača (podaci sa deklaracije i fotografije) povezan sa artiklima po barkodu.
import type { Metadata } from 'next'
import { CatalogImport } from '@/components/admin/katalog/CatalogImport'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import { CATALOG_IMPORT_PATH } from '@/components/admin/katalog/shared'
import { catalogBrands } from '@/lib/shop/admin/catalog-import'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Katalog dobavljača' }

export default async function CatalogImportPage() {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null
  if (access.status === 'unavailable') return <CatalogUnavailable retryHref={CATALOG_IMPORT_PATH} />
  try {
    return <CatalogImport brands={await catalogBrands()} />
  } catch (err) {
    logCatalogError('katalog dobavljača', err)
    return <CatalogUnavailable retryHref={CATALOG_IMPORT_PATH} />
  }
}
