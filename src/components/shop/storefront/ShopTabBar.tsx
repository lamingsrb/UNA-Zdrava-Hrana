'use client'

// Donja navigacija na telefonu i tabletu. Nema je na stranama sa svojom trakom radnje (artikal, korpa,
// porudžbina). Kada nema nijedne akcije, na njenom mestu je ponuda na meru.
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { Home, LayoutGrid, Scale, ShoppingBag, Tag, User, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { useMounted } from '@/components/admin/ui'
import { openCart, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { ACCOUNT_URL, CATEGORIES_URL, SHOP_BASE } from '@/lib/shop/urls'
import { CART_BUMP_EVENT } from './fly-to-cart'
import { listHref } from './list-params'
import { hasActionBar } from './shop-nav'

type Tab = 'pocetna' | 'kategorije' | 'izbor' | 'nalog' | null

function activeTab(pathname: string, special: boolean, listed: boolean): Tab {
  if (pathname === SHOP_BASE) return special ? 'izbor' : listed ? 'kategorije' : 'pocetna'
  if (pathname === CATEGORIES_URL || pathname.indexOf(`${SHOP_BASE}/kategorija/`) === 0) return 'kategorije'
  if (pathname.indexOf(ACCOUNT_URL) === 0) return 'nalog'
  return null
}

function CartTab() {
  const mounted = useMounted()
  const count = useCartCount()
  const reduce = useReducedMotion()
  const controls = useAnimationControls()
  const shown = mounted ? count : 0

  useEffect(() => {
    const onBump = () => {
      if (!reduce) void controls.start({ scale: [1, 1.25, 0.92, 1], transition: { duration: 0.45, ease: 'easeOut' } })
    }
    window.addEventListener(CART_BUMP_EVENT, onBump)
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump)
  }, [controls, reduce])

  return (
    <button
      type="button"
      onClick={openCart}
      aria-haspopup="dialog"
      aria-label={shown ? `Korpa, ${itemsLabel(shown)}` : 'Korpa'}
      data-testid={shown ? 'mobile-cart-bar' : undefined}
      className="flex min-w-0 flex-col items-center gap-0.5 pt-1.5 font-sans text-[11px] font-bold text-forest-800/70"
    >
      <motion.span
        animate={controls}
        data-cart-target="mobile-bar"
        className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${shown ? 'bg-leaf-700 text-white' : 'text-forest-800/80'}`}
      >
        <ShoppingBag className="h-[21px] w-[21px]" strokeWidth={2} aria-hidden="true" />
        {shown ? (
          <span aria-hidden="true" className="absolute -top-1 right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-honey-400 px-1 text-[11px] font-extrabold leading-none text-forest-950 ring-2 ring-white">
            {shown > 99 ? '99+' : shown}
          </span>
        ) : null}
      </motion.span>
      <span className={shown ? 'text-leaf-800' : ''}>Korpa</span>
    </button>
  )
}

function Tabs({ hasOffers }: { hasOffers: boolean }) {
  const pathname = usePathname() || ''
  const params = useSearchParams()
  const reduce = useReducedMotion()
  if (hasActionBar(pathname)) return null

  const has = (name: string) => Boolean(params && params.get(name))
  const tab = activeTab(pathname, has(hasOffers ? 'akcije' : 'na-meru'), has('sve') || has('q') || has('oznaka') || has('sort') || has('strana'))
  const items: { key: Exclude<Tab, null>; href: string; label: string; icon: LucideIcon }[] = [
    { key: 'pocetna', href: SHOP_BASE, label: 'Početna', icon: Home },
    { key: 'kategorije', href: CATEGORIES_URL, label: 'Kategorije', icon: LayoutGrid },
    hasOffers
      ? { key: 'izbor', href: listHref(SHOP_BASE, { akcije: true }), label: 'Akcije', icon: Tag }
      : { key: 'izbor', href: listHref(SHOP_BASE, { naMeru: true }), label: 'Na meru', icon: Scale },
    { key: 'nalog', href: ACCOUNT_URL, label: 'Nalog', icon: User },
  ]
  const link = (item: (typeof items)[number]) => {
    const Icon = item.icon
    const on = tab === item.key
    return (
      <Link
        key={item.key}
        href={item.href}
        aria-current={on ? 'page' : undefined}
        className={`flex min-w-0 flex-col items-center gap-0.5 pt-1.5 font-sans text-[11px] font-bold ${on ? 'text-leaf-800' : 'text-forest-800/70'}`}
      >
        <span className="relative flex h-8 w-14 items-center justify-center">
          {on ? (
            <motion.span
              layoutId="una-tab"
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36 }}
              className="absolute inset-0 rounded-full bg-leaf-100"
            />
          ) : null}
          <Icon className="relative h-[21px] w-[21px]" strokeWidth={on ? 2.4 : 2} aria-hidden="true" />
        </span>
        {item.label}
      </Link>
    )
  }

  return (
    <nav
      aria-label="Brzi pristup prodavnici"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-forest-900/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
        {link(items[0])}
        {link(items[1])}
        {link(items[2])}
        <CartTab />
        {link(items[3])}
      </div>
    </nav>
  )
}

export function ShopTabBar({ hasOffers }: { hasOffers: boolean }) {
  return (
    <Suspense fallback={null}>
      <Tabs hasOffers={hasOffers} />
    </Suspense>
  )
}
