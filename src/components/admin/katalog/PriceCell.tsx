'use client'
// Izmena cene direktno u listi: Enter (ili napuštanje polja) čuva, Escape vraća staru cenu.
// Polje je uvek <input> (data-testid="admin-product-price") — i dok se čuva, da fokus ne bi skočio.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ADMIN } from '@/components/admin/ui'
import { Spinner } from '@/components/shop/ui/Spinner'
import { formatRsd } from '@/lib/shop/format'
import type { Unit } from '@/lib/shop/types'
import { PRODUCT_LIMITS, formatDecimalInput, parseDecimalInput, roundTo } from './shared'

type CellState = 'idle' | 'saving' | 'saved' | 'error'

export interface PriceCellProps {
  name: string
  price: number
  compareAtPrice: number | null
  unit: Unit
  /** vraća true kada je cena sačuvana; greške prikazuje pozivalac */
  onCommit: (next: number) => Promise<boolean>
  /** poruka kada upisana vrednost nije ispravna (pozivalac je prikazuje kao obaveštenje) */
  onInvalid: (message: string) => void
}

/** Provera cene kao na serveru; vraća poruku greške ili null. */
export function priceProblem(value: number | null, compareAtPrice: number | null): string | null {
  if (value === null) return 'Upišite cenu brojem, na primer 1250 ili 89,90.'
  if (value <= 0) return 'Cena mora biti veća od nule.'
  if (value > PRODUCT_LIMITS.priceMax) return `Cena može biti najviše ${formatRsd(PRODUCT_LIMITS.priceMax)}.`
  if (compareAtPrice !== null && roundTo(value, 2) >= compareAtPrice) {
    return `Proizvod ima precrtanu (staru) cenu ${formatRsd(compareAtPrice)} — nova cena mora biti niža od nje. Precrtanu cenu menjate u izmeni proizvoda.`
  }
  return null
}

export function PriceCell({ name, price, compareAtPrice, unit, onCommit, onInvalid }: PriceCellProps) {
  const reduce = useReducedMotion()
  const [draft, setDraft] = useState(() => formatDecimalInput(price))
  const [focused, setFocused] = useState(false)
  const [state, setState] = useState<CellState>('idle')
  const savingRef = useRef(false)
  const skipBlurRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Nova cena spolja (osvežena lista, vraćena izmena) — samo dok se polje ne uređuje.
  useEffect(() => {
    if (!focused && !savingRef.current) setDraft(formatDecimalInput(price))
  }, [price, focused])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  const flash = (next: CellState, ms: number) => {
    setState(next)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setState('idle')
    }, ms)
  }

  const commit = async (source: 'enter' | 'blur') => {
    if (savingRef.current) return
    const raw = draft.trim()
    const parsed = parseDecimalInput(raw)
    const problem = priceProblem(parsed, compareAtPrice)
    if (problem !== null || parsed === null) {
      if (source === 'blur' && raw === '') {
        // prazno polje pri napuštanju: tiho vrati staru cenu
        setDraft(formatDecimalInput(price))
        return
      }
      onInvalid(problem || 'Cena nije ispravna.')
      if (source === 'blur') {
        setDraft(formatDecimalInput(price))
        flash('error', 2200)
      } else {
        flash('error', 2200)
        inputRef.current?.select()
      }
      return
    }
    const next = roundTo(parsed, 2)
    if (next === price) {
      setDraft(formatDecimalInput(price))
      return
    }
    savingRef.current = true
    setDraft(formatDecimalInput(next))
    setState('saving')
    let saved = false
    try {
      saved = await onCommit(next)
    } finally {
      savingRef.current = false
    }
    if (saved) {
      flash('saved', 1600)
    } else {
      setDraft(formatDecimalInput(price))
      flash('error', 2200)
    }
  }

  const suffix = unit === 'kg' ? 'RSD/kg' : 'RSD/kom'
  const ring =
    state === 'error'
      ? 'ring-2 ring-rose-400/70 focus:ring-rose-400'
      : state === 'saved'
        ? 'ring-1 ring-leaf-400/60 focus:ring-2 focus:ring-leaf-400'
        : 'ring-1 ring-cream-100/15 hover:ring-cream-100/30 focus:ring-2 focus:ring-leaf-400'

  return (
    <div className="relative w-full" data-state={state}>
      <input
        ref={inputRef}
        data-testid="admin-product-price"
        type="text"
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Cena za ${name} (${suffix})`}
        aria-invalid={state === 'error' || undefined}
        aria-busy={state === 'saving' || undefined}
        readOnly={state === 'saving'}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => {
          setFocused(true)
          event.currentTarget.select()
        }}
        onBlur={() => {
          setFocused(false)
          if (skipBlurRef.current) {
            skipBlurRef.current = false
            return
          }
          void commit('blur')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void commit('enter')
          } else if (event.key === 'Escape') {
            event.preventDefault()
            setDraft(formatDecimalInput(price))
            skipBlurRef.current = true
            event.currentTarget.blur()
          }
        }}
        className={`block min-h-11 w-full rounded-xl bg-forest-950/70 py-2 pl-3 pr-[5.25rem] text-sm font-bold tabular-nums text-cream-50 outline-none transition placeholder:text-cream-200/30 ${ring} ${ADMIN.num}`}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1.5 text-xs font-semibold text-cream-200/50">
        <AnimatePresence initial={false} mode="wait">
          {state === 'saving' ? (
            <motion.span
              key="saving"
              className="inline-flex text-cream-200/70"
              initial={reduce ? false : { opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            >
              <Spinner className="h-3.5 w-3.5" label="Čuvanje cene" />
            </motion.span>
          ) : state === 'saved' ? (
            <motion.span
              key="saved"
              className="inline-flex text-leaf-300"
              initial={reduce ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 20 }}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
              <span className="sr-only">Cena je sačuvana</span>
            </motion.span>
          ) : state === 'error' ? (
            <motion.span
              key="error"
              className="inline-flex text-rose-300"
              initial={reduce ? false : { opacity: 0, x: 4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            </motion.span>
          ) : null}
        </AnimatePresence>
        <span>{suffix}</span>
      </span>
    </div>
  )
}
