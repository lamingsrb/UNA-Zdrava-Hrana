'use client'

// Sadržaj korpe — isti u fioci (drawer) i na strani /prodavnica/korpa.
// Cene, dostava i ukupan iznos uvek dolaze sa servera (POST /api/prodavnica/korpa); ovde se samo
// prikazuju. Problemi sa artiklima (nema na stanju, samo lično preuzimanje, količina) rešavaju se
// jednim dodirom, a dugme za poručivanje je aktivno samo dok poslednji obračun sa servera kaže da
// porudžbina može i osvežavanje nije palo (kasa ionako šalje tek po svežem obračunu).
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Clock, Loader2, MapPin, RefreshCw, ShieldCheck, Trash2, Truck } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMounted } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import type { CartQuote, CartQuoteLine } from '@/lib/shop/cart-quote'
import { clearCart, removeFromCart, removeManyFromCart, setCartQuantity, useCart } from '@/lib/shop/cart-store'
import { courierDisplayName, deliveryFeeSentence, formatQty, formatRsd, itemsLabel, keepUnits } from '@/lib/shop/format'
import { orderRefusal, storeNotice } from '@/lib/shop/store-status'
import type { CartLine, DeliveryMethod } from '@/lib/shop/types'
import { CHECKOUT_URL, productUrl, SHOP_BASE } from '@/lib/shop/urls'
import { setDeliveryChoice, useDeliveryChoice } from './delivery-choice'
import { EmptyState } from './EmptyState'
import { Bow } from './OpeningRibbon'
import { getRememberedProduct } from './product-registry'
import { qtyRules } from './qty'
import { QuantityStepper } from './QuantityStepper'
import { CartAddOns } from './CartAddOns'
import { useCartQuote } from './use-cart-quote'

export type CartViewVariant = 'drawer' | 'page'

export interface CartViewProps {
  variant: CartViewVariant
  /** zove se pre prelaska na drugu stranu (fioka se tada zatvara, a link zamenjuje njen unos u istoriji) */
  onNavigate?: () => void
  /** samo zatvara fioku */
  onClose?: () => void
}

const EMPTY_CART_BLOCKER = 'Korpa je prazna.'

const primaryBase =
  'inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 font-sans text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'
const primaryButton = `${primaryBase} w-full bg-leaf-700 text-white shadow-soft hover:bg-leaf-800`
const primaryDisabled = `${primaryBase} w-full cursor-not-allowed bg-forest-800/15 text-forest-900/55`
const secondaryButton =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-4 font-sans text-sm font-bold text-leaf-700 ring-1 ring-forest-900/10 transition-colors hover:bg-leaf-50'
const smallAction =
  'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 font-sans text-sm font-bold transition-colors'

function unitLabel(unit: string): string {
  return unit === 'kg' ? 'kg' : 'kom'
}

function problemText(line: CartQuoteLine, unit: 'kom' | 'kg'): string | null {
  switch (line.problem) {
    case 'unavailable':
      return 'Ovaj artikal više nije u ponudi.'
    case 'out_of_stock':
      return 'Trenutno nema na stanju.'
    case 'quantity':
      return line.suggestedQuantity
        ? `Ovu količinu nije moguće poručiti, moguće je ${formatQty(line.suggestedQuantity, unit)}.`
        : 'Ovu količinu nije moguće poručiti.'
    case 'pickup_only':
      return 'Ovaj artikal može samo da se preuzme u radnji.'
    default:
      return null
  }
}

function feeLabel(quote: CartQuote): string {
  if (quote.deliveryFee === null) return 'Plaća se kuriru'
  if (quote.deliveryFee === 0) return 'Besplatno'
  return formatRsd(quote.deliveryFee)
}

function LineSkeleton() {
  return (
    <li className="flex gap-3 py-4" aria-hidden="true">
      <div className="h-16 w-16 shrink-0 rounded-2xl bg-forest-900/[0.07] motion-safe:animate-pulse sm:h-20 sm:w-20" />
      <div className="flex-1 space-y-2 pt-1">
        <div className="h-4 w-3/4 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
        <div className="h-3 w-1/3 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
        <div className="h-11 w-36 rounded-full bg-forest-900/[0.07]/80 motion-safe:animate-pulse" />
      </div>
    </li>
  )
}

