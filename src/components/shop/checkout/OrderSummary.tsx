'use client'

// Korak 3 kase: pregled iz serverskog obračuna (stavke, dostava, ukupno) i brze ispravke korpe.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Info, RefreshCw, Scale, Sparkles, Store, Trash2 } from 'lucide-react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import type { CartQuote, CartQuoteLine } from '@/lib/shop/cart-quote'
import { deliveryFeeSentence, formatQty, formatRsd, itemsLabel, unitSuffix } from '@/lib/shop/format'
import type { DeliveryMethod, PublicSettings } from '@/lib/shop/types'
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
    'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-4 py-2 font-sans text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25 disabled:cursor-not-allowed disabled:opacity-50'
  if (issues.pickupOnlyIds.length && onSwitchToPickup) {
    buttons.push(
      <button
        key="pickup"
        type="button"
        disabled={disabled}
        onClick={onSwitchToPickup}
        className={`${base} border-leaf-600 bg-leaf-600 text-cream-50 hover:bg-leaf-700`}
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
        className={`${base} border-ink/15 bg-white text-forest-900 hover:border-rose-300 hover:text-rose-700`}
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
        className={`${base} border-ink/15 bg-white text-forest-900 hover:border-rose-300 hover:text-rose-700`}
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
        className={`${base} border-ink/15 bg-white text-forest-900 hover:border-leaf-400 hover:text-leaf-800`}
      >
        <Scale className="h-4 w-4" aria-hidden="true" />
        Uskladi količine
      </button>,
    )
  }
  if (!buttons.length) return null
  return <div className="flex flex-wrap gap-2">{buttons}</div>
}

function SummarySkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-14 w-14 flex-none animate-pulse rounded-2xl bg-cream-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-cream-200" />
            <div className="h-3 w-1/3 animate-pulse rounded-full bg-cream-200" />
          </div>
          <div className="h-3.5 w-14 animate-pulse rounded-full bg-cream-200" />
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
  settings,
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
  settings: PublicSettings
  issues: QuoteIssues
  showFixActions: boolean
  onRemove: (ids: number[]) => void
  onFixQuantities: (fixes: Array<{ productId: number; quantity: number }>) => void
  onSwitchToPickup: (() => void) | null
  busy: boolean
}) {
  const reduceMotion = useReducedMotion()
  const kurir = method === 'kurir'

  // bez svežeg obračuna nema iznosa: stari (npr. za drugi način preuzimanja) bi prikazao pogrešnu dostavu i ukupno
  if (!quote || error) {
    return (
      <div className="space-y-4">
        {error ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 font-sans text-sm text-rose-900">
            <p>{error}</p>
            <p className="mt-1 text-rose-900/80">Iznos porudžbine prikazujemo čim se obračun osveži.</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-rose-300 bg-white px-4 font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/20"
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
        )}
      </div>
    )
  }

  const deliveryValue = !kurir
    ? 'Bez troška'
    : quote.deliveryFee === null
      ? 'Po cenovniku kurira'
      : quote.deliveryFee === 0
        ? 'Besplatna'
        : formatRsd(quote.deliveryFee)

  return (
    <div className={`space-y-5 transition-opacity duration-300 ${loading ? 'opacity-60' : 'opacity-100'}`} aria-busy={loading}>
      <div className="flex items-center justify-between gap-3 font-sans text-sm text-ink/60">
        <span>{itemsLabel(quote.lines.length)} u korpi</span>
        {loading ? (
          <span className="inline-flex items-center gap-1.5 text-ink/50">
            <RefreshCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Osvežavamo cene
          </span>
        ) : null}
      </div>

      <ul className="divide-y divide-ink/5" aria-label="Stavke porudžbine">
        <AnimatePresence initial={false}>
          {quote.lines.map((line) => {
            const product = line.product
            const name = product ? product.name : 'Artikal više nije u ponudi'
            const unit = product ? product.unit : 'kom'
            const problem = problemLabel(line)
            const blocked = line.problem === 'unavailable' || line.problem === 'out_of_stock'
            return (
              <motion.li
                key={line.productId}
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
                className="flex gap-3 py-3 first:pt-0 last:pb-0"
              >
                <ProductImage
                  imageId={product ? product.imageId : null}
                  name={name}
                  tone={product ? product.categoryTone : null}
                  icon={product ? product.categoryIcon : null}
                  variant="t"
                  compact
                  className={`h-14 w-14 flex-none overflow-hidden rounded-2xl ${blocked ? 'opacity-50 grayscale' : ''}`}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`font-sans text-sm font-semibold leading-snug text-forest-900 sm:text-base ${
                      blocked ? 'text-ink/50 line-through' : ''
                    }`}
                  >
                    {name}
                  </p>
                  <p className="mt-0.5 font-sans text-sm text-ink/55">
                    {formatQty(line.quantity, unit)}
                    {product ? (
                      <>
                        {' '}
                        × {formatRsd(line.unitPrice)} {unitSuffix(unit)}
                      </>
                    ) : null}
                  </p>
                  {problem ? (
                    <p
                      className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-sans text-xs font-semibold ${
                        line.problem === 'pickup_only' && !kurir
                          ? 'bg-leaf-50 text-leaf-800'
                          : 'bg-rose-50 text-rose-800'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      {problem}
                    </p>
                  ) : null}
                </div>
                <p className="flex-none text-right font-sans text-sm font-bold tabular-nums text-forest-900 sm:text-base">
                  {blocked ? '—' : formatRsd(line.lineTotal)}
                </p>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>

      {quote.hasWeighted ? (
        <p className="flex items-start gap-2 rounded-2xl bg-cream-100 px-4 py-3 font-sans text-sm leading-relaxed text-forest-800">
          <Scale className="mt-0.5 h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
          <span>
            Artikle na meru merimo pri pakovanju — tačan iznos znamo posle merenja i plaćate izmereni iznos.
          </span>
        </p>
      ) : null}

      <dl className="space-y-2.5 border-t border-dashed border-ink/15 pt-4 font-sans text-sm sm:text-base">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/65">Međuzbir</dt>
          <dd className="font-semibold tabular-nums text-forest-900">{formatRsd(quote.subtotal)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="text-ink/65">{kurir ? 'Dostava' : 'Preuzimanje u radnji'}</dt>
          <dd className="text-right font-semibold tabular-nums text-forest-900">{deliveryValue}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-ink/10 pt-3" aria-live="polite">
          <dt className="font-display text-lg font-semibold text-forest-900">Ukupno</dt>
          <dd data-testid="checkout-total" className="font-display text-2xl font-bold tabular-nums text-forest-900">
            {formatRsd(quote.total)}
          </dd>
        </div>
      </dl>

      {kurir ? (
        <p className="flex items-start gap-2 font-sans text-sm leading-relaxed text-ink/60">
          <Info className="mt-0.5 h-4 w-4 flex-none text-ink/40" aria-hidden="true" />
          <span>
            {deliveryFeeSentence({
              deliveryFee: settings.deliveryFee,
              freeDeliveryOver: settings.freeDeliveryOver,
              courierName: settings.courierName,
            })}
          </span>
        </p>
      ) : null}

      {kurir && quote.freeDeliveryRemaining !== null && quote.freeDeliveryRemaining > 0 ? (
        <p className="flex items-start gap-2 rounded-2xl bg-honey-50 px-4 py-3 font-sans text-sm text-forest-900 ring-1 ring-honey-200">
          <Sparkles className="mt-0.5 h-4 w-4 flex-none text-honey-600" aria-hidden="true" />
          <span>
            Još <strong className="font-semibold">{formatRsd(quote.freeDeliveryRemaining)}</strong> do besplatne dostave.
          </span>
        </p>
      ) : null}

      {!quote.canCheckout && quote.blockers.length ? (
        <div className="space-y-3 rounded-2xl border border-honey-300 bg-honey-50 p-4 font-sans text-sm text-forest-900">
          <ul className="space-y-1.5">
            {quote.blockers.map((blocker, i) => (
              <li key={i} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-honey-700" aria-hidden="true" />
                <span>{blocker}</span>
              </li>
            ))}
          </ul>
          {showFixActions ? (
            <CartFixActions
              issues={issues}
              onRemove={onRemove}
              onFixQuantities={onFixQuantities}
              onSwitchToPickup={onSwitchToPickup}
              disabled={busy}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
