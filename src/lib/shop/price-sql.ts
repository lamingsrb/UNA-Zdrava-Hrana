import type { ShopDb } from './db'

/** Akcija važi samo unutar upisanog perioda (bez datuma = dok je vlasnik ne skine). */
function promotionLive(sql: ShopDb) {
  return sql`(p.promotion_price is not null
    and (p.promotion_from is null or p.promotion_from <= (now() at time zone 'Europe/Belgrade')::date)
    and (p.promotion_to is null or p.promotion_to >= (now() at time zone 'Europe/Belgrade')::date))`
}

/** The regular POS price takes precedence whenever it falls below the online offer. */
export function effectivePrice(sql: ShopDb) {
  return sql`(case when ${promotionLive(sql)} then least(p.price, p.promotion_price) else p.price end)`
}

export function comparisonPrice(sql: ShopDb) {
  return sql`(case when ${promotionLive(sql)} and p.promotion_price < p.price then p.price else p.compare_at_price end)`
}

/** Poslednji dan akcije koja je upravo u toku. */
export function promotionUntil(sql: ShopDb) {
  return sql`(case when ${promotionLive(sql)} and p.promotion_price < p.price then p.promotion_to::text end)`
}