export function CartView({ variant, onNavigate, onClose }: CartViewProps) {
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const lines = useCart()
  const choice = useDeliveryChoice()
  const { quote, loading, stale, error, retry } = useCartQuote(lines, choice, mounted)
  const uid = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const focusAfterRemoval = useRef(false)
  const pendingAnnounce = useRef(false)
  const [announcement, setAnnouncement] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const quoteLines = useMemo(() => {
    const map: Record<number, CartQuoteLine> = {}
    if (quote) quote.lines.forEach((line) => (map[line.productId] = line))
    return map
  }, [quote])

  // posle uklanjanja artikla fokus prelazi na listu (ili na korpu kada se isprazni)
  useEffect(() => {
    if (!focusAfterRemoval.current) return
    focusAfterRemoval.current = false
    const target = listRef.current || rootRef.current
    if (target) target.focus({ preventScroll: true })
  }, [lines.length])

  // čitač ekrana dobija novi ukupan iznos tek kada server potvrdi promenu
  useEffect(() => {
    if (!pendingAnnounce.current || !quote || stale || loading) return
    pendingAnnounce.current = false
    setAnnouncement(`Korpa je ažurirana. Ukupno: ${formatRsd(quote.total)}.`)
  }, [quote, stale, loading])

  const lineName = (productId: number): string => {
    const quoted = quoteLines[productId]
    if (quoted && quoted.product) return quoted.product.name
    const remembered = getRememberedProduct(productId)
    return remembered ? remembered.name : 'Artikal koji više nije u ponudi'
  }

  const remove = (productId: number) => {
    const name = lineName(productId)
    focusAfterRemoval.current = true
    pendingAnnounce.current = true
    removeFromCart(productId)
    setAnnouncement(`Uklonjeno iz korpe: ${name}.`)
  }

  const changeQty = (productId: number, next: number) => {
    if (next <= 0) {
      remove(productId)
      return
    }
    pendingAnnounce.current = true
    setCartQuantity(productId, next)
  }

  const chooseMethod = (next: DeliveryMethod) => {
    pendingAnnounce.current = true
    setDeliveryChoice(next)
  }

  const linkProps = onNavigate ? { onClick: onNavigate, replace: true } : {}

  // ---- pre učitavanja korpe sa uređaja ----
  if (!mounted) {
    return (
      <div className={variant === 'drawer' ? 'flex-1 px-4 py-2 sm:px-5' : ''} role="status">
        <span className="sr-only">Učitavanje korpe</span>
        <ul className="divide-y divide-forest-900/[0.07]">
          <LineSkeleton />
          <LineSkeleton />
        </ul>
      </div>
    )
  }

  // ---- prazna korpa ----
  if (!lines.length) {
    return (
      <div
        ref={rootRef}
        tabIndex={-1}
        className={`focus:outline-none ${variant === 'drawer' ? 'flex flex-1 flex-col justify-center px-4 py-6 sm:px-5' : ''}`}
      >
        <EmptyState
          icon="bag"
          title="Korpa je prazna"
          message="Šta god dodate, ostaje sačuvano na ovom uređaju."
          testId="cart-empty"
        >
          <Link href={SHOP_BASE} {...linkProps} className={`${primaryBase} bg-leaf-700 text-white shadow-soft hover:bg-leaf-800`}>
            Pogledajte ponudu
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </EmptyState>
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
      </div>
    )
  }

  const settings = quote ? quote.settings : null
  const method: DeliveryMethod | null = choice || (quote ? quote.deliveryMethod : null)
  const notice = settings ? storeNotice(settings) : null
  const soon = notice !== null && notice.reason === 'uskoro'
  // zatvorena prodavnica ima svoje obaveštenje, pa se ista rečenica ne ponavlja u spisku prepreka
  const refusal = settings && notice ? orderRefusal(settings) : null
  const blockers = quote ? quote.blockers.filter((b) => b !== EMPTY_CART_BLOCKER && b !== refusal) : []
  const blockersId = `${uid}-prepreke`
  const closedId = `${uid}-zatvoreno`
  const pickupOnlyIds = quote ? quote.pickupOnlyProductIds.filter((id) => lines.some((l) => l.productId === id)) : []
  const showPickupNotice = !!quote && method === 'kurir' && pickupOnlyIds.length > 0
  // po poslednjem poznatom obračunu (i dok se osvežava), uz blokadu kada osvežavanje ne uspe
  const checkoutBlocked = !!quote && (!quote.canCheckout || !!error)
  const freeOver = settings && settings.freeDeliveryOver && settings.freeDeliveryOver > 0 ? settings.freeDeliveryOver : null
  const showFreeProgress = !!quote && method === 'kurir' && quote.freeDeliveryRemaining !== null && freeOver !== null
  const freePct = quote && freeOver ? Math.min(100, Math.round((quote.subtotal / freeOver) * 100)) : 0
  const dim = stale || loading ? 'opacity-60' : ''
  const goOn = notice ? 'Nastavi razgledanje' : 'Nastavi kupovinu'

  // ---- delovi ----
  const closedNotice = notice ? (
    <div id={closedId} role="status" data-testid="cart-store-closed" className="flex items-center gap-3.5 rounded-[22px] bg-honey-50 p-3.5 ring-1 ring-honey-200">
      {soon ? <Bow className="h-11 w-14 shrink-0" /> : <Clock className="h-6 w-6 shrink-0 text-honey-700" aria-hidden="true" />}
      <div className="min-w-0 font-sans text-sm leading-snug text-forest-900">
        <p className="font-extrabold">{soon ? 'Korpa vas čeka do otvaranja' : 'Porudžbine trenutno ne primamo'}</p>
        <p className="mt-0.5 text-forest-800/80">{notice.text}</p>
      </div>
    </div>
  ) : null

  const pickupNotice = showPickupNotice ? (
    <div className="rounded-2xl bg-honey-50 p-3.5 ring-1 ring-honey-200" data-testid="cart-pickup-only">
      <div className="flex gap-3">
        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-honey-700" aria-hidden="true" />
        <div className="min-w-0 font-sans text-sm text-forest-900">
          <p className="font-bold">Neki artikli mogu samo da se preuzmu u radnji</p>
          <p className="mt-0.5 text-forest-800/80">Njih ne šaljemo kurirom (npr. one koji moraju da stoje u frižideru).</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2 pl-8">
        {settings && settings.pickupEnabled ? (
          <button
            type="button"
            onClick={() => chooseMethod('preuzimanje')}
            className={`${smallAction} bg-leaf-700 text-white hover:bg-leaf-800`}
          >
            Izaberi lično preuzimanje
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            focusAfterRemoval.current = true
            pendingAnnounce.current = true
            removeManyFromCart(pickupOnlyIds)
            setAnnouncement(`Uklonjeno iz korpe: ${itemsLabel(pickupOnlyIds.length)}.`)
          }}
          className={`${smallAction} bg-white text-forest-900 ring-1 ring-forest-900/10 hover:bg-leaf-50`}
        >
          Ukloni ih iz korpe
        </button>
      </div>
    </div>
  ) : null

  const renderLine = (cartLine: CartLine) => {
    const quoted = quoteLines[cartLine.productId] || null
    const product = quoted ? quoted.product : null
    const remembered = product ? null : getRememberedProduct(cartLine.productId)
    const name = product ? product.name : remembered ? remembered.name : 'Artikal koji više nije u ponudi'
    const unit = product ? product.unit : remembered ? remembered.unit : 'kom'
    const imageId = product ? product.imageId : remembered ? remembered.imageId : null
    const tone = product ? product.categoryTone : remembered ? remembered.categoryTone : null
    const icon = product ? product.categoryIcon : remembered ? remembered.categoryIcon : null
    const brand = product ? product.brand : remembered ? remembered.brand : null
    const blocked = !!quoted && (quoted.problem === 'unavailable' || quoted.problem === 'out_of_stock')
    const rules = product && !blocked ? qtyRules(product) : null
    const problem = quoted ? problemText(quoted, unit) : null
    const pending = !quoted || quoted.quantity !== cartLine.quantity

    return (
      <motion.li
        key={cartLine.productId}
        layout={reduce ? false : 'position'}
        initial={{ opacity: 0, height: 'auto' }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, height: 0, transition: { duration: 0.2 } }}
        transition={{ duration: reduce ? 0 : 0.2 }}
        data-testid="cart-line"
        data-product-id={cartLine.productId}
        className="overflow-hidden"
      >
        <div className="flex gap-3 py-3.5">
          <ProductImage
            imageId={imageId}
            name={name}
            tone={tone}
            icon={icon}
            unit={unit}
            brand={brand}
            variant="t"
            compact
            className={`h-[68px] w-[68px] shrink-0 rounded-2xl ${blocked ? 'opacity-50 grayscale' : ''}`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {product ? (
                  <Link
                    href={productUrl(product.slug)}
                    {...linkProps}
                    className="line-clamp-2 font-sans text-sm font-bold leading-snug text-forest-900 hover:text-leaf-700 sm:text-[15px]"
                  >
                    {keepUnits(name)}
                  </Link>
                ) : (
                  <p className="line-clamp-2 font-sans text-sm font-bold leading-snug text-forest-900">{keepUnits(name)}</p>
                )}
                {quoted && product && !blocked ? (
                  <p className="mt-0.5 font-sans text-xs font-semibold text-forest-800/65">
                    {formatRsd(quoted.unitPrice)} / {unitLabel(unit)}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => remove(cartLine.productId)}
                aria-label={`Ukloni iz korpe: ${name}`}
                data-testid="cart-line-remove"
                className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest-800/60 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>

            {problem ? (
              <div className="mt-2 rounded-xl bg-honey-50 px-3 py-2 font-sans text-xs font-semibold text-honey-900 ring-1 ring-honey-200">
                <p>{problem}</p>
                {quoted && quoted.problem === 'quantity' && quoted.suggestedQuantity ? (
                  <button
                    type="button"
                    onClick={() => changeQty(cartLine.productId, quoted.suggestedQuantity || 0)}
                    className="mt-1 inline-flex min-h-[44px] items-center font-bold text-leaf-700 underline decoration-leaf-600/40 underline-offset-2 hover:decoration-leaf-700"
                  >
                    Postavi {formatQty(quoted.suggestedQuantity, unit)}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {rules ? (
                <QuantityStepper
                  value={cartLine.quantity}
                  rules={rules}
                  onChange={(next) => changeQty(cartLine.productId, next)}
                  label={name}
                  allowRemove
                  size="sm"
                  testIdPrefix="shop-qty"
                  className="w-[132px]"
                />
              ) : (
                <span className="font-sans text-sm font-semibold text-forest-800/70">
                  {formatQty(cartLine.quantity, unit)}
                </span>
              )}
              <span className={`ml-auto font-sans text-[15px] font-extrabold text-forest-900 ${pending ? 'opacity-50' : ''}`}>
                {!quoted ? (
                  error ? (
                    '—'
                  ) : (
                    <Loader2 className="h-4 w-4 text-leaf-700 motion-safe:animate-spin" role="img" aria-label="Računamo cenu" />
                  )
                ) : blocked ? (
                  '—'
                ) : (
                  formatRsd(quoted.lineTotal)
                )}
              </span>
            </div>
          </div>
        </div>
      </motion.li>
    )
  }

  const lineList = (
    <ul
      ref={listRef}
      tabIndex={-1}
      aria-label="Artikli u korpi"
      className="divide-y divide-forest-900/[0.07] focus:outline-none"
    >
      {quote || error ? (
        <AnimatePresence initial={false}>{lines.map(renderLine)}</AnimatePresence>
      ) : (
        <>
          {lines.slice(0, 3).map((line) => (
            <LineSkeleton key={line.productId} />
          ))}
        </>
      )}
    </ul>
  )

  const methodOption = (value: DeliveryMethod, title: string, hint: string, icon: ReactNode, enabled: boolean) => {
    const checked = method === value
    return (
      <label
        className={`relative flex min-h-[64px] items-start gap-3 rounded-2xl border p-3 transition-colors focus-within:ring-2 focus-within:ring-leaf-600/40 ${
          checked ? 'border-leaf-600 bg-leaf-50' : 'border-forest-900/10 bg-white'
        } ${enabled ? 'cursor-pointer hover:border-leaf-600/60' : 'cursor-not-allowed opacity-55'}`}
      >
        <input
          type="radio"
          name={`${uid}-nacin`}
          value={value}
          checked={checked}
          disabled={!enabled}
          onChange={() => chooseMethod(value)}
          data-testid={`cart-method-${value}`}
          className="sr-only"
        />
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            checked ? 'border-leaf-700' : 'border-forest-800/30'
          }`}
        >
          {checked ? <span className="h-2.5 w-2.5 rounded-full bg-leaf-700" /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-sans text-sm font-bold text-forest-900">
            {icon}
            {title}
          </span>
          <span className="mt-0.5 block font-sans text-xs text-forest-800/70">
            {enabled ? hint : 'Trenutno nije dostupno.'}
          </span>
        </span>
      </label>
    )
  }

  const methodFieldset = settings ? (
    <fieldset>
      <legend className="font-sans text-sm font-bold text-forest-900">Kako želite da preuzmete porudžbinu?</legend>
      <div className={`mt-2.5 grid gap-2 ${variant === 'page' ? 'sm:grid-cols-2' : 'min-[400px]:grid-cols-2'}`}>
        {methodOption(
          'kurir',
          'Dostava kurirom',
          settings.deliveryTimeText || courierDisplayName(settings.courierName) || 'Na adresu, plaćanje pouzećem',
          <Truck className="h-4 w-4 text-leaf-700" aria-hidden="true" />,
          settings.courierEnabled,
        )}
        {methodOption(
          'preuzimanje',
          'Lično preuzimanje',
          'U radnji, u radno vreme',
          <MapPin className="h-4 w-4 text-leaf-700" aria-hidden="true" />,
          settings.pickupEnabled,
        )}
      </div>
      {method === 'kurir' && settings.courierEnabled ? (
        <p className="mt-2.5 font-sans text-xs leading-relaxed text-forest-800/75">{deliveryFeeSentence(settings)}</p>
      ) : null}
    </fieldset>
  ) : null

  const freeProgress =
    showFreeProgress && quote ? (
      <div className="rounded-2xl bg-honey-50 px-3.5 py-3 ring-1 ring-honey-200">
        <p className="font-sans text-xs font-bold text-honey-900">
          {quote.freeDeliveryRemaining && quote.freeDeliveryRemaining > 0
            ? `Još ${formatRsd(quote.freeDeliveryRemaining)} do besplatne dostave.`
            : 'Ostvarili ste besplatnu dostavu.'}
        </p>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-honey-100"
          role="progressbar"
          aria-label="Do besplatne dostave"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={freePct}
        >
          <motion.div
            className="h-full rounded-full bg-honey-400"
            initial={false}
            animate={{ width: `${freePct}%` }}
            transition={{ duration: reduce ? 0 : 0.5, ease: 'easeOut' }}
          />
        </div>
      </div>
    ) : null

  const errorBox = error ? (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-red-50 px-3.5 py-3 ring-1 ring-red-200">
      <p className="min-w-0 flex-1 font-sans text-sm font-semibold text-red-800">{error}</p>
      <button type="button" onClick={retry} className={`${smallAction} -my-1 text-red-800 hover:bg-red-100`}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Pokušaj ponovo
      </button>
    </div>
  ) : null

  const totals = quote ? (
    <div className={`transition-opacity ${dim}`}>
      <dl className="space-y-2 font-sans text-sm text-forest-800/85">
        <div className="flex items-baseline justify-between gap-3">
          <dt>Artikli ({itemsLabel(quote.itemCount)})</dt>
          <dd data-testid="cart-subtotal" className="font-bold text-forest-900">
            {formatRsd(quote.subtotal)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt>{method === 'preuzimanje' ? 'Lično preuzimanje' : 'Dostava'}</dt>
          <dd data-testid="cart-delivery-fee" className="font-bold text-forest-900">
            {feeLabel(quote)}
          </dd>
        </div>
      </dl>
      <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-forest-900/[0.07] pt-3">
        <span className="font-sans text-base font-bold text-forest-900">Ukupno</span>
        <span data-testid="cart-total" className="font-display text-2xl font-semibold text-forest-900">
          {formatRsd(quote.total)}
        </span>
      </div>
      {quote.hasWeighted ? (
        <p className="mt-1 font-sans text-xs leading-snug text-forest-800/65">Roba na meru se meri pri pakovanju, pa iznos može malo da se pomeri.</p>
      ) : null}
    </div>
  ) : (
    <div className="space-y-2" aria-hidden="true">
      <div className="h-4 w-full rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
      <div className="h-7 w-2/3 rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse" />
    </div>
  )

  const blockerList = blockers.length ? (
    <ul id={blockersId} className="space-y-1.5" data-testid="cart-blockers">
      {blockers.map((blocker) => (
        <li key={blocker} className="flex gap-2 font-sans text-xs font-semibold leading-relaxed text-honey-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-honey-600" aria-hidden="true" />
          <span>{blocker}</span>
        </li>
      ))}
    </ul>
  ) : null

  const checkoutHref = `${CHECKOUT_URL}?nacin=${method || 'kurir'}`
  const checkout = quote ? (
    checkoutBlocked ? (
      <button
        type="button"
        disabled
        aria-describedby={blockers.length ? blockersId : notice ? closedId : undefined}
        data-testid="cart-checkout-link"
        className={primaryDisabled}
      >
        {soon ? 'Poručivanje uskoro' : 'Nastavi na poručivanje'}
      </button>
    ) : (
      <Link href={checkoutHref} {...linkProps} data-testid="cart-checkout-link" className={primaryButton}>
        Nastavi na poručivanje
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    )
  ) : null

  const payNote = (
    <p className="flex items-center justify-center gap-1.5 text-center font-sans text-xs text-forest-800/70">
      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-leaf-700" aria-hidden="true" />
      Plaćate kuriru ili u radnji, kada preuzmete porudžbinu.
    </p>
  )

  const refreshing =
    loading && quote ? (
      <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-forest-800/65">
        <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
        Osvežavamo cene…
      </span>
    ) : null

  const live = (
    <div aria-live="polite" className="sr-only">
      {announcement}
    </div>
  )

  // ---- fioka ----
  if (variant === 'drawer') {
    return (
      <div ref={rootRef} tabIndex={-1} className="flex min-h-0 flex-1 flex-col focus:outline-none">
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-6 pt-1 sm:px-5">
          {closedNotice}
          {pickupNotice}
          {lineList}
          {settings?.storeOpen && method && <CartAddOns courier={method === 'kurir'} onNavigate={onNavigate} />}
          {methodFieldset}
          {onClose ? (
            <button type="button" onClick={onClose} className={`${secondaryButton} w-full`}>
              {goOn}
            </button>
          ) : null}
        </div>
        <div className="shrink-0 space-y-3 border-t border-forest-900/[0.07] bg-white px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
          {freeProgress}
          {errorBox}
          {totals}
          {blockerList}
          {checkout}
        </div>
        {live}
      </div>
    )
  }

  // ---- strana korpe ----
  return (
    <div ref={rootRef} tabIndex={-1} className="focus:outline-none">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-5">
          {closedNotice}
          {pickupNotice}
          <section
            aria-labelledby={`${uid}-artikli`}
            className="rounded-3xl border border-forest-900/10 bg-white px-4 py-2 shadow-soft sm:px-6 sm:py-3"
          >
            <div className="flex items-center justify-between gap-3 border-b border-forest-900/[0.07] py-3">
              <h2 id={`${uid}-artikli`} className="font-display text-xl font-semibold text-forest-900">
                Artikli ({lines.length})
              </h2>
              {confirmClear ? (
                <div className="flex items-center gap-1">
                  <span className="hidden font-sans text-xs font-semibold text-forest-800/70 sm:inline">Isprazniti korpu?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClear(false)
                      focusAfterRemoval.current = true
                      clearCart()
                      setAnnouncement('Korpa je ispražnjena.')
                    }}
                    className={`${smallAction} text-red-700 hover:bg-red-50`}
                  >
                    Da, isprazni
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className={`${smallAction} text-forest-900 hover:bg-leaf-50`}
                  >
                    Ne
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className={`${smallAction} text-forest-800/70 hover:bg-leaf-50 hover:text-forest-900`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Isprazni korpu
                </button>
              )}
            </div>
            {lineList}
          </section>
          {settings?.storeOpen && method && <CartAddOns courier={method === 'kurir'} />}
          {methodFieldset ? (
            <section className="rounded-3xl border border-forest-900/10 bg-white p-4 shadow-soft sm:p-6">{methodFieldset}</section>
          ) : null}
        </div>

        <aside aria-label="Pregled porudžbine" className="lg:sticky lg:top-40">
          <div className="space-y-4 rounded-3xl border border-forest-900/10 bg-white p-5 shadow-soft sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-forest-900">Pregled</h2>
              {refreshing}
            </div>
            {errorBox}
            {totals}
            {freeProgress}
            {blockerList}
            {checkout}
            {payNote}
          </div>
          <Link
            href={SHOP_BASE}
            className="mt-3 flex min-h-[44px] items-center justify-center gap-2 font-sans text-sm font-bold text-leaf-700 hover:text-leaf-800"
          >
            {goOn}
          </Link>
        </aside>
      </div>
      {live}
    </div>
  )
}
