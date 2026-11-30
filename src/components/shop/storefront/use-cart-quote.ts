// Samo za klijentske komponente: serverska ponuda korpe (POST /api/prodavnica/korpa).
// Cene, dostava i problemi uvek dolaze sa servera; korpa u pregledaču čuva samo ID i količinu.
// Posle izmene čeka se kratko (debounce), a prethodni zahtev se prekida (AbortController).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiPost, errorMessage, isAbortError } from '@/lib/shop/api-client'
import type { CartQuote } from '@/lib/shop/cart-quote'
import type { CartLine, DeliveryMethod } from '@/lib/shop/types'

const QUOTE_PATH = '/api/prodavnica/korpa'
const DEBOUNCE_MS = 320

export interface CartQuoteState {
  quote: CartQuote | null
  /** zahtev je u toku */
  loading: boolean
  /** prikazana ponuda još ne odgovara trenutnoj korpi */
  stale: boolean
  error: string | null
  retry: () => void
}

export function useCartQuote(lines: CartLine[], method: DeliveryMethod | null, enabled: boolean = true): CartQuoteState {
  const key = useMemo(
    () => JSON.stringify({ l: lines.map((line) => [line.productId, line.quantity]), m: method }),
    [lines, method],
  )
  const [quote, setQuote] = useState<CartQuote | null>(null)
  const [quoteKey, setQuoteKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const hasQuote = useRef(false)
  const latest = useRef({ lines, method })
  latest.current = { lines, method }

  useEffect(() => {
    if (!enabled) return
    const current = latest.current
    if (!current.lines.length) {
      setLoading(false)
      setError(null)
      return
    }
    const controller = new AbortController()
    const body = {
      lines: current.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      deliveryMethod: current.method,
    }
    setLoading(true)
    const timer = window.setTimeout(
      () => {
        apiPost<CartQuote>(QUOTE_PATH, body, controller.signal)
          .then((next) => {
            if (controller.signal.aborted) return
            hasQuote.current = true
            setQuote(next)
            setQuoteKey(key)
            setError(null)
            setLoading(false)
          })
          .catch((err: unknown) => {
            if (isAbortError(err) || controller.signal.aborted) return
            setError(errorMessage(err, 'Nismo uspeli da osvežimo korpu. Pokušajte ponovo.'))
            setLoading(false)
          })
      },
      hasQuote.current ? DEBOUNCE_MS : 0,
    )
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, enabled, nonce])

  const retry = useCallback(() => setNonce((n) => n + 1), [])

  return { quote, loading, stale: quoteKey !== key, error, retry }
}
