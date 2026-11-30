// Serverski obračun korpe za kasu: sveže cene, dostava, minimum i problemi po stavci.
// Debounce + AbortController: samo poslednji zahtev sme da upiše rezultat.
import { useCallback, useEffect, useRef, useState } from 'react'
import { apiPost, errorMessage, isAbortError } from '@/lib/shop/api-client'
import type { CartQuote } from '@/lib/shop/cart-quote'
import type { CartLine, DeliveryMethod } from '@/lib/shop/types'

const QUOTE_URL = '/api/prodavnica/korpa'
const DEBOUNCE_MS = 220

export interface CheckoutQuoteState {
  quote: CartQuote | null
  /** ključ (korpa + način) za koji važi quote — poređenje sa trenutnim otkriva zastareo obračun */
  quoteKey: string | null
  loading: boolean
  error: string | null
}

export function quoteKeyFor(lines: CartLine[], method: DeliveryMethod): string {
  const parts = lines
    .map((line) => `${line.productId}:${line.quantity}`)
    .sort()
    .join(',')
  return `${method}|${parts}`
}

export function useCheckoutQuote(lines: CartLine[], method: DeliveryMethod, enabled: boolean) {
  const key = quoteKeyFor(lines, method)
  const [state, setState] = useState<CheckoutQuoteState>({ quote: null, quoteKey: null, loading: false, error: null })
  const [nonce, setNonce] = useState(0)
  const linesRef = useRef(lines)
  linesRef.current = lines

  useEffect(() => {
    if (!enabled) return undefined
    const current = linesRef.current
    if (!current.length) {
      setState({ quote: null, quoteKey: null, loading: false, error: null })
      return undefined
    }
    const controller = new AbortController()
    setState((prev) => ({ ...prev, loading: true, error: null }))
    const timer = window.setTimeout(() => {
      apiPost<CartQuote>(
        QUOTE_URL,
        { lines: current.map((l) => ({ productId: l.productId, quantity: l.quantity })), deliveryMethod: method },
        controller.signal,
      )
        .then((quote) => {
          if (controller.signal.aborted) return
          setState({ quote, quoteKey: key, loading: false, error: null })
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || isAbortError(err)) return
          // stari obračun više ne važi (npr. drugi način preuzimanja): kasa ne sme da ga prikaže kao
          // tačan iznos niti da pošalje porudžbinu po njemu
          setState((prev) => ({
            ...prev,
            quoteKey: null,
            loading: false,
            error: errorMessage(err, 'Nismo uspeli da osvežimo cene. Pokušajte ponovo.'),
          }))
        })
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // key već sadrži korpu i način; nonce je ručno osvežavanje
  }, [key, method, enabled, nonce])

  const refresh = useCallback(() => setNonce((n) => n + 1), [])

  // fresh = obračun važi baš za ovu korpu i ovaj način; samo tada se prikazuje kao tačan i šalje
  return { ...state, currentKey: key, fresh: state.quoteKey === key && !state.loading && !state.error, refresh }
}
