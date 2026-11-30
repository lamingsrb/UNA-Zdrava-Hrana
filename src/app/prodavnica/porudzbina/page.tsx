// Kasa: serverska stranica čita aktuelna podešavanja (bez keša), a sav rad radi CheckoutForm.
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { CheckoutForm } from '@/components/shop/checkout/CheckoutForm'
import { parseDeliveryMethod, pickInitialMethod } from '@/components/shop/checkout/checkout-helpers'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { readSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import type { PublicSettings } from '@/lib/shop/types'
import { CART_URL, CHECKOUT_URL } from '@/lib/shop/urls'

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

  return (
    <div className="container-custom py-8 sm:py-12">
      <header className="mb-8 max-w-2xl sm:mb-10">
        <Link
          href={CART_URL}
          className="-ml-2 mb-3 inline-flex min-h-[44px] items-center gap-2 rounded-full px-2 font-sans text-sm font-semibold text-ink/60 transition hover:text-forest-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Nazad u korpu
        </Link>
        <p className="eyebrow text-xs text-leaf-700">
          <span className="eyebrow-dot" aria-hidden="true" />
          Kasa
        </p>
        <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight text-forest-900 sm:text-4xl lg:text-5xl">
          Završite porudžbinu
        </h1>
        <p className="mt-3 max-w-xl font-sans text-base leading-relaxed text-ink/65 sm:text-lg">
          Tri kratka koraka, bez otvaranja naloga. Plaćate tek kada preuzmete porudžbinu.
        </p>
      </header>

      {settings ? (
        <CheckoutForm settings={settings} initialMethod={pickInitialMethod(parseDeliveryMethod(searchParams.nacin), settings)} />
      ) : (
        <ShopUnavailable
          title="Kasa je trenutno nedostupna"
          message="Ne možemo da primimo porudžbinu preko sajta u ovom trenutku. Vaša korpa je sačuvana — pokušajte ponovo za nekoliko minuta ili poručite telefonom."
          retryHref={CHECKOUT_URL}
        />
      )}
    </div>
  )
}
