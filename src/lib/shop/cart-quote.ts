// Obračun korpe za prikaz (fioka korpe, stranica korpe, kasa). Samo server.
// Iste provere kao createOrder (orders.ts), ali bez bacanja grešaka: svaka stavka dobija "problem"
// koji UI objašnjava kupcu. Konačna provera je uvek createOrder u transakciji.
import { z } from 'zod'
import { getProductsByIds, getPublicSettings } from './catalog'
import { formatQty, formatRsd, roundQty, roundRsd } from './format'
import type { DeliveryMethod, PublicProduct, PublicSettings } from './types'
import { fitPieces, isPieceQuantity, pieceRules } from './piece-rules'
import { orderRefusal } from './store-status'

export const cartQuoteInputSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            productId: z.number().int().positive(),
            quantity: z.number().positive().max(1000),
          })
          .strict(),
      )
      .max(50),
    /** izostavljeno = način isporuke još nije izabran (dostava se računa kao kurirska ako je uključena) */
    deliveryMethod: z.enum(['kurir', 'preuzimanje']).optional().nullable(),
  })
  .strict()

export type CartQuoteInput = z.infer<typeof cartQuoteInputSchema>

/**
 * unavailable  = artikal više nije u ponudi (ukloniti iz korpe)
 * out_of_stock = trenutno nema na stanju (ukloniti iz korpe)
 * quantity     = količina van dozvoljenog opsega (vidi min/max/suggestedQuantity)
 * pickup_only  = samo lično preuzimanje (javlja se samo kada je izabrana kurirska dostava)
 */
export type CartLineProblem = 'unavailable' | 'out_of_stock' | 'quantity' | 'pickup_only'

export interface CartQuoteLine {
  productId: number
  /** tražena količina (zaokružena na 3 decimale) */
  quantity: number
  /** null = artikal više nije vidljiv u prodavnici */
  product: PublicProduct | null
  unitPrice: number
  /** 0 za nedostupne i rasprodate stavke */
  lineTotal: number
  /** dozvoljeni opseg količine (kom: cele komade; kg: koraci od 0,01 kg) */
  min: number
  max: number
  problem: CartLineProblem | null
  /** za problem 'quantity': najbliža dozvoljena količina */
  suggestedQuantity: number | null
}

export interface CartQuote {
  lines: CartQuoteLine[]
  /** zbir stavki koje mogu da se poruče (bez nedostupnih i rasprodatih) */
  subtotal: number
  /** broj stavki (redova) koje mogu da se poruče */
  itemCount: number
  /** ima artikala na meru — tačan iznos se potvrđuje posle merenja */
  hasWeighted: boolean
  /** izabran način, ili podrazumevani (kurir ako je uključen) kada nije izabran */
  deliveryMethod: DeliveryMethod
  deliveryMethodChosen: boolean
  /** 0 = besplatno; null = po cenovniku kurirske službe (plaća se kuriru) */
  deliveryFee: number | null
  /** subtotal + deliveryFee (bez dostave kada je deliveryFee null) */
  total: number
  /** koliko još do besplatne dostave; null = nema praga, već je dostignut ili nije kurirska dostava */
  freeDeliveryRemaining: number | null
  minOrder: number
  /** koliko još do minimalnog iznosa; null = minimum je dostignut */
  minOrderRemaining: number | null
  /** svi artikli u korpi koji se mogu samo lično preuzeti (bez obzira na izabran način) */
  pickupOnlyProductIds: number[]
  /** sve je u redu za slanje porudžbine */
  canCheckout: boolean
  /** razlozi zašto ne može (poruke za kupca), prazno kada canCheckout */
  blockers: string[]
  settings: PublicSettings
}

function isMultipleOf(value: number, step: number): boolean {
  const ratio = value / step
  return Math.abs(ratio - Math.round(ratio)) < 1e-6
}

function clampQuantity(quantity: number, min: number, max: number): number {
  let q = Math.round(quantity * 100) / 100
  if (q < min) q = min
  if (q > max) q = max
  return roundQty(q)
}

