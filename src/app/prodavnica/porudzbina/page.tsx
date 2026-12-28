// Porudžbina: serverska strana čita aktuelna podešavanja (bez keša), a sav rad radi CheckoutForm. Dok
// prodavnica ne prima porudžbine, umesto obrasca stoji StoreClosed.
import type { Metadata } from 'next'
import { CheckoutForm } from '@/components/shop/checkout/CheckoutForm'
import { parseDeliveryMethod, pickInitialMethod } from '@/components/shop/checkout/checkout-helpers'
import { StoreClosed } from '@/components/shop/checkout/StoreClosed'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { readSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { storeNotice } from '@/lib/shop/store-status'
import type { PublicSettings } from '@/lib/shop/types'
import { CHECKOUT_URL } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Porudžbina',
  description:
    'Završite porudžbinu u UNA prodavnici zdrave hrane: dostava na adresu uz plaćanje pouzećem ili preuzimanje u radnji u Kragujevcu.',
  robots: { index: false, follow: false },
}

async function loadSettings(): Promise<PublicSettings | null> {
  if (!isShopConfigured()) return null
  try {
    return await readSettings()
  } catch (err) {
    console.error('[prodavnica/porudzbina] podešavanja nisu učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return null
  }
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const settings = await loadSettings()
  const notice = settings ? storeNotice(settings) : null
  if (notice) {
    return (
      <div className="container-shop pb-10 pt-5 lg:pb-16 lg:pt-12">
        <StoreClosed notice={notice} />
      </div>
    )
  }

  return (
    <div className="container-shop pb-8 pt-4 lg:pb-16 lg:pt-8">
      <h1 className="mb-3 font-display text-[26px] font-semibold leading-tight text-forest-900 sm:mb-5 sm:text-4xl">Završite porudžbinu</h1>
      {settings ? (
        <CheckoutForm settings={settings} initialMethod={pickInitialMethod(parseDeliveryMethod(searchParams.nacin), settings)} />
      ) : (
        <ShopUnavailable
          title="Porudžbine su trenutno nedostupne"
          message="Ne možemo da primimo porudžbinu preko sajta u ovom trenutku. Vaša korpa je sačuvana, pa pokušajte ponovo za nekoliko minuta ili poručite telefonom."
          retryHref={CHECKOUT_URL}
        />
      )}
    </div>
  )
}
