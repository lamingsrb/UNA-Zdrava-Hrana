// Šifra (SKU) artikla za strukturirane podatke na stranici proizvoda. Samo server — bez 'use client',
// uvozi je jedino stranica proizvoda. Javni tip PublicProduct namerno nema šifru, pa je čitamo
// posebno, uz isti uslov vidljivosti kao izlog (aktivan artikal u aktivnoj ili nikakvoj kategoriji).
import { unstable_cache } from 'next/cache'
import { CATALOG_TAG } from '@/lib/shop/catalog'
import { getSql } from '@/lib/shop/db'

export const getProductSku = unstable_cache(
  async (productId: number): Promise<string | null> => {
    const rows = await getSql()<{ sku: string }[]>`
      select p.sku
      from shop.products p
      left join shop.categories c on c.id = p.category_id
      where p.id = ${productId} and p.active and (c.id is null or c.active)
    `
    return rows[0] ? String(rows[0].sku) : null
  },
  ['shop-product-sku-v1'],
  { revalidate: 300, tags: [CATALOG_TAG] },
)
