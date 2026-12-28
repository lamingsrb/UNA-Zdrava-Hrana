'use client'

// Zaglavlje prodavnice. Telefon: jedan red (znak ili „nazad", pretraga, a na stranama sa svojom trakom
// radnje i korpa). Širok ekran: znak, kategorije, velika pretraga, nalog i korpa, pa red sa prečicama.
// Na porudžbini ostaju samo povratak u korpu i telefon radnje.
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { ChevronLeft, Lock, Phone, ShoppingBag, User } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import { useMounted } from '@/components/admin/ui'
import { openCart, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { siteHref } from '@/lib/shop/hosting'
import { ACCOUNT_URL, CART_URL, categoryUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'
import { CategoryMenu, type MenuCategory } from './CategoryMenu'
import { CART_BUMP_EVENT } from './fly-to-cart'
import { listHref } from './list-params'
import { SearchBox } from './SearchBox'
import { hasActionBar, isCheckoutPage, isTabRoot, openCategory, parentPath } from './shop-nav'

/** Koliko je strana kupac otvorio unutar prodavnice u ovom tabu; nula = „nazad" bi ga izbacilo sa sajta. */
let visited = 0

function Logo({ className = '' }: { className?: string }) {
  return (
    <Link href={SHOP_BASE} aria-label="UNA prodavnica, početna" className={`flex shrink-0 items-center gap-2.5 ${className}`}>
      <Image src="/una-logo.svg" alt="" width={44} height={44} className="h-10 w-10 lg:h-12 lg:w-12" priority />
      <span className="hidden flex-col leading-none lg:flex">
        <span className="font-display text-2xl font-bold text-leaf-700">UNA</span>
        <span className="mt-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-honey-700">Zdrava hrana</span>
      </span>
    </Link>
  )
}

/** Upit iz adrese prikazuje se u polju samo na listi prodavnice (/prodavnica?q=…). */
function SearchFromUrl({ categories }: { categories: MenuCategory[] }) {
  const params = useSearchParams()
  const pathname = usePathname()
  return <SearchBox initialQuery={pathname === SHOP_BASE && params ? params.get('q') || '' : ''} categories={categories} />
}

function BackButton({ pathname }: { pathname: string }) {
  const router = useRouter()
  return (
    <button
      type="button"
      onClick={() => (visited > 1 ? router.back() : router.push(parentPath(pathname)))}
      aria-label="Nazad"
      className="-ml-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-900 active:bg-forest-900/5 lg:hidden"
    >
      <ChevronLeft className="h-6 w-6" aria-hidden="true" />
    </button>
  )
}

function CartButton({ className }: { className: string }) {
  const count = useCartCount()
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const controls = useAnimationControls()
  const shown = mounted ? count : 0

  useEffect(() => {
    const onBump = () => {
      if (!reduce) void controls.start({ scale: [1, 1.16, 0.95, 1], transition: { duration: 0.45, ease: 'easeOut' } })
    }
    window.addEventListener(CART_BUMP_EVENT, onBump)
    return () => window.removeEventListener(CART_BUMP_EVENT, onBump)
  }, [controls, reduce])

  return (
    <motion.button
      type="button"
      onClick={openCart}
      animate={controls}
      aria-haspopup="dialog"
      aria-label={!mounted ? 'Korpa' : shown > 0 ? `Korpa, ${itemsLabel(shown)}` : 'Korpa je prazna'}
      data-testid="shop-cart-button"
      data-cart-target="toolbar"
      className={`relative h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-leaf-700 px-3 font-sans text-sm font-bold text-white transition-colors hover:bg-leaf-800 lg:h-12 lg:px-5 ${className}`}
    >
      <ShoppingBag className="h-5 w-5" aria-hidden="true" />
      <span className="hidden lg:inline" aria-hidden="true">
        Korpa
      </span>
      {shown > 0 ? (
        <span
          aria-hidden="true"
          data-testid="shop-cart-count"
          className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-honey-400 px-1 font-sans text-xs font-extrabold leading-none text-forest-950 ring-2 ring-canvas lg:static lg:ring-0"
        >
          {shown > 99 ? '99+' : shown}
        </span>
      ) : null}
    </motion.button>
  )
}

export function ShopHeader({ categories, hasOffers }: { categories: MenuCategory[]; hasOffers: boolean }) {
  const pathname = usePathname() || ''
  const checkout = isCheckoutPage(pathname)
  const current = openCategory(pathname)
  const onAccount = pathname.indexOf(ACCOUNT_URL) === 0

  useEffect(() => {
    visited += 1
  }, [pathname])

  const shortcuts: { href: string; label: string; slug?: string }[] = []
  if (hasOffers) shortcuts.push({ href: listHref(SHOP_BASE, { akcije: true }), label: 'Akcije' })
  shortcuts.push({ href: listHref(SHOP_BASE, { naMeru: true }), label: 'Na meru' })
  const wanted = ['orasasti-plodovi-semenke', 'cajevi-i-kafa', 'med-i-namazi', 'za-torte-i-proslave', 'suplementi-i-vitamini', 'bez-glutena']
  const short: Record<string, string> = { 'orasasti-plodovi-semenke': 'Orašasti i semenke', 'za-torte-i-proslave': 'Za torte', 'suplementi-i-vitamini': 'Suplementi' }
  wanted.forEach((slug) => {
    const found = categories.filter((c) => c.slug === slug)[0]
    if (found) shortcuts.push({ href: categoryUrl(slug), label: short[slug] || found.name, slug })
  })

  return (
    <>
      <header
        data-testid="shop-toolbar"
        className="sticky top-0 z-40 border-b border-forest-900/[0.06] bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl supports-[backdrop-filter]:bg-canvas/85"
      >
        <div className="container-shop flex h-[60px] items-center gap-2 lg:h-[76px] lg:gap-4">
          {isTabRoot(pathname) ? <Logo /> : (
            <>
              <BackButton pathname={pathname} />
              <Logo className="hidden lg:flex" />
            </>
          )}
          {checkout ? (
            <>
              <p className="flex min-w-0 flex-1 items-center gap-2 font-sans text-sm font-bold text-forest-900 lg:justify-center lg:text-base">
                <Lock className="h-4 w-4 shrink-0 text-leaf-700" aria-hidden="true" />
                Porudžbina
              </p>
              <Link href={CART_URL} className="hidden h-11 items-center rounded-full px-4 font-sans text-sm font-bold text-leaf-700 hover:bg-leaf-50 lg:inline-flex">
                Nazad u korpu
              </Link>
              <a
                href={`tel:${site.phones.landline.e164}`}
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-leaf-100 px-4 font-sans text-sm font-bold text-leaf-800"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                {site.phones.landline.display}
              </a>
            </>
          ) : (
            <>
              <CategoryMenu categories={categories} />
              <Suspense fallback={<SearchBox categories={categories} />}>
                <SearchFromUrl categories={categories} />
              </Suspense>
              <Link
                href={ACCOUNT_URL}
                aria-current={onAccount ? 'page' : undefined}
                data-testid="shop-account-link"
                className={`ml-auto hidden h-12 shrink-0 items-center gap-2 rounded-full px-4 font-sans text-sm font-bold text-forest-900 transition-colors lg:inline-flex ${onAccount ? 'bg-leaf-100' : 'hover:bg-white'}`}
              >
                <User className="h-5 w-5 text-leaf-700" aria-hidden="true" />
                Moj nalog
              </Link>
              <CartButton className={hasActionBar(pathname) ? 'inline-flex' : 'hidden lg:inline-flex'} />
            </>
          )}
        </div>
      </header>

      {checkout ? null : (
        <nav aria-label="Glavna navigacija" className="hidden border-b border-forest-900/[0.06] bg-canvas lg:block">
          <div className="container-shop hidden h-12 items-center gap-1 lg:flex">
            {shortcuts.map((item, index) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={item.slug && item.slug === current ? 'page' : undefined}
                className={`inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 font-sans text-sm font-semibold text-forest-900 transition-colors first:-ml-3.5 hover:bg-white aria-[current=page]:bg-leaf-100 ${index > 6 ? 'hidden xl:inline-flex' : ''}`}
              >
                {item.label}
              </Link>
            ))}
            <a href={siteHref('/recepti')} className="ml-auto inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 font-sans text-sm font-semibold text-forest-800/70 hover:bg-white hover:text-forest-900">
              Recepti
            </a>
            <a href={`tel:${site.phones.landline.e164}`} className="-mr-3.5 inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 font-sans text-sm font-bold text-leaf-700 hover:bg-white">
              <Phone className="h-4 w-4" aria-hidden="true" />
              {site.phones.landline.display}
            </a>
          </div>
        </nav>
      )}
    </>
  )
}
