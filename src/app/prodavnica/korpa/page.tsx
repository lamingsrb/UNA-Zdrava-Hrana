// Korpa kao cela strana (/prodavnica/korpa): artikli, količine, izbor dostave i iznos sa servera.
// Sadržaj korpe živi u pregledaču, pa strana nije za pretraživače.
import type { Metadata } from 'next'
import { Breadcrumbs } from '@/components/shop/storefront/Breadcrumbs'
import { CartView } from '@/components/shop/storefront/CartView'
import { EYEBROW_CLASS } from '@/components/shop/storefront/labels'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import type { PublicSettings } from '@/lib/shop/types'
import { CART_URL, SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Korpa',
  robots: { index: false, follow: false },
  alternates: { canonical: CART_URL },
}

export default async function CartPage() {
  if (!isShopConfigured()) return <UnavailablePage retryHref={CART_URL} />

  let settings: PublicSettings
  try {
    settings = await getPublicSettings()
  } catch (err) {
    console.error('[prodavnica] korpa nije učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return <UnavailablePage retryHref={CART_URL} />
  }

  return (
    <div className="container-custom py-8 sm:py-12">
      <StoreBanner settings={settings} className="mb-6 sm:mb-8" />
      <Breadcrumbs items={[{ label: 'Prodavnica', href: SHOP_BASE }, { label: 'Korpa' }]} />
      <p className={`mt-5 ${EYEBROW_CLASS}`}>Vaša porudžbina</p>
      <h1 className="mt-1.5 font-display text-3xl font-semibold text-forest-900 sm:text-4xl">Korpa</h1>
      <div className="mt-6 sm:mt-8">
        <CartView variant="page" showClosedNotice={false} />
      </div>
    </div>
  )
}
