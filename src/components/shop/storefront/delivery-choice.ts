// Samo za klijentske komponente: način isporuke koji je kupac izabrao u korpi (fioka i stranica korpe
// dele isti izbor). Čuva se u sessionStorage samo za ovaj tab; null = još nije izabrano.
import { useSyncExternalStore } from 'react'
import type { DeliveryMethod } from '@/lib/shop/types'

const STORAGE_KEY = 'una-nacin-v1'

let current: DeliveryMethod | null | undefined
const listeners: (() => void)[] = []

function read(): DeliveryMethod | null {
  if (typeof window === 'undefined') return null
  if (current !== undefined) return current
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    current = raw === 'kurir' || raw === 'preuzimanje' ? raw : null
  } catch {
    current = null
  }
  return current
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener)
  return () => {
    const index = listeners.indexOf(listener)
    if (index >= 0) listeners.splice(index, 1)
  }
}

function serverSnapshot(): DeliveryMethod | null {
  return null
}

export function setDeliveryChoice(method: DeliveryMethod | null): void {
  current = method
  try {
    if (method) window.sessionStorage.setItem(STORAGE_KEY, method)
    else window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // privatni režim — izbor važi do osvežavanja stranice
  }
  listeners.slice().forEach((listener) => listener())
}

export function useDeliveryChoice(): DeliveryMethod | null {
  return useSyncExternalStore(subscribe, read, serverSnapshot)
}
