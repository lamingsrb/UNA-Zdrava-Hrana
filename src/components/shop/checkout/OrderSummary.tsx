'use client'

// Pregled iz serverskog obračuna (stavke, dostava, ukupno) i brze ispravke korpe.
import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ChevronDown, RefreshCw, Scale, Store, Trash2 } from 'lucide-react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import type { CartQuote, CartQuoteLine } from '@/lib/shop/cart-quote'
import { formatQty, formatRsd, itemsLabel, keepUnits, unitSuffix } from '@/lib/shop/format'
import type { DeliveryMethod } from '@/lib/shop/types'
import type { QuoteIssues } from './checkout-helpers'

function problemLabel(line: CartQuoteLine): string | null {
  const unit = line.product ? line.product.unit : 'kom'
  switch (line.problem) {
    case 'unavailable':
      return 'Više nije u ponudi'
    case 'out_of_stock':
      return 'Trenutno nema na stanju'
    case 'quantity':
      return `Dozvoljeno od ${formatQty(line.min, unit)} do ${formatQty(line.max, unit)}`
    case 'pickup_only':
      return 'Samo za lično preuzimanje u radnji'
    default:
      return null
  }
}

export function CartFixActions({
  issues,
  onRemove,
  onFixQuantities,
  onSwitchToPickup,
  disabled,
}: {
  issues: QuoteIssues
  onRemove: (ids: number[]) => void
  onFixQuantities: (fixes: Array<{ productId: number; quantity: number }>) => void
  onSwitchToPickup: (() => void) | null
  disabled?: boolean
}) {
  const buttons: JSX.Element[] = []
  const base =
    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 py-2 font-sans text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
  if (issues.pickupOnlyIds.length && onSwitchToPickup) {
    buttons.push(
      <button
        key="pickup"
        type="button"
        disabled={disabled}
        onClick={onSwitchToPickup}
        className={`${base} bg-leaf-700 text-white hover:bg-leaf-800`}
      >
        <Store className="h-4 w-4" aria-hidden="true" />
        Izaberi preuzimanje u radnji
      </button>,
    )
  }
  if (issues.pickupOnlyIds.length) {
    buttons.push(
      <button
        key="remove-pickup"
        type="button"
        disabled={disabled}
        onClick={() => onRemove(issues.pickupOnlyIds)}
        className={`${base} bg-white text-forest-900 ring-1 ring-forest-900/15 hover:text-rose-700`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        Ukloni artikle samo za radnju
      </button>,
    )
  }
  if (issues.removeIds.length) {
    buttons.push(
      <button
        key="remove"
        type="button"
        disabled={disabled}
        onClick={() => onRemove(issues.removeIds)}
        className={`${base} bg-white text-forest-900 ring-1 ring-forest-900/15 hover:text-rose-700`}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {issues.removeIds.length === 1 ? 'Ukloni nedostupan artikal' : `Ukloni nedostupne artikle (${issues.removeIds.length})`}
      </button>,
    )
  }
  if (issues.quantityFixes.length) {
    buttons.push(
      <button
        key="qty"
        type="button"
        disabled={disabled}
        onClick={() => onFixQuantities(issues.quantityFixes)}
        className={`${base} bg-white text-forest-900 ring-1 ring-forest-900/15 hover:text-leaf-800`}
      >
        <Scale className="h-4 w-4" aria-hidden="true" />
        Uskladi količine
      </button>,
    )
  }
  if (!buttons.length) return null
  return <div className="flex flex-wrap gap-2">{buttons}</div>
}

/** Koliko se stavki vidi pre „Prikaži sve"; stavke sa problemom uvek se vide. */
const SHORT_LIST = 4

function SummarySkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-12 w-12 flex-none rounded-xl bg-forest-900/[0.07] motion-safe:animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/4 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
            <div className="h-3 w-1/3 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
          </div>
          <div className="h-3.5 w-14 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  )
}

