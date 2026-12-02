'use client'

// Pretraga prodavnice sa predlozima dok kupac kuca (WAI-ARIA combobox: fokus ostaje u polju,
// strelice biraju predlog, Enter otvara, Esc zatvara). Bez JavaScript-a radi kao običan
// GET obrazac ka /prodavnica?q=…
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Loader2, Search, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useDebouncedValue } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { apiGet, isAbortError } from '@/lib/shop/api-client'
import { formatNumber, formatRsd, plural } from '@/lib/shop/format'
import type { ProductListResult, PublicProduct } from '@/lib/shop/types'
import { productUrl, searchUrl, SHOP_BASE } from '@/lib/shop/urls'
import { cleanSearch, SEARCH_MAX_LENGTH } from './list-params'

const MIN_CHARS = 2
const SUGGEST_LIMIT = 6

interface SuggestResult {
  query: string
  items: PublicProduct[]
  total: number
}

export interface SearchBoxProps {
  /** upit iz adrese (/prodavnica?q=…) da polje prikaže ono što je kupac tražio */
  initialQuery?: string
  className?: string
}

export function SearchBox({ initialQuery = '', className = '' }: SearchBoxProps) {
  const router = useRouter()
  const pathname = usePathname()
  const reduce = useReducedMotion()
  const baseId = useId()
  const listId = `${baseId}-predlozi`
  const inputRef = useRef<HTMLInputElement>(null)
  const cache = useRef<SuggestResult | null>(null)

  const [text, setText] = useState(initialQuery)
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState<SuggestResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setText(initialQuery)
  }, [initialQuery])

  // promena strane uvek zatvara predloge
  useEffect(() => {
    setOpen(false)
    setActive(-1)
  }, [pathname])

  const query = cleanSearch(text)
  const debounced = useDebouncedValue(query, 250)

  useEffect(() => {
    if (!focused || debounced.length < MIN_CHARS) {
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
      `/api/prodavnica/proizvodi?q=${encodeURIComponent(debounced)}&velicina=${SUGGEST_LIMIT}`,
      controller.signal,
    )
      .then((data) => {
        const next: SuggestResult = { query: debounced, items: data.items.slice(0, SUGGEST_LIMIT), total: data.total }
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
  }, [debounced, focused])

  const showPanel = open && focused && query.length >= MIN_CHARS
  const items = result ? result.items : []
  const exact = !!result && result.query === query
  const showAllOption = items.length > 0
  const optionCount = items.length + (showAllOption ? 1 : 0)
  const optionId = (index: number) => `${baseId}-predlog-${index}`
  const activeIndex = showPanel && active < optionCount ? active : -1

  const close = () => {
    setOpen(false)
    setActive(-1)
  }

  const go = (href: string, clearText: boolean) => {
    close()
    if (clearText) setText('')
    if (inputRef.current) inputRef.current.blur()
    router.push(href)
  }

  const choose = (index: number) => {
    if (index < items.length) go(productUrl(items[index].slug), true)
    else go(searchUrl(query), false)
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submitted = cleanSearch(inputRef.current?.value ?? text)
    if (activeIndex >= 0 && exact && submitted === query) {
      choose(activeIndex)
      return
    }
    go(submitted ? searchUrl(submitted) : SHOP_BASE, false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (!showPanel) {
        setOpen(true)
        return
      }
      if (!optionCount) return
      event.preventDefault()
      setActive((prev) => (prev + 1 >= optionCount ? 0 : prev + 1))
    } else if (event.key === 'ArrowUp') {
      if (!showPanel || !optionCount) return
      event.preventDefault()
      setActive((prev) => (prev <= 0 ? optionCount - 1 : prev - 1))
    } else if (event.key === 'Escape') {
      if (showPanel) {
        event.preventDefault()
        close()
      } else if (text) {
        event.preventDefault()
        setText('')
      }
    } else if (event.key === 'Tab') {
      close()
    }
  }

  let status = ''
  if (showPanel) {
    if (failed) status = 'Predlozi trenutno nisu dostupni.'
    else if (result && exact) {
      status = items.length
        ? `${items.length} ${plural(items.length, 'predlog', 'predloga', 'predloga')}. Strelicama birate, Enter otvara.`
        : 'Nema predloga.'
    }
  }

  const panelMotion = reduce
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: -6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -6 },
        transition: { duration: 0.16, ease: 'easeOut' as const },
      }

  return (
    <form
      role="search"
      aria-label="Pretraga prodavnice"
      action={SHOP_BASE}
      method="get"
      onSubmit={onSubmit}
      className={`min-w-0 flex-1 md:relative md:max-w-xl ${className}`}
    >
      <div className="flex h-11 items-center rounded-full border border-cream-200 bg-paper shadow-soft transition-[border-color,box-shadow] focus-within:border-leaf-600 focus-within:ring-2 focus-within:ring-leaf-600/25">
        <button
          type="submit"
          aria-label="Traži"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-800/70 transition-colors hover:text-leaf-700"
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
            close()
          }}
          onKeyDown={onKeyDown}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Pretražite proizvode"
          aria-label="Pretraga proizvoda"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel && optionCount > 0}
          aria-controls={showPanel && optionCount > 0 ? listId : undefined}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          data-testid="shop-search-input"
          className="h-full min-w-0 flex-1 bg-transparent pr-2 font-sans text-base text-forest-900 placeholder:text-forest-800/50 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              setText('')
              if (inputRef.current) inputRef.current.focus()
            }}
            aria-label="Obriši pretragu"
            className="mr-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-forest-800/60 transition-colors hover:bg-cream-100 hover:text-forest-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="sr-only">
        {status}
      </div>

      <AnimatePresence>
        {showPanel ? (
          <motion.div
            key="predlozi"
            {...panelMotion}
            className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-3xl border border-cream-200 bg-paper shadow-lift md:mt-2"
          >
            {optionCount > 0 ? (
              <ul
                id={listId}
                role="listbox"
                aria-label="Predlozi proizvoda"
                className={`max-h-[min(65vh,28rem)] overflow-y-auto overscroll-contain p-2 transition-opacity ${exact ? '' : 'opacity-70'}`}
              >
                {items.map((product, index) => {
                  const selected = activeIndex === index
                  const secondary = product.brand || product.categoryName || ''
                  return (
                    <li
                      key={product.id}
                      id={optionId(index)}
                      role="option"
                      aria-selected={selected}
                      data-testid="shop-search-suggestion"
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(index)}
                      className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors ${
                        selected ? 'bg-cream-100' : 'hover:bg-cream-100/70'
                      }`}
                    >
                      <ProductImage
                        imageId={product.imageId}
                        name={product.name}
                        tone={product.categoryTone}
                        icon={product.categoryIcon}
                        variant="t"
                        compact
                        className="h-11 w-11 shrink-0 overflow-hidden rounded-xl"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-sm font-bold text-forest-900">{product.name}</span>
                        {secondary ? (
                          <span className="block truncate font-sans text-xs text-forest-800/65">{secondary}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-right font-sans text-sm font-bold text-forest-900">
                        {formatRsd(product.price)}
                        {product.unit === 'kg' ? (
                          <span className="font-semibold text-forest-800/60"> / kg</span>
                        ) : null}
                      </span>
                    </li>
                  )
                })}
                {showAllOption ? (
                  <li
                    id={optionId(items.length)}
                    role="option"
                    aria-selected={activeIndex === items.length}
                    data-testid="shop-search-all"
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(items.length)}
                    onClick={() => choose(items.length)}
                    className={`mt-1 flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl border-t border-cream-200 px-3 py-2.5 font-sans text-sm font-bold text-leaf-700 transition-colors ${
                      activeIndex === items.length ? 'bg-leaf-50' : 'hover:bg-leaf-50/70'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      Prikaži sve rezultate
                      {exact && result ? ` (${formatNumber(result.total)})` : ''}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </li>
                ) : null}
              </ul>
            ) : (
              <div className="flex items-center gap-2.5 px-4 py-4 font-sans text-sm text-forest-800/80">
                {failed ? (
                  'Predlozi trenutno nisu dostupni — pritisnite Enter za pretragu.'
                ) : result && exact ? (
                  <span>
                    Nema proizvoda za „{query}”. Pokušajte drugim pojmom ili pogledajte kategorije.
                  </span>
                ) : (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 text-leaf-700 motion-safe:animate-spin" aria-hidden="true" />
                    Tražimo…
                  </>
                )}
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </form>
  )
}
