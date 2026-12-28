// Šta čeka odluku vlasnika: cene iz kase koje ne smeju same na sajt i artikli koje kupci traže a nema ih.
import type { AuditActor } from '../audit'
import { logAudit } from '../audit'
import { revalidateCatalog } from '../catalog'
import { getSql, isoRequired, withTransaction, type ShopDb } from '../db'
import { ShopError } from '../errors'
import type { Unit } from '../types'

export type PriceReviewReason = 'jedinica' | 'skok' | 'zakljucana'

export interface PriceReview {
  productId: number
  name: string
  slug: string
  unit: Unit
  shopPrice: number
  posPrice: number
  posUnit: string | null
  reason: PriceReviewReason
  capturedAt: string
}

export async function listPriceReviews(db: ShopDb = getSql()): Promise<PriceReview[]> {
  const rows = await db<
    { id: number; name: string; slug: string; unit: Unit; price: number; pos_price: number; pos_unit: string | null; reason: PriceReviewReason; captured_at: Date }[]
  >`
    select p.id, p.name, p.slug, p.unit, p.price, r.pos_price, r.pos_unit, r.reason, r.captured_at
    from shop.price_reviews r join shop.products p on p.id = r.product_id
    where r.dismissed_at is null and r.pos_price <> p.price
    order by p.active desc, abs(r.pos_price - p.price) / greatest(p.price, 1) * greatest(p.popularity, 1) desc, p.id
    limit 200
  `
  return rows.map((r) => ({
    productId: r.id,
    name: r.name,
    slug: r.slug,
    unit: r.unit,
    shopPrice: Number(r.price),
    posPrice: Number(r.pos_price),
    posUnit: r.pos_unit,
    reason: r.reason,
    capturedAt: isoRequired(r.captured_at),
  }))
}

/** `kasa` prenosi cenu iz kase na sajt; `sajt` ostavlja postojeću dok se cena u kasi opet ne promeni. */
export async function decidePriceReview(productId: number, choice: 'kasa' | 'sajt', posPrice: number, actor: AuditActor): Promise<void> {
  await withTransaction(async (tx) => {
    const rows = await tx<{ pos_price: number; price: number }[]>`
      select r.pos_price, p.price
      from shop.price_reviews r join shop.products p on p.id = r.product_id
      where r.product_id = ${productId} and r.dismissed_at is null
      for update of r, p
    `
    const row = rows[0]
    if (!row || Number(row.pos_price) !== posPrice) {
      throw new ShopError('CONFLICT', 409, 'Cena u kasi se u međuvremenu promenila. Osvežite spisak.', { reason: 'stale' })
    }
    if (choice === 'kasa') {
      await tx`update shop.products set price = ${posPrice}, compare_at_price = case when compare_at_price > ${posPrice} then compare_at_price end where id = ${productId}`
      await tx`delete from shop.price_reviews where product_id = ${productId}`
    } else {
      await tx`update shop.price_reviews set dismissed_at = now() where product_id = ${productId}`
    }
    await logAudit(
      actor,
      { action: 'product.price_review', entity: 'product', entityId: productId, details: { izbor: choice, sajt: Number(row.price), kasa: posPrice } },
      tx,
    )
  })
  if (choice === 'kasa') revalidateCatalog()
}

export interface ProductRequest {
  productId: number
  name: string
  slug: string
  available: boolean
  contacts: { contact: string; at: string }[]
}

/** Po artiklu, najtraženiji prvi. */
export async function listProductRequests(db: ShopDb = getSql()): Promise<ProductRequest[]> {
  const rows = await db<{ id: number; name: string; slug: string; available: boolean; contacts: { contact: string; at: string }[] }[]>`
    select p.id, p.name, p.slug, (p.active and p.stock_status <> 'nema') as available,
           json_agg(json_build_object('contact', r.contact, 'at', r.created_at) order by r.created_at) as contacts
    from shop.product_requests r join shop.products p on p.id = r.product_id
    where r.handled_at is null
    group by p.id
    order by count(*) desc, min(r.created_at)
    limit 100
  `
  return rows.map((r) => ({ productId: r.id, name: r.name, slug: r.slug, available: r.available, contacts: r.contacts }))
}

/** Svi koji su do sada tražili artikal su obavešteni. */
export async function closeProductRequests(productId: number, actor: AuditActor): Promise<number> {
  return withTransaction(async (tx) => {
    const rows = await tx<{ id: number }[]>`
      update shop.product_requests set handled_at = now() where product_id = ${productId} and handled_at is null returning id
    `
    if (!rows.length) throw new ShopError('NOT_FOUND', 404, 'Za ovaj artikal više niko ne čeka.')
    await logAudit(actor, { action: 'product.request_done', entity: 'product', entityId: productId, details: { javljeno: rows.length } }, tx)
    return rows.length
  })
}

export interface OwnerInbox {
  prices: PriceReview[]
  requests: ProductRequest[]
}

export async function getOwnerInbox(): Promise<OwnerInbox> {
  const [prices, requests] = await Promise.all([listPriceReviews(), listProductRequests()])
  return { prices, requests }
}
