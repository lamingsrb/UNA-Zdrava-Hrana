'use client'

// Birač količine (minus / unos / plus). Kod artikala na meru korak je qtyStep, a prikaz u gramima
// ispod 1 kg ("300 g"); unos prihvata i "300 g", "0,3" ili "1,5 kg".
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { formatQty } from '@/lib/shop/format'
import { isAtMax, isAtMin, parseQtyInput, stepDown, stepUp, type QtyRules } from './qty'

export interface QuantityStepperProps {
  value: number
  rules: QtyRules
  onChange: (next: number) => void
  /** naziv artikla (za opise dugmadi čitačima ekrana) */
  label: string
  /** minus na minimumu uklanja artikal (vraća 0) — kartica i korpa */
  allowRemove?: boolean
  size?: 'sm' | 'md' | 'lg'
  /** prefiks za data-testid: <prefix>-minus, <prefix>-input, <prefix>-plus */
  testIdPrefix?: string
  disabled?: boolean
  className?: string
  inputId?: string
  /** fokusira "plus" čim se birač prikaže (npr. posle dodavanja u korpu sa kartice) */
  focusOnMount?: boolean
  /** poziva se kada je fokus postavljen (da roditelj ugasi zahtev za fokus) */
  onFocused?: () => void
}

function displayValue(value: number, rules: QtyRules): string {
  return rules.unit === 'kg' ? formatQty(value, 'kg') : String(Math.round(value))
}

export function QuantityStepper({
  value,
  rules,
  onChange,
  label,
  allowRemove = false,
  size = 'md',
  testIdPrefix = 'shop-qty',
  disabled = false,
  className = '',
  inputId,
  focusOnMount = false,
  onFocused,
}: QuantityStepperProps) {
  const reduce = useReducedMotion()
  const controls = useAnimationControls()
  const [text, setText] = useState(() => displayValue(value, rules))
  const [editing, setEditing] = useState(false)
  const first = useRef(true)
  const plusRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const onFocusedRef = useRef(onFocused)
  onFocusedRef.current = onFocused

  useEffect(() => {
    if (!focusOnMount) return
    const plus = plusRef.current
    // Kad je dostignut maksimum "plus" je onemogućen — tada fokus ide na polje za unos.
    if (plus && !plus.disabled) plus.focus({ preventScroll: true })
    else if (inputRef.current) inputRef.current.focus({ preventScroll: true })
    if (onFocusedRef.current) onFocusedRef.current()
  }, [focusOnMount])

  useEffect(() => {
    if (!editing) setText(displayValue(value, rules))
  }, [value, rules, editing])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!reduce) void controls.start({ scale: [1, 1.12, 1], transition: { duration: 0.28 } })
  }, [value, reduce, controls])

  const atMin = isAtMin(value, rules)
  const atMax = isAtMax(value, rules)
  const removeMode = allowRemove && atMin

  const commit = () => {
    setEditing(false)
    const parsed = parseQtyInput(text, rules)
    if (parsed === null) {
      setText(displayValue(value, rules))
      return
    }
    setText(displayValue(parsed, rules))
    if (Math.abs(parsed - value) > 1e-9) onChange(parsed)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape') {
      // Esc samo poništava kucanje; ne sme da zatvori i fioku korpe (ona sluša keydown na document-u)
      event.stopPropagation()
      setEditing(false)
      setText(displayValue(value, rules))
      event.currentTarget.blur()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!atMax) onChange(stepUp(value, rules))
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      const next = stepDown(value, rules)
      if (next > 0) onChange(next)
    }
  }

  const big = size === 'lg'
  const small = size === 'sm'
  const btn = big ? 'h-12 w-12' : small ? 'h-10 w-10' : 'h-11 w-11'
  const icon = big ? 'h-5 w-5' : 'h-[18px] w-[18px]'
  const tap = reduce || disabled ? undefined : { scale: 0.88 }

  return (
    <div
      className={`inline-flex items-center rounded-full bg-white p-0.5 ring-1 ring-forest-900/10 ${
        disabled ? 'opacity-60' : ''
      } ${className}`}
      role="group"
      aria-label={`Količina: ${label}`}
    >
      <motion.button
        type="button"
        whileTap={tap}
        onClick={() => {
          const next = stepDown(value, rules)
          if (next > 0) onChange(next)
          else if (allowRemove) onChange(0)
        }}
        disabled={disabled || (atMin && !allowRemove)}
        aria-label={removeMode ? `Ukloni iz korpe: ${label}` : `Smanji količinu: ${label}`}
        data-testid={`${testIdPrefix}-minus`}
        className={`flex ${btn} shrink-0 items-center justify-center rounded-full text-forest-800 transition-colors hover:bg-forest-900/5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${
          removeMode ? 'hover:bg-rose-50 hover:text-rose-700' : ''
        }`}
      >
        {removeMode ? (
          <Trash2 className={icon} aria-hidden="true" />
        ) : (
          <Minus className={icon} aria-hidden="true" />
        )}
      </motion.button>
      <motion.div animate={controls} className="min-w-0 flex-1">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode={rules.unit === 'kg' ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={text}
          disabled={disabled}
          onFocus={(event) => {
            setEditing(true)
            event.currentTarget.select()
          }}
          onChange={(event) => setText(event.target.value.slice(0, 12))}
          onBlur={commit}
          onKeyDown={onKeyDown}
          aria-label={
            rules.unit === 'kg' ? `Količina u gramima ili kilogramima: ${label}` : `Broj komada: ${label}`
          }
          data-testid={`${testIdPrefix}-input`}
          className={`w-full min-w-0 bg-transparent text-center font-sans font-bold tabular-nums text-forest-900 outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-leaf-600 ${
            big ? 'h-12 text-[17px] tracking-tight lg:text-lg' : small ? 'h-10 text-[15px] tracking-tight' : 'h-10 text-base tracking-tight'
          }`}
        />
      </motion.div>
      <motion.button
        ref={plusRef}
        type="button"
        whileTap={tap}
        onClick={() => {
          if (!atMax) onChange(stepUp(value, rules))
        }}
        disabled={disabled || atMax}
        aria-label={`Povećaj količinu: ${label}`}
        data-testid={`${testIdPrefix}-plus`}
        className={`flex ${btn} shrink-0 items-center justify-center rounded-full bg-leaf-700 text-white transition-colors hover:bg-leaf-800 disabled:cursor-not-allowed disabled:bg-forest-900/10 disabled:text-forest-800/40`}
      >
        <Plus className={icon} aria-hidden="true" />
      </motion.button>
      <span className="sr-only" aria-live="polite">
        {`${label}: ${formatQty(value, rules.unit)}`}
      </span>
    </div>
  )
}
