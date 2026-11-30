'use client'

// Dugme "Kategorije" u traci prodavnice i panel sa svim kategorijama.
// Na telefonu panel klizi odozdo (lako se dohvata palcem), na većem ekranu se spušta ispod trake.
// Fokus ostaje zarobljen u panelu, Esc i dodir pozadine ga zatvaraju, a fokus se vraća na dugme.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, LayoutGrid, Store, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useOverlay } from '@/components/admin/ui'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { toneClasses } from '@/components/shop/ui/tones'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl, SHOP_BASE } from '@/lib/shop/urls'
import { productCountLabel } from './labels'
import { useMediaQuery, WIDE_QUERY } from './use-media-query'

export type MenuCategory = Pick<PublicCategory, 'slug' | 'name' | 'icon' | 'tone' | 'productCount'>

const CATEGORY_PREFIX = `${SHOP_BASE}/kategorija/`

export function CategoryMenu({ categories }: { categories: MenuCategory[] }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname() || ''
  const reduce = useReducedMotion()
  const wide = useMediaQuery(WIDE_QUERY)
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const close = useCallback(() => setOpen(false), [])
  useOverlay(open, { onClose: close, containerRef: panelRef })

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  if (!categories.length) return null

  // slugovi su ASCII (mala slova, brojevi, crtice), pa adresu nije potrebno dekodirati
  const activeSlug = pathname.indexOf(CATEGORY_PREFIX) === 0 ? pathname.slice(CATEGORY_PREFIX.length).split('/')[0] : ''
  const onAll = pathname === SHOP_BASE

  const panelMotion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : wide
      ? {
          initial: { opacity: 0, y: -14, scale: 0.98 },
          animate: { opacity: 1, y: 0, scale: 1 },
          exit: { opacity: 0, y: -10, scale: 0.98 },
          transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
        }
      : {
          initial: { y: '100%' },
          animate: { y: 0 },
          exit: { y: '100%' },
          transition: { type: 'spring' as const, damping: 32, stiffness: 320 },
        }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="shop-categories-button"
        className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-paper px-3 font-sans text-sm font-bold text-forest-900 shadow-soft ring-1 ring-cream-200 transition-colors hover:bg-cream-100 sm:px-4"
      >
        <LayoutGrid className="h-5 w-5 text-leaf-700" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Kategorije</span>
      </button>

      <AnimatePresence>
        {open ? (
          <div
            key="kategorije"
            className="fixed inset-0 z-[65] flex items-end justify-center sm:items-start sm:px-6 sm:pt-28"
          >
            <motion.div
              aria-hidden="true"
              className="absolute inset-0 bg-forest-950/45 backdrop-blur-[2px]"
              onClick={close}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
            />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              data-testid="shop-category-menu"
              {...panelMotion}
              className="relative flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-[28px] bg-paper shadow-lift focus:outline-none sm:max-h-[calc(100vh-9rem)] sm:max-w-3xl sm:rounded-3xl"
            >
              <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-forest-900/15 sm:hidden" />
              <div className="flex items-center justify-between gap-3 border-b border-cream-200 px-5 py-3 sm:px-6 sm:py-4">
                <h2 id={titleId} className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
                  Kategorije
                </h2>
                <button
                  type="button"
                  onClick={close}
                  data-autofocus
                  aria-label="Zatvori kategorije"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-forest-900 transition-colors hover:bg-cream-100"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <nav
                aria-label="Kategorije proizvoda"
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6"
              >
                <Link
                  href={SHOP_BASE}
                  onClick={close}
                  aria-current={onAll ? 'page' : undefined}
                  className={`group flex min-h-[56px] items-center gap-3 rounded-2xl px-3 py-2.5 font-sans text-[15px] font-bold transition-colors ${
                    onAll ? 'bg-leaf-700 text-cream-50' : 'bg-cream-100 text-forest-900 hover:bg-cream-200'
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      onAll ? 'bg-cream-50/15 text-cream-50' : 'bg-paper text-leaf-700'
                    }`}
                  >
                    <Store className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">Svi proizvodi</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </Link>

                <ul className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                  {categories.map((category) => {
                    const tone = toneClasses(category.tone)
                    const current = category.slug === activeSlug
                    return (
                      <li key={category.slug} className="min-w-0">
                        <Link
                          href={categoryUrl(category.slug)}
                          onClick={close}
                          aria-current={current ? 'page' : undefined}
                          data-testid="shop-category-menu-link"
                          className={`flex min-h-[56px] items-center gap-3 rounded-2xl border px-3 py-2 transition-colors ${
                            current
                              ? 'border-leaf-600 bg-leaf-50'
                              : 'border-cream-200 bg-paper hover:border-cream-300 hover:bg-cream-50'
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.soft} ${tone.icon}`}
                          >
                            <CategoryIcon icon={category.icon} className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-sans text-sm font-bold text-forest-900">
                              {category.name}
                            </span>
                            <span className="block font-sans text-xs font-semibold text-forest-800/60">
                              {productCountLabel(category.productCount)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </nav>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  )
}
