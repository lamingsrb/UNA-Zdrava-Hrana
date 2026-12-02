'use client'

// Lepljiva traka prodavnice odmah ispod glavnog zaglavlja: kategorije, pretraga, nalog i korpa.
// Na strani porudžbine se ne prikazuje (kupac tada treba samo da završi poručivanje).
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { ShoppingBag, User } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { useMounted } from '@/components/admin/ui'
import { openCart, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { ACCOUNT_URL, CHECKOUT_URL, SHOP_BASE } from '@/lib/shop/urls'
import { CategoryMenu, type MenuCategory } from './CategoryMenu'
import { CART_BUMP_EVENT } from './fly-to-cart'
import { SearchBox } from './SearchBox'

export type ToolbarCategory = MenuCategory

/** upit iz adrese prikazuje se u polju samo na listi prodavnice (/prodavnica?q=…) */
function SearchFromUrl() {
  const params = useSearchParams()
  const pathname = usePathname() || ''
  const q = pathname === SHOP_BASE && params ? params.get('q') || '' : ''
  return <SearchBox initialQuery={q} />
}

function AccountLink({ active }: { active: boolean }) {
  return (
    <Link
      href={ACCOUNT_URL}
      aria-label="Moj nalog"
      aria-current={active ? 'page' : undefined}
      data-testid="shop-account-link"
      className={`inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-3 font-sans text-sm font-bold shadow-soft ring-1 transition-colors md:px-4 ${
        active ? 'bg-cream-200 text-forest-900 ring-cream-300' : 'bg-paper text-forest-900 ring-cream-200 hover:bg-cream-100'
      }`}
    >
      <User className="h-5 w-5 text-leaf-700" aria-hidden="true" />
      <span className="hidden md:inline" aria-hidden="true">
        Moj nalog
      </span>
    </Link>
  )
}

function CartButton() {
  const count = useCartCount()
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const controls = useAnimationControls()

  useEffect(() => {
    const onBump = () => {
      if (reduce) return
      void controls.start({ scale: [1, 1.16, 0.95, 1], transition: { duration: 0.45, ease: 'easeOut' } })
    }
    window.addEventListener(CART_BUMP_EVENT, onBump)
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump)
  }, [controls, reduce])

  const shown = mounted ? count : 0

  return (
    <motion.button
      type="button"
      onClick={openCart}
      animate={controls}
      aria-haspopup="dialog"
      aria-label={!mounted ? 'Korpa' : shown > 0 ? `Korpa, ${itemsLabel(shown)}` : 'Korpa je prazna'}
      data-testid="shop-cart-button"
      data-cart-target="toolbar"
      className="relative inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-leaf-700 px-3 font-sans text-sm font-bold text-cream-50 shadow-soft transition-colors hover:bg-leaf-800 md:px-4"
    >
      <ShoppingBag className="h-5 w-5" aria-hidden="true" />
      <span className="hidden md:inline" aria-hidden="true">
        Korpa
      </span>
      {shown > 0 ? (
        <span
          aria-hidden="true"
          data-testid="shop-cart-count"
          className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-honey-400 px-1 font-sans text-xs font-extrabold leading-none text-forest-950 ring-2 ring-cream-50 md:static md:ring-0"
        >
          {shown > 99 ? '99+' : shown}
        </span>
      ) : null}
    </motion.button>
  )
}

export function ShopToolbar({ categories }: { categories: ToolbarCategory[] }) {
  const pathname = usePathname() || ''
  if (pathname.indexOf(CHECKOUT_URL) === 0) return null

  return (
    <div
      data-testid="shop-toolbar"
      className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/90 backdrop-blur-md sm:top-[76px]"
    >
      <div className="container-custom">
        <div className="flex items-center justify-between gap-2 pt-[max(.5rem,env(safe-area-inset-top))] sm:hidden">
          <Link href={SHOP_BASE} className="inline-flex min-h-9 items-center gap-2 font-display text-xl font-semibold text-forest-900" aria-label="UNA Prodavnica">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-leaf-700 font-sans text-sm font-black text-cream-50" aria-hidden="true">U</span>
            UNA Prodavnica
          </Link>
        </div>
        <div className="relative flex items-center gap-2 pb-2 pt-1.5 sm:gap-3 sm:py-2.5">
          <CategoryMenu categories={categories} />
          <Suspense fallback={<SearchBox initialQuery="" />}>
            <SearchFromUrl />
          </Suspense>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <AccountLink active={pathname.indexOf(ACCOUNT_URL) === 0} />
            <CartButton />
          </div>
        </div>
      </div>
    </div>
  )
}
