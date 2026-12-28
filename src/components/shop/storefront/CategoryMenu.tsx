'use client'

// Dugme „Kategorije" u zaglavlju (širok ekran) i panel sa svim kategorijama. Na telefonu istu ulogu
// ima kartica „Kategorije" u donjoj traci.
// Fokus ostaje u panelu, Esc i klik na pozadinu ga zatvaraju, a fokus se vraća na dugme.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, LayoutGrid } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMounted, useOverlay } from '@/components/admin/ui'
import { ProductArt } from '@/components/shop/ui/ProductArt'
import { toneClasses } from '@/components/shop/ui/tones'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl, SHOP_BASE } from '@/lib/shop/urls'
import { listHref } from './list-params'
import { productCountLabel } from './labels'
import { openCategory } from './shop-nav'

export type MenuCategory = Pick<PublicCategory, 'slug' | 'name' | 'icon' | 'tone' | 'productCount'>

export function CategoryMenu({ categories }: { categories: MenuCategory[] }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname() || ''
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const panelRef = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useOverlay(open, { onClose: close, containerRef: panelRef })

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  if (!categories.length) return null
  const current = openCategory(pathname)

  return (
    <div className="hidden shrink-0 lg:block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="shop-categories-button"
        className="inline-flex h-12 items-center gap-2.5 rounded-full bg-forest-900 pl-4 pr-3.5 font-sans text-sm font-bold text-white transition-colors hover:bg-forest-800"
      >
        <LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" />
        Kategorije
        <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {/* pozadina je izvan zaglavlja: ono ima backdrop-filter, pa bi „fixed" u njemu prekrio samo zaglavlje */}
      {mounted
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  aria-hidden="true"
                  className="fixed inset-0 z-30 bg-forest-950/40"
                  onClick={close}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.18 }}
                />
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
      <AnimatePresence>
        {open ? (
          <motion.div
            key="kategorije"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Kategorije proizvoda"
            tabIndex={-1}
            data-testid="shop-category-menu"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -8 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-full z-20 border-t border-forest-900/[0.06] bg-canvas shadow-lift focus:outline-none"
          >
            <nav aria-label="Kategorije proizvoda" className="container-shop max-h-[calc(100vh-76px)] overflow-y-auto py-6">
              <ul className="grid grid-cols-3 gap-2 xl:grid-cols-4">
                {categories.map((category) => {
                  const active = category.slug === current
                  return (
                    <li key={category.slug} className="min-w-0">
                      <Link
                        href={categoryUrl(category.slug)}
                        prefetch={false}
                        onClick={close}
                        aria-current={active ? 'page' : undefined}
                        data-testid="shop-category-menu-link"
                        className={`group flex min-h-[64px] items-center gap-3 rounded-2xl p-2 pr-3 transition-colors ${active ? 'bg-leaf-100' : 'hover:bg-white'}`}
                      >
                        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${toneClasses(category.tone).tile}`}>
                          <ProductArt name="" icon={category.icon} tone={category.tone} plain className="h-10 w-10" />
                        </span>
                        <span className="min-w-0">
                          <span className="line-clamp-2 font-sans text-sm font-bold leading-snug text-forest-900">{category.name}</span>
                          <span className="block font-sans text-xs font-semibold text-forest-800/55">{productCountLabel(category.productCount)}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              <Link
                href={listHref(SHOP_BASE, { sve: true })}
                prefetch={false}
                onClick={close}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-leaf-100 px-5 font-sans text-sm font-bold text-leaf-800 hover:bg-leaf-200"
              >
                Cela ponuda
              </Link>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