export async function quoteCart(input: CartQuoteInput): Promise<CartQuote> {
  // isti artikal dvaput -> sabira se (korpa u pregledaču inače drži jedan red po artiklu)
  const merged: { productId: number; quantity: number }[] = []
  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i]
    let found = false
    for (let j = 0; j < merged.length; j++) {
      if (merged[j].productId === line.productId) {
        merged[j].quantity = roundQty(merged[j].quantity + line.quantity)
        found = true
        break
      }
    }
    if (!found) merged.push({ productId: line.productId, quantity: roundQty(line.quantity) })
  }

  const settings = await getPublicSettings()
  const products = merged.length ? await getProductsByIds(merged.map((l) => l.productId)) : []
  const byId: Record<number, PublicProduct> = {}
  products.forEach((p) => {
    byId[p.id] = p
  })

  const chosen = input.deliveryMethod === 'kurir' || input.deliveryMethod === 'preuzimanje'
  const method: DeliveryMethod = chosen
    ? (input.deliveryMethod as DeliveryMethod)
    : settings.courierEnabled
      ? 'kurir'
      : 'preuzimanje'

  const lines: CartQuoteLine[] = []
  const pickupOnlyProductIds: number[] = []
  let subtotal = 0
  let itemCount = 0
  let hasWeighted = false

  for (let i = 0; i < merged.length; i++) {
    const { productId, quantity } = merged[i]
    const product = byId[productId] || null
    if (!product) {
      lines.push({
        productId,
        quantity,
        product: null,
        unitPrice: 0,
        lineTotal: 0,
        min: 0,
        max: 0,
        problem: 'unavailable',
        suggestedQuantity: null,
      })
      continue
    }

    const pieces = product.unit === 'kom' ? pieceRules(product.qtyStep, product.minQty, product.maxPerOrder) : null
    const min = pieces ? pieces.min : product.minQty
    const max = pieces ? pieces.max : product.maxPerOrder
    if (product.pickupOnly) pickupOnlyProductIds.push(productId)

    let problem: CartLineProblem | null = null
    let suggestedQuantity: number | null = null
    if (product.stockStatus === 'nema') {
      problem = 'out_of_stock'
    } else {
      const stepOk = pieces ? isPieceQuantity(quantity, pieces) : isMultipleOf(quantity, 0.01)
      if (!stepOk || quantity < min - 1e-9 || quantity > max + 1e-9) {
        problem = 'quantity'
        suggestedQuantity = pieces ? fitPieces(quantity, pieces) : clampQuantity(quantity, min, max)
      } else if (product.pickupOnly && chosen && method === 'kurir') {
        problem = 'pickup_only'
      }
    }

    const sellable = problem !== 'out_of_stock'
    const lineTotal = sellable ? roundRsd(product.price * quantity) : 0
    if (sellable) {
      subtotal += lineTotal
      itemCount += 1
      if (product.unit === 'kg') hasWeighted = true
    }
    lines.push({
      productId,
      quantity,
      product,
      unitPrice: product.price,
      lineTotal,
      min,
      max,
      problem,
      suggestedQuantity,
    })
  }

  let deliveryFee: number | null
  if (method === 'preuzimanje') deliveryFee = 0
  else if (settings.deliveryFee !== null && settings.freeDeliveryOver !== null && subtotal >= settings.freeDeliveryOver) deliveryFee = 0
  else deliveryFee = settings.deliveryFee === null ? null : roundRsd(settings.deliveryFee)
  const total = subtotal + (deliveryFee === null ? 0 : deliveryFee)

  // prag nema smisla dok kupac prevoz ionako plaća kuriru
  const freeDeliveryRemaining =
    method === 'kurir' && settings.deliveryFee !== null && settings.freeDeliveryOver !== null && subtotal < settings.freeDeliveryOver
      ? Math.ceil(settings.freeDeliveryOver - subtotal)
      : null
  const minOrderRemaining = subtotal < settings.minOrder ? Math.ceil(settings.minOrder - subtotal) : null

  const blockers: string[] = []
  if (!settings.storeOpen) {
    blockers.push(orderRefusal(settings))
  }
  if (method === 'kurir' && !settings.courierEnabled) blockers.push('Dostava kurirom trenutno nije dostupna.')
  if (method === 'preuzimanje' && !settings.pickupEnabled) blockers.push('Lično preuzimanje trenutno nije dostupno.')
  if (!lines.length) blockers.push('Korpa je prazna.')
  if (lines.some((l) => l.problem === 'unavailable' || l.problem === 'out_of_stock')) {
    blockers.push('Neki artikli trenutno nisu dostupni, uklonite ih iz korpe.')
  }
  lines.forEach((l) => {
    if (l.problem === 'quantity' && l.product) {
      blockers.push(
        `Količina za „${l.product.name}" nije ispravna (od ${formatQty(l.min, l.product.unit)} do ${formatQty(l.max, l.product.unit)}).`,
      )
    }
  })
  if (lines.some((l) => l.problem === 'pickup_only')) {
    blockers.push('Neki artikli mogu samo da se preuzmu lično u radnji: izaberite lično preuzimanje ili ih uklonite.')
  }
  if (minOrderRemaining !== null && lines.length) {
    blockers.push(`Minimalan iznos porudžbine je ${formatRsd(settings.minOrder)}, nedostaje još ${formatRsd(minOrderRemaining)}.`)
  }

  return {
    lines,
    subtotal,
    itemCount,
    hasWeighted,
    deliveryMethod: method,
    deliveryMethodChosen: chosen,
    deliveryFee,
    total,
    freeDeliveryRemaining,
    minOrder: settings.minOrder,
    minOrderRemaining,
    pickupOnlyProductIds,
    canCheckout: blockers.length === 0,
    blockers,
    settings,
  }
}
