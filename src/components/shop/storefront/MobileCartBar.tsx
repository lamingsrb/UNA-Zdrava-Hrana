'use client'

import { Home, ShoppingBag, Tag, User } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMounted } from '@/components/admin/ui'
import { openCart, useCartCount } from '@/lib/shop/cart-store'
import { itemsLabel } from '@/lib/shop/format'
import { ACCOUNT_URL, CART_URL, CHECKOUT_URL, SHOP_BASE } from '@/lib/shop/urls'

const itemClass = 'flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-bold text-forest-900 transition-colors hover:bg-leaf-50 focus-visible:outline-leaf-700'

export function MobileCartBar() {
  const mounted = useMounted()
  const count = useCartCount()
  const pathname = usePathname() || ''
  if (pathname === CART_URL || pathname.startsWith(CHECKOUT_URL)) return null

  return (
    <>
      <div aria-hidden="true" className="h-[calc(4.25rem+env(safe-area-inset-bottom,0px))] bg-forest-950 sm:hidden" />
      <nav
        aria-label="Brzi pristup prodavnici"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-leaf-100 bg-paper/95 px-2 pt-1.5 shadow-lift backdrop-blur-xl pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          <Link href={SHOP_BASE} className={itemClass}>
            <Home size={19} className="text-leaf-700" aria-hidden="true" /> Ponuda
          </Link>
          <Link href={SHOP_BASE + '?akcije=1'} className={itemClass}>
            <Tag size={19} className="text-honey-700" aria-hidden="true" /> Akcije
          </Link>
          <Link href={ACCOUNT_URL} aria-current={pathname.startsWith(ACCOUNT_URL) ? 'page' : undefined} className={itemClass}>
            <User size={19} className="text-leaf-700" aria-hidden="true" /> Nalog
          </Link>
          <button
            type="button"
            onClick={openCart}
            aria-haspopup="dialog"
            aria-label={mounted && count ? `Korpa, ${itemsLabel(count)}` : 'Korpa'}
            data-testid={mounted && count ? 'mobile-cart-bar' : undefined}
            className={`${itemClass} bg-leaf-700 text-cream-50 hover:bg-leaf-800`}
          >
            <span className="relative" data-cart-target="mobile-bar">
              <ShoppingBag size={19} aria-hidden="true" />
              {mounted && count > 0 ? (
                <span className="absolute -right-4 -top-1 rounded-full bg-honey-300 px-1 text-[9px] leading-4 text-forest-950" aria-hidden="true">
                  {count > 99 ? '99+' : count}
                </span>
              ) : null}
            </span>
            Korpa
          </button>
        </div>
      </nav>
    </>
  )
}
