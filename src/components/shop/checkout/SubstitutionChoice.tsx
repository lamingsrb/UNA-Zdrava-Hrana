'use client'

// Šta radimo kada poručenog artikla nema. Radnica u Pultu vidi izbor i ne mora da nagađa.
import type { Substitution } from '@/lib/shop/types'

const OPTIONS: { value: Substitution; title: string; note: string }[] = [
  { value: 'pozovi', title: 'Pozovite me', note: 'dogovorimo se telefonom' },
  { value: 'zameni', title: 'Zamenite', note: 'najsličnijim artiklom' },
  { value: 'izostavi', title: 'Izostavite', note: 'ostalo pošaljite' },
]

export function SubstitutionChoice({ value, onChange }: { value: Substitution; onChange: (value: Substitution) => void }) {
  return (
    <fieldset>
      <legend className="font-sans text-[15px] font-bold text-forest-900">Ako nečega nema na stanju</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {OPTIONS.map((option) => {
          const on = option.value === value
          return (
            <label
              key={option.value}
              className={`flex min-h-[64px] cursor-pointer flex-col justify-center rounded-2xl px-2.5 text-center font-sans leading-tight transition-colors focus-within:ring-2 focus-within:ring-leaf-600 focus-within:ring-offset-2 sm:px-4 ${
                on ? 'bg-leaf-100 text-leaf-900 ring-2 ring-leaf-600' : 'bg-white text-forest-900 ring-1 ring-forest-900/15 hover:bg-leaf-50'
              }`}
            >
              <input
                type="radio"
                name="substitution"
                value={option.value}
                checked={on}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span className="text-sm font-extrabold sm:text-[15px]">{option.title}</span>
              <span className="mt-0.5 text-xs font-medium text-forest-900/65 sm:text-[13px]">{option.note}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
