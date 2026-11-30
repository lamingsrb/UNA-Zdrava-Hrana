'use client'

import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { STAFF_THEME, type StaffTheme } from './styles'

export function PasswordField({
  id,
  label,
  value,
  onChange,
  theme,
  autoComplete,
  error,
  autoFocus,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  theme: StaffTheme
  autoComplete: string
  error?: string | null
  autoFocus?: boolean
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  const t = STAFF_THEME[theme]
  return (
    <div>
      <label htmlFor={id} className={`mb-1.5 block text-sm font-semibold ${t.label}`}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-12 w-full rounded-xl px-4 pr-12 text-base transition ${t.input}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className={`absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition ${t.ghost}`}
          aria-label={visible ? 'Sakrij lozinku' : 'Prikaži lozinku'}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className={`mt-1.5 text-sm ${t.fieldError}`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
