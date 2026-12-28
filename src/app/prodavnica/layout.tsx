// Okvir svih strana prodavnice (/prodavnica/*): traka dok se porudžbine ne primaju, zaglavlje sa pretragom,
// sadržaj, podnožje i klijentska ostrva korpe (fioka, obaveštenje, donja navigacija).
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
import { StoreNoticeBar } from '@/components/shop/storefront/StoreNoticeBar'
import { AutoRefresh } from '@/components/shop/ui/AutoRefresh'
import { getCategories, getPublicSettings, listProducts } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { storeNotice, type StoreNotice } from '@/lib/shop/store-status'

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
  notice: StoreNotice | null
}

const EMPTY_FRAME: Frame = { categories: [], hasOffers: false, notice: null }

async function loadFrame(): Promise<Frame> {
  if (!isShopConfigured()) return EMPTY_FRAME
  try {
    const [categories, offers, settings] = await Promise.all([getCategories(), listProducts({ offers: true, pageSize: 1 }), getPublicSettings()])
    return {
      categories: categories.map((c) => ({ slug: c.slug, name: c.name, icon: c.icon, tone: c.tone, productCount: c.productCount })),
      hasOffers: offers.total > 0,
      notice: storeNotice(settings),
    }
  } catch (err) {
    console.error('[prodavnica] okvir nije učitan:', err instanceof Error ? err.message : 'nepoznata greška')
    return EMPTY_FRAME
  }
}

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const { categories, hasOffers, notice } = await loadFrame()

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
        <StoreNoticeBar notice={notice} />
        {/* okvir ostaje isti dok kupac ide sa strane na stranu, pa bi obaveštenje stajalo i posle otvaranja */}
        {notice ? <AutoRefresh intervalMs={60000} /> : null}
        <ShopHeader categories={categories} hasOffers={hasOffers} />
        <main id="sadrzaj" tabIndex={-1} className="min-h-[62vh] focus:outline-none">
          {children}
        </main>
        <ShopFooter />
      </div>
      <CartDrawer />
      <CartAddedNotice waiting={notice !== null} />
      <ShopTabBar hasOffers={hasOffers} />
      <span hidden dangerouslySetInnerHTML={{ __html: '<!--/email_off-->' }} />
    </UiProvider>
  )
}
