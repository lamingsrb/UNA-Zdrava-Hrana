'use client'

// Pretraga prodavnice. Na širokom ekranu predlozi se spuštaju ispod polja (WAI-ARIA combobox: fokus
// ostaje u polju, strelice biraju, Enter otvara, Esc zatvara). Na telefonu pretraga zauzima ceo ekran:
// pre kucanja nudi poslednje i česte pojmove, a dugme „nazad" je zatvara.
// Bez JavaScript-a radi kao običan GET obrazac ka /prodavnica?q=…
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Clock, Loader2, Search, TrendingUp, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useDebouncedValue, useMounted } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { apiGet, isAbortError } from '@/lib/shop/api-client'
import { formatNumber, formatRsd, keepUnits, plural } from '@/lib/shop/format'
import { normalizeSearch } from '@/lib/shop/search'
import type { ProductListResult, PublicCategory, PublicProduct } from '@/lib/shop/types'
import { categoryUrl, productUrl, searchUrl, SHOP_BASE } from '@/lib/shop/urls'
import { listHref, cleanSearch, SEARCH_MAX_LENGTH } from './list-params'
import { forgetSearches, recentSearches, rememberSearch } from './recent-searches'
import { useBackToClose } from './use-back-to-close'
import { DESKTOP_QUERY, useMediaQuery } from './use-media-query'

const MIN_CHARS = 2
const FETCH_LIMIT = 14
const DESKTOP_LIMIT = 7
const POPULAR = ['orah', 'badem', 'med', 'čaj', 'ovsene pahuljice', 'urme', 'kakao', 'protein']

interface SuggestResult {
  query: string
  items: PublicProduct[]
  total: number
  similar: boolean
}

export interface SearchBoxProps {
  /** upit iz adrese (/prodavnica?q=…) da polje prikaže ono što je kupac tražio */
  initialQuery?: string
  categories?: Pick<PublicCategory, 'slug' | 'name'>[]
  className?: string
}

function matchingCategories(categories: Pick<PublicCategory, 'slug' | 'name'>[], query: string) {
  const text = normalizeSearch(query)
  if (text.length < 3) return []
  return categories.filter((c) => ` ${normalizeSearch(c.name)}`.indexOf(` ${text.slice(0, 5)}`) >= 0).slice(0, 2)
}

function Price({ product }: { product: PublicProduct }) {
  return (
    <span className="shrink-0 whitespace-nowrap text-right font-sans text-sm font-extrabold tabular-nums text-forest-900">
      {formatRsd(product.price)}
      {product.unit === 'kg' ? <span className="font-semibold text-forest-800/55"> /kg</span> : null}
    </span>
  )
}

