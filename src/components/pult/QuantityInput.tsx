'use client'

// Količina: komadi se biraju dugmadima, a roba na meru se upisuje sa vage (npr. 0,35 ili 350 g).
import { Minus, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatQty } from '@/lib/shop/format'
import type { Unit } from '@/lib/shop/types'
import { PULT_FOCUS, parseWeightKg, weightInputValue } from './shared'

const STEP_BUTTON = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-leaf-100 text-leaf-900 transition hover:bg-leaf-200 active:scale-90 disabled:opacity-40 ${PULT_FOCUS}`

export function QuantityInput({
  id,
  unit,
  value,
  onChange,
  reference,
  max = 100,
  label,
}: {
  id: string
  unit: Unit
  value: number
  onChange: (quantity: number) => void
  /** količina prema kojoj se tumači broj bez jedinice (kg) */
  reference?: number
  max?: number
  label: string
}) {
  const [text, setText] = useState(weightInputValue(value))
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    setText(weightInputValue(value))
    setInvalid(false)
  }, [value])

  if (unit === 'kom') {
    return (
      <div role="group" aria-label={label} className="flex items-center gap-1">
        <button type="button" aria-label="Manje" disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))} className={STEP_BUTTON}>
          <Minus className="h-5 w-5" aria-hidden="true" />
        </button>
        <output id={id} className="min-w-[44px] text-center text-lg font-extrabold tabular-nums text-forest-900">
          {value}
        </output>
        <button type="button" aria-label="Više" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className={STEP_BUTTON}>
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    )
  }

  function commit() {
    const kg = parseWeightKg(text, reference && reference > 0 ? reference : 0.5)
    if (kg === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setText(weightInputValue(kg))
    if (Math.abs(kg - value) > 0.0004) onChange(kg)
  }

  return (
    <div>
      <div className="relative w-32">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            commit()
          }}
          aria-invalid={invalid || undefined}
          className={`h-11 w-full rounded-xl bg-white pl-3 pr-9 text-base font-bold tabular-nums text-forest-900 ring-1 ring-inset focus:outline-none focus:ring-2 focus:ring-leaf-600 ${
            invalid ? 'ring-rose-500' : 'ring-forest-900/15'
          }`}
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-semibold text-forest-900/50">
          kg
        </span>
      </div>
      <p className={`mt-1 text-xs font-semibold ${invalid ? 'text-rose-700' : 'text-forest-900/55'}`}>
        {invalid ? 'Npr. 0,35 ili 350 g' : formatQty(value, 'kg')}
      </p>
    </div>
  )
}
