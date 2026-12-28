// Samo za klijentske komponente: kratka memorija (samo u ovom tabu) o artiklima koje je kupac video,
// da obaveštenje "Dodato u korpu" zna naziv i sličicu bez dodatnog upita. Cene se ovde ne čuvaju.
import type { CategoryTone, Unit } from '@/lib/shop/types'

export interface RememberedProduct {
  id: number
  name: string
  imageId: string | null
  unit: Unit
  brand: string | null
  categoryTone: CategoryTone | null
  categoryIcon: string | null
}

const registry: Record<number, RememberedProduct> = {}

export function rememberProduct(product: RememberedProduct): void {
  registry[product.id] = {
    id: product.id,
    name: product.name,
    imageId: product.imageId,
    unit: product.unit,
    brand: product.brand,
    categoryTone: product.categoryTone,
    categoryIcon: product.categoryIcon,
  }
}

export function getRememberedProduct(id: number): RememberedProduct | null {
  return registry[id] || null
}
