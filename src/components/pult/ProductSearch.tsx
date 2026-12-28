'use client'

// Pretraga artikala za osoblje: naziv, šifra ili skeniran barkod. Bez upita nudi slične artikle.
import { Loader2, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useDebouncedValue } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { apiGet, errorMessage, isAbortError, withQuery } from '@/lib/shop/api-client'
import { formatRsd, formatTillStock, keepUnits } from '@/lib/shop/format'
import type { StaffProduct } from '@/lib/shop/types'
import { handleAuthError } from './client'
import { PRODUCTS_API, PULT_FOCUS, PULT_INPUT } from './shared'

export function ProductSearch({
  similarTo = null,
  onPick,
  isAdded,
  autoFocus = false,
  inputId = 'pult-artikal',
}: {
  similarTo?: number | null
  onPick: (product: StaffProduct) => void
  /** artikal je već u porudžbini (samo oznaka, i dalje može da se izabere) */
  isAdded?: (id: number) => boolean
  autoFocus?: boolean
  inputId?: string
}) {
  const [query, setQuery] = useState('')
  const q = useDebouncedValue(query.trim(), 180)
  const [results, setResults] = useState<StaffProduct[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const suggesting = q.length < 2

  useEffect(() => {
    if (suggesting && !similarTo) {
      setResults(null)
      setBusy(false)
      return
    }
    const controller = new AbortController()
    setBusy(true)
    apiGet<StaffProduct[]>(withQuery(PRODUCTS_API, suggesting ? { slicno: similarTo } : { q }), controller.signal)
      .then((found) => {
        setResults(found)
        setError(null)
        setBusy(false)
      })
      .catch((err) => {
        if (isAbortError(err) || handleAuthError(err)) return
        setError(errorMessage(err, 'Artikli trenutno ne mogu da se učitaju.'))
        setBusy(false)
      })
    return () => controller.abort()
  }, [q, suggesting, similarTo])

  function pick(product: StaffProduct) {
    onPick(product)
    setQuery('')
    if (inputRef.current) inputRef.current.focus({ preventScroll: true })
  }

  return (
    <div>
      <div className="relative">
        <label htmlFor={inputId} className="sr-only">
          Naziv, šifra ili barkod
        </label>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-forest-900/45" aria-hidden="true" />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          value={query}
          data-autofocus={autoFocus ? '' : undefined}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // čitač barkoda šalje Enter: jedini pogodak se bira odmah
            if (event.key !== 'Enter') return
            event.preventDefault()
            if (!suggesting && !busy && results && results.length === 1) pick(results[0])
          }}
          placeholder="Naziv, šifra ili barkod"
          className={`${PULT_INPUT} appearance-none pl-12 pr-12 [&::-webkit-search-cancel-button]:hidden`}
        />
        <div className="absolute inset-y-0 right-0 flex items-center">
          {busy ? (
            <Loader2 className="mr-4 h-5 w-5 text-forest-900/45 motion-safe:animate-spin" aria-hidden="true" />
          ) : query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Obriši pretragu"
              className={`grid h-12 w-12 place-items-center rounded-2xl text-forest-900/55 hover:text-forest-900 ${PULT_FOCUS}`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}

      {results && results.length > 0 ? (
        <>
          {suggesting ? <p className="mt-4 text-sm font-bold text-forest-900/60">Slično, a ima na stanju</p> : null}
          <ul className="mt-2 divide-y divide-forest-900/[0.06]">
            {results.map((product) => {
              const none = product.stockStatus === 'nema'
              const tillStock = formatTillStock(product.posStock, product.unit)
              const added = Boolean(isAdded && isAdded(product.id))
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => pick(product)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-1 py-2.5 text-left transition hover:bg-leaf-50 active:bg-leaf-100 ${PULT_FOCUS}`}
                  >
                    <ProductImage
                      imageId={product.imageId}
                      name={product.name}
                      unit={product.unit}
                      brand={product.brand}
                      tone={product.categoryTone}
                      icon={product.categoryIcon}
                      variant="t"
                      compact
                      className="h-12 w-12 shrink-0 rounded-xl"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-bold leading-snug text-forest-900">{keepUnits(product.name)}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-forest-900/60">
                        šifra {product.sku}
                        {!none && tillStock ? <> · {tillStock}</> : null}
                        {none ? <span className="font-bold text-rose-700"> · u prodavnici piše da nema</span> : null}
                        {added ? <span className="font-bold text-leaf-700"> · već je dodat</span> : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-[15px] font-extrabold tabular-nums text-forest-900">
                      {formatRsd(product.price)}
                      {product.unit === 'kg' ? <span className="block text-xs font-semibold text-forest-900/55">za kg</span> : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      ) : results && !busy && !suggesting ? (
        <p className="mt-6 text-center text-[15px] text-forest-900/65">Nema artikla za „{q}". Probajte kraću reč ili šifru sa kase.</p>
      ) : null}
    </div>
  )
}