export function SearchBox({ initialQuery = '', categories = [], className = '' }: SearchBoxProps) {
  const router = useRouter()
  const pathname = usePathname()
  const reduce = useReducedMotion()
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const mounted = useMounted()
  const baseId = useId()
  const listId = `${baseId}-predlozi`
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cache = useRef<SuggestResult | null>(null)

  const [text, setText] = useState(initialQuery)
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState<SuggestResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const [top, setTop] = useState(0)

  const query = cleanSearch(text)
  const debounced = useDebouncedValue(query, 220)
  const fullScreen = open && !desktop
  const dropdown = open && desktop && focused && query.length >= MIN_CHARS

  const close = useCallback(() => {
    setOpen(false)
    setActive(-1)
  }, [])
  const release = useBackToClose(fullScreen, close)

  useEffect(() => {
    setText(initialQuery)
  }, [initialQuery])

  // promena strane uvek zatvara pretragu
  useEffect(() => {
    setOpen(false)
    setActive(-1)
  }, [pathname, initialQuery])

  // ceo ekran: strana ispod miruje, a panel počinje tačno ispod zaglavlja
  useEffect(() => {
    if (!fullScreen) return
    setRecent(recentSearches())
    const header = formRef.current ? formRef.current.closest('header') : null
    setTop(header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 60)
    const before = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = before
    }
  }, [fullScreen])

  useEffect(() => {
    if (!open || debounced.length < MIN_CHARS) {
      setLoading(false)
      return
    }
    if (cache.current && cache.current.query === debounced) {
      setResult(cache.current)
      setFailed(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setFailed(false)
    apiGet<ProductListResult>(
      `/api/prodavnica/proizvodi?q=${encodeURIComponent(debounced)}&velicina=${FETCH_LIMIT}`,
      controller.signal,
    )
      .then((data) => {
        const next: SuggestResult = { query: debounced, items: data.items, total: data.total, similar: data.similar }
        cache.current = next
        setResult(next)
        setActive(-1)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return
        setResult(null)
        setFailed(true)
        setLoading(false)
      })
    return () => controller.abort()
  }, [debounced, open])

  const exact = !!result && result.query === query
  const items = result ? (desktop ? result.items.slice(0, DESKTOP_LIMIT) : result.items) : []
  const more = !!result && result.total > items.length
  const optionCount = items.length + (items.length ? 1 : 0)
  const optionId = (index: number) => `${baseId}-predlog-${index}`
  const activeIndex = dropdown && active < optionCount ? active : -1

  const leave = (href: string) => {
    release()
    close()
    if (inputRef.current) inputRef.current.blur()
    if (fullScreen) router.replace(href)
    else router.push(href)
  }

  const search = (value: string) => {
    const wanted = cleanSearch(value)
    if (wanted) rememberSearch(wanted)
    setText(wanted)
    leave(wanted ? searchUrl(wanted) : listHref(SHOP_BASE, { sve: true }))
  }

  const openProduct = (product: PublicProduct) => {
    rememberSearch(query)
    setText('')
    leave(productUrl(product.slug))
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submitted = cleanSearch(inputRef.current?.value ?? text)
    if (activeIndex >= 0 && activeIndex < items.length && exact && submitted === query) openProduct(items[activeIndex])
    else search(submitted)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (!open) setOpen(true)
      if (!dropdown || !optionCount) return
      event.preventDefault()
      setActive((prev) => (prev + 1 >= optionCount ? 0 : prev + 1))
    } else if (event.key === 'ArrowUp') {
      if (!dropdown || !optionCount) return
      event.preventDefault()
      setActive((prev) => (prev <= 0 ? optionCount - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      if (open) close()
      else setText('')
    } else if (event.key === 'Tab' && desktop) {
      close()
    }
  }

  let status = ''
  if (open && query.length >= MIN_CHARS) {
    if (failed) status = 'Predlozi trenutno nisu dostupni.'
    else if (result && exact) status = items.length ? `${items.length} ${plural(items.length, 'predlog', 'predloga', 'predloga')}.` : 'Nema predloga.'
  }

  const matched = matchingCategories(categories, query)
  const similarNote = result && exact && result.similar && items.length > 0 ? `Nema artikla „${query}”. Slično tome:` : null
  const nothing = (
    <p className="px-4 py-6 text-center font-sans text-sm leading-relaxed text-forest-800/75">
      {failed ? 'Predlozi trenutno nisu dostupni. Pritisnite „Traži” na tastaturi.' : `Nemamo ništa pod „${query}”. Probajte kraću reč.`}
    </p>
  )
  const chip =
    'inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 font-sans text-sm font-semibold text-forest-900 ring-1 ring-forest-900/10 transition-colors active:bg-leaf-50'

  return (
    <form
      ref={formRef}
      role="search"
      aria-label="Pretraga prodavnice"
      action={SHOP_BASE}
      method="get"
      onSubmit={onSubmit}
      className={`flex min-w-0 flex-1 items-center gap-2 lg:relative lg:max-w-2xl ${className}`}
    >
      <div className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-white ring-1 ring-forest-900/10 transition-shadow focus-within:ring-2 focus-within:ring-leaf-600 lg:h-12">
        <button
          type="submit"
          aria-label="Traži"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-800/60 lg:w-12"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <Search className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
        <input
          ref={inputRef}
          type="search"
          name="q"
          value={text}
          onChange={(event) => {
            setText(event.target.value.slice(0, SEARCH_MAX_LENGTH))
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => {
            setFocused(true)
            setOpen(true)
          }}
          onBlur={() => {
            setFocused(false)
            if (desktop) close()
          }}
          onKeyDown={onKeyDown}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Šta vam treba?"
          aria-label="Pretraga proizvoda"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={dropdown && optionCount > 0}
          aria-controls={dropdown && optionCount > 0 ? listId : undefined}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          data-testid="shop-search-input"
          className="h-full min-w-0 flex-1 bg-transparent font-sans text-base text-forest-900 outline-none placeholder:text-forest-800/50 focus-visible:ring-0 focus-visible:ring-offset-0 [&::-webkit-search-cancel-button]:hidden"
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              setText('')
              if (inputRef.current) inputRef.current.focus()
            }}
            aria-label="Obriši pretragu"
            className="mr-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-forest-800/60 hover:text-forest-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {fullScreen ? (
        <button
          type="button"
          onClick={close}
          className="h-11 shrink-0 rounded-full px-1.5 font-sans text-sm font-bold text-leaf-700"
        >
          Otkaži
        </button>
      ) : null}

      <div aria-live="polite" className="sr-only">
        {status}
      </div>

      <AnimatePresence>
        {dropdown ? (
          <motion.div
            key="predlozi"
            initial={reduce ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -6 }}
            transition={{ duration: reduce ? 0 : 0.16, ease: 'easeOut' }}
            className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-forest-900/10"
          >
            {items.length ? (
              <>
                {similarNote ? <p className="px-4 pt-3 font-sans text-xs font-semibold text-forest-800/70">{similarNote}</p> : null}
                <ul id={listId} role="listbox" aria-label="Predlozi proizvoda" className={`max-h-[70vh] overflow-y-auto p-2 transition-opacity ${exact ? '' : 'opacity-60'}`}>
                  {items.map((product, index) => (
                    <li
                      key={product.id}
                      id={optionId(index)}
                      role="option"
                      aria-selected={activeIndex === index}
                      data-testid="shop-search-suggestion"
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => openProduct(product)}
                      className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-1.5 ${activeIndex === index ? 'bg-leaf-50' : ''}`}
                    >
                      <ProductImage {...imageOf(product)} variant="t" compact className="h-12 w-12 shrink-0 rounded-xl" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-sm font-bold text-forest-900">{keepUnits(product.name)}</span>
                        <span className="block truncate font-sans text-xs text-forest-800/60">{product.brand || product.categoryName}</span>
                      </span>
                      <Price product={product} />
                    </li>
                  ))}
                  <li
                    id={optionId(items.length)}
                    role="option"
                    aria-selected={activeIndex === items.length}
                    data-testid="shop-search-all"
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(items.length)}
                    onClick={() => search(query)}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 font-sans text-sm font-bold text-leaf-700 ${activeIndex === items.length ? 'bg-leaf-50' : ''}`}
                  >
                    <span>Svi rezultati{exact && result ? ` (${formatNumber(result.total)})` : ''}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </li>
                </ul>
              </>
            ) : failed || exact ? (
              nothing
            ) : (
              <p className="px-4 py-5 font-sans text-sm text-forest-800/70">Tražimo…</p>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {mounted && !desktop
        ? createPortal(
            <AnimatePresence>
              {fullScreen ? (
                <motion.div
                  key="pretraga"
                  role="region"
                  aria-label="Rezultati pretrage"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : 0.14 }}
                  style={{ top }}
                  className="fixed inset-x-0 bottom-0 z-[45] overflow-y-auto overscroll-contain bg-canvas px-4 pb-10 pt-3"
                >
                  {query.length < MIN_CHARS ? (
                    <div className="space-y-6">
                      {recent.length ? (
                        <section aria-labelledby={`${baseId}-skoro`}>
                          <div className="flex items-center justify-between">
                            <h2 id={`${baseId}-skoro`} className="flex items-center gap-2 font-sans text-xs font-extrabold uppercase tracking-wider text-forest-800/60">
                              <Clock className="h-4 w-4" aria-hidden="true" /> Nedavno
                            </h2>
                            <button
                              type="button"
                              onClick={() => {
                                forgetSearches()
                                setRecent([])
                              }}
                              className="-my-2 h-11 px-2 font-sans text-xs font-bold text-leaf-700"
                            >
                              Obriši
                            </button>
                          </div>
                          <ul className="mt-1 divide-y divide-forest-900/[0.06]">
                            {recent.map((item) => (
                              <li key={item}>
                                <button
                                  type="button"
                                  onClick={() => search(item)}
                                  className="flex min-h-[46px] w-full items-center justify-between gap-3 text-left font-sans text-[15px] font-semibold text-forest-900"
                                >
                                  <span className="min-w-0 truncate">{item}</span>
                                  <ArrowUpRight className="h-4 w-4 shrink-0 text-forest-800/40" aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </section>
                      ) : null}
                      <section aria-labelledby={`${baseId}-cesto`}>
                        <h2 id={`${baseId}-cesto`} className="flex items-center gap-2 font-sans text-xs font-extrabold uppercase tracking-wider text-forest-800/60">
                          <TrendingUp className="h-4 w-4" aria-hidden="true" /> Često se traži
                        </h2>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {POPULAR.map((item) => (
                            <button key={item} type="button" onClick={() => search(item)} className={chip}>
                              {item}
                            </button>
                          ))}
                        </div>
                      </section>
                      {categories.length ? (
                        <section aria-labelledby={`${baseId}-kategorije`}>
                          <h2 id={`${baseId}-kategorije`} className="font-sans text-xs font-extrabold uppercase tracking-wider text-forest-800/60">
                            Kategorije
                          </h2>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {categories.map((c) => (
                              <Link key={c.slug} href={categoryUrl(c.slug)} replace prefetch={false} onClick={release} className={chip}>
                                {c.name}
                              </Link>
                            ))}
                          </div>
                        </section>
                      ) : null}
                    </div>
                  ) : (
                    <div className={`transition-opacity ${exact ? '' : 'opacity-60'}`}>
                      {matched.length ? (
                        <div className="mb-2 flex flex-wrap gap-2">
                          {matched.map((c) => (
                            <Link key={c.slug} href={categoryUrl(c.slug)} replace prefetch={false} onClick={release} className={`${chip} bg-leaf-50 text-leaf-800`}>
                              {c.name}
                              <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                          ))}
                        </div>
                      ) : null}
                      {similarNote ? <p className="pb-1 font-sans text-sm font-semibold text-forest-800/70">{similarNote}</p> : null}
                      {items.length ? (
                        <>
                          <ul className="divide-y divide-forest-900/[0.06]" aria-label="Predlozi proizvoda">
                            {items.map((product) => (
                              <li key={product.id}>
                                <Link
                                  href={productUrl(product.slug)}
                                  replace
                                  prefetch={false}
                                  data-testid="shop-search-suggestion"
                                  onClick={() => {
                                    rememberSearch(query)
                                    release()
                                  }}
                                  className="flex min-h-[64px] items-center gap-3 py-1.5"
                                >
                                  <ProductImage {...imageOf(product)} variant="t" compact className="h-[52px] w-[52px] shrink-0 rounded-2xl" />
                                  <span className="line-clamp-2 min-w-0 flex-1 font-sans text-[15px] font-semibold leading-snug text-forest-900">
                                    {keepUnits(product.name)}
                                  </span>
                                  <Price product={product} />
                                </Link>
                              </li>
                            ))}
                          </ul>
                          {more && exact && result ? (
                            <button
                              type="button"
                              data-testid="shop-search-all"
                              onClick={() => search(query)}
                              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-leaf-700 font-sans text-sm font-bold text-white"
                            >
                              Svi rezultati ({formatNumber(result.total)})
                              <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </>
                      ) : failed || exact ? (
                        nothing
                      ) : (
                        <p className="py-6 text-center font-sans text-sm text-forest-800/70">Tražimo…</p>
                      )}
                    </div>
                  )}
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </form>
  )
}

function imageOf(product: PublicProduct) {
  return {
    imageId: product.imageId,
    name: product.name,
    tone: product.categoryTone,
    icon: product.categoryIcon,
    unit: product.unit,
    brand: product.brand,
  }
}
