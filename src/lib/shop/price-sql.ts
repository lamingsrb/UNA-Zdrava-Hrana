import type { ShopDb } from './db'

/** The regular POS price takes precedence whenever it falls below the online offer. */
export function effectivePrice(sql: ShopDb) {
  return sql`least(p.price, coalesce(p.promotion_price, p.price))`
}

export function comparisonPrice(sql: ShopDb) {
  return sql`case when p.promotion_price < p.price then p.price else p.compare_at_price end`
}
