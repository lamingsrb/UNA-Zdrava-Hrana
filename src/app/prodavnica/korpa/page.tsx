// Korpa kao cela strana (/prodavnica/korpa): artikli, količine, izbor dostave i iznos sa servera.
// Sadržaj korpe živi u pregledaču, pa strana nije za pretraživače.
import type { Metadata } from 'next'
import { CartView } from '@/components/shop/storefront/CartView'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import type { PublicSettings } from '@/lib/shop/types'
import { CART_URL } from '@/lib/shop/urls'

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
    <div className="container-shop pt-4 lg:pt-8">
      <StoreBanner settings={settings} className="mb-4" />
      <h1 className="font-display text-2xl font-semibold text-forest-900 lg:text-4xl">Korpa</h1>
      <div className="mt-4 lg:mt-6">
        <CartView variant="page" showClosedNotice={false} />
      </div>
    </div>
  )
}
