// Samo za klijentske komponente. Korpa u localStorage ("una-korpa-v1"): samo { productId, quantity } — cene uvek dolaze sa servera.
// Sinhronizuje se između tabova (storage event) i komponenti (useSyncExternalStore).
import { useSyncExternalStore } from 'react'
import type { CartLine } from './types'

export const CART_STORAGE_KEY = 'una-korpa-v1'
export const CART_MAX_LINES = 50
export const OPEN_CART_EVENT = 'una:open-cart'
export const CART_ADDED_EVENT = 'una:cart-added'

const EMPTY: CartLine[] = []
let cache: CartLine[] | null = null
const listeners = new Set<() => void>()

function roundQty(q: number): number {
  return Math.round(q * 1000) / 1000
}

function sanitize(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return []
  const seen: Record<number, true> = {}
  const out: CartLine[] = []
  for (let i = 0; i < value.length && out.length < CART_MAX_LINES; i++) {
    const item = value[i] as { productId?: unknown; quantity?: unknown } | null
    if (!item || typeof item !== 'object') continue
    const productId = Number(item.productId)
    const quantity = roundQty(Number(item.quantity))
    if (!Number.isInteger(productId) || productId <= 0) continue
    if (!isFinite(quantity) || quantity <= 0 || quantity > 1000) continue
    if (seen[productId]) continue
    seen[productId] = true
    out.push({ productId, quantity })
  }
  return out
}

function read(): CartLine[] {
  if (typeof window === 'undefined') return EMPTY
  if (cache) return cache
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    cache = raw ? sanitize(JSON.parse(raw)) : []
  } catch {
    cache = []
  }
  return cache
}

function emit(): void {
  listeners.forEach((listener) => listener())
}

function write(lines: CartLine[]): void {
  cache = sanitize(lines)
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // privatni režim / pun storage — korpa radi do zatvaranja taba
  }
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CART_STORAGE_KEY) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function getServerSnapshot(): CartLine[] {
  return EMPTY
}

export function getCart(): CartLine[] {
  return read()
}

export function getCartQuantity(productId: number): number {
  const line = read().find((l) => l.productId === productId)
  return line ? line.quantity : 0
}

/** Dodaje količinu na postojeću stavku (ili pravi novu). */
export function addToCart(productId: number, quantity: number): void {
  const lines = read().slice()
  const index = lines.findIndex((l) => l.productId === productId)
  if (index >= 0) {
    lines[index] = { productId, quantity: roundQty(lines[index].quantity + quantity) }
  } else {
    if (lines.length >= CART_MAX_LINES) return
    lines.push({ productId, quantity: roundQty(quantity) })
  }
  write(lines)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CART_ADDED_EVENT, { detail: { productId, quantity } }))
  }
}

/** Postavlja tačnu količinu; 0 ili manje uklanja stavku. */
export function setCartQuantity(productId: number, quantity: number): void {
  const lines = read().slice()
  const index = lines.findIndex((l) => l.productId === productId)
  if (quantity <= 0) {
    if (index >= 0) {
      lines.splice(index, 1)
      write(lines)
    }
    return
  }
  if (index >= 0) lines[index] = { productId, quantity: roundQty(quantity) }
  else if (lines.length < CART_MAX_LINES) lines.push({ productId, quantity: roundQty(quantity) })
  write(lines)
}

export function removeFromCart(productId: number): void {
  write(read().filter((l) => l.productId !== productId))
}

/** Uklanja više stavki odjednom (npr. artikli koji više ne postoje). */
export function removeManyFromCart(productIds: number[]): void {
  if (!productIds.length) return
  write(read().filter((l) => productIds.indexOf(l.productId) < 0))
}

export function clearCart(): void {
  write([])
}

export function openCart(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_CART_EVENT))
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, getServerSnapshot)
}

/** Broj različitih artikala u korpi (za bedž). */
export function useCartCount(): number {
  return useCart().length
}
