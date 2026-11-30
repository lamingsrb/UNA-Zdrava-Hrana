'use client'
// Kontrole u redu liste: izbor (checkbox), prekidač aktivnosti, zvezdica isticanja, stanje zaliha.
// Sve imaju dodirnu površinu od najmanje 44 × 44 px i rade bez lebdenja mišem.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, Minus, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ADMIN } from '@/components/admin/ui'
import type { StockStatus } from '@/lib/shop/types'
import { STOCK_LABELS, STOCK_SHORT_LABELS, STOCK_STATUSES, isStockStatus } from './shared'

/* ---------------------------------------------------------------- izbor reda */

export interface SelectBoxProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  indeterminate?: boolean
  disabled?: boolean
}

export function SelectBox({ checked, onChange, label, indeterminate = false, disabled = false }: SelectBoxProps) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return (
    <label
      className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-cream-100/[0.06]'
      }`}
    >
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
        className={`peer h-5 w-5 cursor-pointer appearance-none rounded-md bg-forest-950/70 ring-1 ring-inset ring-cream-100/25 transition checked:bg-leaf-400 checked:ring-leaf-400 indeterminate:bg-leaf-400 indeterminate:ring-leaf-400 disabled:cursor-not-allowed ${ADMIN.focus}`}
      />
      <Check
        className="pointer-events-none absolute h-3.5 w-3.5 text-forest-950 opacity-0 transition-opacity peer-checked:opacity-100"
        strokeWidth={3}
        aria-hidden="true"
      />
      <Minus
        className="pointer-events-none absolute h-3.5 w-3.5 text-forest-950 opacity-0 transition-opacity peer-indeterminate:opacity-100"
        strokeWidth={3}
        aria-hidden="true"
      />
    </label>
  )
}

/* ---------------------------------------------------------------- prekidač u redu */

export interface RowSwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  /** opis za čitače ekrana, npr. "Aktivan u prodavnici: Hleb integralni" */
  label: string
  disabled?: boolean
}

export function RowSwitch({ checked, onChange, label, disabled = false }: RowSwitchProps) {
  const reduce = useReducedMotion()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-50 ${ADMIN.focus}`}
    >
      <span
        className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors duration-200 ${
          checked ? 'bg-leaf-400' : 'bg-cream-100/15 group-hover:bg-cream-100/25'
        }`}
      >
        <motion.span
          className={`block h-5 w-5 rounded-full shadow-sm ${checked ? 'bg-forest-950' : 'bg-cream-50'}`}
          initial={false}
          animate={{ x: checked ? 16 : 0 }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 560, damping: 34 }}
        />
      </span>
    </button>
  )
}

/* ---------------------------------------------------------------- zvezdica isticanja */

export interface FeaturedStarProps {
  active: boolean
  onToggle: () => void
  name: string
  disabled?: boolean
}

export function FeaturedStar({ active, onToggle, name, disabled = false }: FeaturedStarProps) {
  const reduce = useReducedMotion()
  // animacija "iskakanja" samo posle klika, ne pri prvom prikazu liste
  const [pops, setPops] = useState(0)
  const label = active ? `Ukloni isticanje: ${name}` : `Istakni u prodavnici: ${name}`
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={active ? 'Istaknut — kliknite da uklonite isticanje' : 'Istakni u prodavnici'}
      disabled={disabled}
      onClick={() => {
        setPops((n) => n + 1)
        onToggle()
      }}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${ADMIN.focus} ${
        active ? 'text-honey-300 hover:bg-honey-400/10' : 'text-cream-200/35 hover:bg-cream-100/10 hover:text-cream-100'
      }`}
    >
      <motion.span
        key={pops}
        className="inline-flex"
        initial={pops > 0 && !reduce ? { scale: 0.55, rotate: -24 } : false}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 16 }}
      >
        <Star className="h-5 w-5" fill={active ? 'currentColor' : 'none'} strokeWidth={1.8} aria-hidden="true" />
      </motion.span>
    </button>
  )
}

/* ---------------------------------------------------------------- stanje zaliha */

const STOCK_TONES: Record<StockStatus, string> = {
  na_stanju: 'bg-leaf-400/10 text-leaf-200 ring-leaf-400/30',
  malo: 'bg-honey-400/10 text-honey-200 ring-honey-400/35',
  nema: 'bg-rose-400/10 text-rose-200 ring-rose-400/35',
}

const STOCK_DOTS: Record<StockStatus, string> = {
  na_stanju: 'bg-leaf-400',
  malo: 'bg-honey-400',
  nema: 'bg-rose-400',
}

export interface StockSelectProps {
  value: StockStatus
  onChange: (next: StockStatus) => void
  name: string
  /** kratke oznake (Ima / Malo / Nema) za usku kolonu liste */
  compact?: boolean
  disabled?: boolean
  className?: string
}

export function StockSelect({ value, onChange, name, compact = false, disabled = false, className = '' }: StockSelectProps) {
  return (
    <div className={`relative ${className}`}>
      <span className={`pointer-events-none absolute left-3 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full ${STOCK_DOTS[value]}`} aria-hidden="true" />
      <select
        value={value}
        disabled={disabled}
        aria-label={`Stanje zaliha: ${name}`}
        title={STOCK_LABELS[value]}
        onChange={(event) => {
          const next = event.target.value
          if (isStockStatus(next) && next !== value) onChange(next)
        }}
        className={`min-h-11 w-full cursor-pointer appearance-none rounded-xl py-2 pl-7 pr-8 text-sm font-semibold ring-1 ring-inset transition disabled:cursor-not-allowed disabled:opacity-50 ${STOCK_TONES[value]} ${ADMIN.focus}`}
      >
        {STOCK_STATUSES.map((status) => (
          <option key={status} value={status} className="bg-forest-900 text-cream-50">
            {compact ? STOCK_SHORT_LABELS[status] : STOCK_LABELS[status]}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" aria-hidden="true" />
    </div>
  )
}