export function OrderSummary({
  quote,
  loading,
  error,
  onRetry,
  method,
  issues,
  showFixActions,
  onRemove,
  onFixQuantities,
  onSwitchToPickup,
  busy,
}: {
  quote: CartQuote | null
  loading: boolean
  error: string | null
  onRetry: () => void
  method: DeliveryMethod
  issues: QuoteIssues
  showFixActions: boolean
  onRemove: (ids: number[]) => void
  onFixQuantities: (fixes: Array<{ productId: number; quantity: number }>) => void
  onSwitchToPickup: (() => void) | null
  busy: boolean
}) {
  const reduceMotion = useReducedMotion()
  const [all, setAll] = useState(false)
  const kurir = method === 'kurir'

  // bez svežeg obračuna nema iznosa: stari (npr. za drugi način preuzimanja) bi prikazao pogrešnu dostavu i ukupno
  if (!quote || error) {
    return error ? (
      <div role="alert" className="rounded-2xl bg-rose-50 p-4 font-sans text-sm text-rose-900">
        <p>{error}</p>
        <p className="mt-1 text-rose-900/80">Iznos porudžbine prikazujemo čim se obračun osveži.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 font-bold text-rose-800 ring-1 ring-rose-200 transition-colors hover:bg-rose-100"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Pokušaj ponovo
        </button>
      </div>
    ) : (
      <>
        <p className="sr-only" role="status">
          Računamo iznos porudžbine…
        </p>
        <SummarySkeleton />
      </>
    )
  }

  const deliveryValue = !kurir ? 'bez troška' : quote.deliveryFee === null ? 'plaćate kuriru' : quote.deliveryFee === 0 ? 'besplatna' : formatRsd(quote.deliveryFee)
  const short = quote.lines.length > SHORT_LIST + 1 && !all && !quote.lines.some((line) => line.problem)
  const shown = short ? quote.lines.slice(0, SHORT_LIST) : quote.lines

  return (
    <div className={`space-y-4 transition-opacity duration-300 ${loading ? 'opacity-60' : 'opacity-100'}`} aria-busy={loading}>
      <ul className="lg:-mx-2 lg:max-h-[34vh] lg:overflow-y-auto lg:overscroll-contain lg:px-2" aria-label="Stavke porudžbine">
        <AnimatePresence initial={false}>
          {shown.map((line) => {
            const product = line.product
            const name = product ? product.name : 'Artikal više nije u ponudi'
            const unit = product ? product.unit : 'kom'
            const problem = problemLabel(line)
            const blocked = line.problem === 'unavailable' || line.problem === 'out_of_stock'
            return (
              <motion.li
                key={line.productId}
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-3 py-2 first:pt-0"
              >
                <ProductImage
                  imageId={product ? product.imageId : null}
                  name={name}
                  tone={product ? product.categoryTone : null}
                  icon={product ? product.categoryIcon : null}
                  unit={product ? product.unit : null}
                  brand={product ? product.brand : null}
                  variant="t"
                  compact
                  className={`h-12 w-12 flex-none rounded-xl ${blocked ? 'opacity-50 grayscale' : ''}`}
                />
                <div className="min-w-0 flex-1 font-sans">
                  <p className={`line-clamp-2 text-sm font-bold leading-snug ${blocked ? 'text-forest-900/50 line-through' : 'text-forest-900'}`}>{keepUnits(name)}</p>
                  <p className="text-[13px] tabular-nums text-forest-900/65">
                    {formatQty(line.quantity, unit)}
                    {product ? `, ${formatRsd(line.unitPrice)} ${unitSuffix(unit)}` : ''}
                  </p>
                  {problem ? (
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] font-bold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
                      {problem}
                    </p>
                  ) : null}
                </div>
                <p className="flex-none text-right font-sans text-sm font-extrabold tabular-nums text-forest-900">{blocked ? '' : formatRsd(line.lineTotal)}</p>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {short ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="-mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-leaf-50 font-sans text-sm font-bold text-leaf-800 transition-colors hover:bg-leaf-100"
        >
          Još {itemsLabel(quote.lines.length - SHORT_LIST)}
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}

      <dl className="space-y-2 border-t border-forest-900/10 pt-4 font-sans text-[15px]">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-forest-900/70">Roba</dt>
          <dd className="font-bold tabular-nums text-forest-900">{formatRsd(quote.subtotal)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-forest-900/70">{kurir ? 'Dostava' : 'Preuzimanje u radnji'}</dt>
          <dd className="text-right font-bold tabular-nums text-forest-900">{deliveryValue}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 pt-1" aria-live="polite">
          <dt className="text-lg font-extrabold text-forest-900">Ukupno</dt>
          <dd data-testid="checkout-total" className="text-2xl font-extrabold tabular-nums tracking-tight text-forest-900">
            {formatRsd(quote.total)}
          </dd>
        </div>
      </dl>

      {quote.hasWeighted ? (
        <p className="flex items-start gap-2 font-sans text-sm leading-snug text-forest-900/70">
          <Scale className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
          Robu na meru merimo pri pakovanju, pa iznos može malo da se pomeri. Plaćate izmereno.
        </p>
      ) : null}

      {kurir && quote.freeDeliveryRemaining !== null && quote.freeDeliveryRemaining > 0 ? (
        <p className="rounded-2xl bg-honey-100 px-4 py-2.5 font-sans text-sm font-semibold text-forest-900">
          Još <strong className="font-extrabold">{formatRsd(quote.freeDeliveryRemaining)}</strong> do besplatne dostave.
        </p>
      ) : null}

      {!quote.canCheckout && quote.blockers.length ? (
        <div className="space-y-3 rounded-2xl bg-honey-100 p-4 font-sans text-sm font-semibold text-forest-900">
          <ul className="space-y-1.5">
            {quote.blockers.map((blocker, i) => (
              <li key={i} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-honey-700" aria-hidden="true" />
                <span>{blocker}</span>
              </li>
            ))}
          </ul>
          {showFixActions ? (
            <CartFixActions issues={issues} onRemove={onRemove} onFixQuantities={onFixQuantities} onSwitchToPickup={onSwitchToPickup} disabled={busy} />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
