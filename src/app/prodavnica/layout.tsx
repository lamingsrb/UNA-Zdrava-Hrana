// Okvir svih strana prodavnice (/prodavnica/*): zaglavlje sa pretragom, sadržaj, podnožje i klijentska
// ostrva korpe (fioka, obaveštenje, donja navigacija).
// Kategorije se čitaju uz zaštitu: ako baza nije dostupna, zaglavlje ostaje samo sa pretragom.
// Bez šablona naslova: važi korenski '%s | UNA Zdrava Hrana Kragujevac'.
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { UiProvider } from '@/components/admin/ui'
import { CartAddedNotice } from '@/components/shop/storefront/CartAddedNotice'
import { CartDrawer } from '@/components/shop/storefront/CartDrawer'
import type { MenuCategory } from '@/components/shop/storefront/CategoryMenu'
import { ShopFooter } from '@/components/shop/storefront/ShopFooter'
import { ShopHeader } from '@/components/shop/storefront/ShopHeader'
import { ShopTabBar } from '@/components/shop/storefront/ShopTabBar'
import { getCategories, listProducts } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'

// Spisak kategorija osvežava se najkasnije na pet minuta i na stranama koje se inače ne menjaju.
export const revalidate = 300

export const metadata: Metadata = {
  manifest: '/prodavnica/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'UNA', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FCFAF5',
}

interface Frame {
  categories: MenuCategory[]
  hasOffers: boolean
}

async function loadFrame(): Promise<Frame> {
  if (!isShopConfigured()) return { categories: [], hasOffers: false }
  try {
    const [categories, offers] = await Promise.all([getCategories(), listProducts({ offers: true, pageSize: 1 })])
    return {
      categories: categories.map((c) => ({ slug: c.slug, name: c.name, icon: c.icon, tone: c.tone, productCount: c.productCount })),
      hasOffers: offers.total > 0,
    }
  } catch (err) {
    console.error('[prodavnica] kategorije za zaglavlje nisu učitane:', err instanceof Error ? err.message : 'nepoznata greška')
    return { categories: [], hasOffers: false }
  }
}

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const { categories, hasOffers } = await loadFrame()

  return (
    <UiProvider>
      {/* bez ovoga Cloudflare e-adresu u tekstu zameni sa „[email protected]“ dok se skripta ne izvrši */}
      <span hidden dangerouslySetInnerHTML={{ __html: '<!--email_off-->' }} />
      <a
        href="#sadrzaj"
        className="sr-only z-[100] rounded-xl bg-leaf-700 px-5 py-3 font-sans text-sm font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Preskoči na sadržaj
      </a>
      <div className="min-h-screen bg-canvas">
        <ShopHeader categories={categories} hasOffers={hasOffers} />
        <main id="sadrzaj" tabIndex={-1} className="min-h-[62vh] focus:outline-none">
          {children}
        </main>
        <ShopFooter />
      </div>
      <CartDrawer />
      <CartAddedNotice />
      <ShopTabBar hasOffers={hasOffers} />
      <span hidden dangerouslySetInnerHTML={{ __html: '<!--/email_off-->' }} />
    </UiProvider>
  )
}
