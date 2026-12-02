// Okvir svih strana prodavnice (/prodavnica/*): zaglavlje sajta, traka izloga (kategorije, pretraga,
// nalog, korpa), sadržaj strane, podnožje i klijentska ostrva korpe (fioka, obaveštenje, donja traka).
// Kategorije za traku čitamo uz zaštitu — ako baza nije dostupna, traka ostaje samo sa pretragom.
// Bez šablona naslova: važi korenski '%s | UNA Zdrava Hrana Kragujevac'.
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { UiProvider } from '@/components/admin/ui'
import { CartAddedNotice } from '@/components/shop/storefront/CartAddedNotice'
import { CartDrawer } from '@/components/shop/storefront/CartDrawer'
import { MobileCartBar } from '@/components/shop/storefront/MobileCartBar'
import { ShopToolbar, type ToolbarCategory } from '@/components/shop/storefront/ShopToolbar'
import Footer from '@/components/ui/Footer'
import Header from '@/components/ui/Header'
import { getCategories } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'

// Spisak kategorija u traci osvežava se najkasnije na pet minuta i na stranama koje se inače ne menjaju.
export const revalidate = 300

export const metadata: Metadata = {
  manifest: '/prodavnica/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'UNA Prodavnica', statusBarStyle: 'default' },
}

async function loadToolbarCategories(): Promise<ToolbarCategory[]> {
  if (!isShopConfigured()) return []
  try {
    const categories = await getCategories()
    return categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      icon: c.icon,
      tone: c.tone,
      productCount: c.productCount,
    }))
  } catch (err) {
    console.error('[prodavnica] kategorije za traku nisu učitane:', err instanceof Error ? err.message : 'nepoznata greška')
    return []
  }
}

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const categories = await loadToolbarCategories()

  return (
    <UiProvider theme="light">
      <a
        href="#sadrzaj"
        className="sr-only z-[100] rounded-xl bg-leaf-700 px-5 py-3 font-sans text-sm font-bold text-cream-50 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Preskoči na sadržaj
      </a>
      <div className="hidden sm:block"><Header solid /></div>
      <div className="sm:pt-[76px]">
        <ShopToolbar categories={categories} />
        <main id="sadrzaj" tabIndex={-1} className="min-h-[60vh] focus:outline-none">
          {children}
        </main>
      </div>
      <Footer />
      <CartDrawer />
      <CartAddedNotice />
      <MobileCartBar />
    </UiProvider>
  )
}
