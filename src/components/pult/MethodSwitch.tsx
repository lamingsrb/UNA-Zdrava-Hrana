'use client'

// Kurir ili preuzimanje u radnji, dva jednaka polja (telefonska porudžbina i ispravka podataka).
import { motion, useReducedMotion } from 'framer-motion'
import { Store, Truck } from 'lucide-react'
import { useId } from 'react'
import type { DeliveryMethod } from '@/lib/shop/types'
import { PULT_FOCUS } from './shared'

const OPTIONS: { value: DeliveryMethod; label: string; icon: typeof Truck }[] = [
  { value: 'kurir', label: 'Kurirom', icon: Truck },
  { value: 'preuzimanje', label: 'U radnji', icon: Store },
]

export function MethodSwitch({ value, onChange }: { value: DeliveryMethod; onChange: (method: DeliveryMethod) => void }) {
  const reduce = useReducedMotion()
  const id = useId()
  return (
    <div role="radiogroup" aria-label="Način isporuke" className="grid grid-cols-2 gap-1 rounded-[18px] bg-forest-900/[0.05] p-1">
      {OPTIONS.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold transition ${PULT_FOCUS} ${
              selected ? 'text-forest-900' : 'text-forest-900/60 hover:text-forest-900'
            }`}
          >
            {selected ? (
              <motion.span
                layoutId={reduce ? undefined : `isporuka-${id}`}
                className="absolute inset-0 rounded-[14px] bg-white shadow-[0_1px_6px_rgb(16_27_20/0.10)]"
                transition={{ type: 'spring', stiffness: 520, damping: 42 }}
              />
            ) : null}
            <option.icon className="relative h-5 w-5" aria-hidden="true" />
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
