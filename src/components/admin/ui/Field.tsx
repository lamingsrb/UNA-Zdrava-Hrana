'use client'

// Polja forme za Kontrolnu tablu (tamna tema).
import { ChevronDown } from 'lucide-react'
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { ADMIN } from './classes'

export interface FieldProps {
  label: ReactNode
  /** id kontrole (poveži sa id-jem TextInput/Select/TextArea) */
  htmlFor?: string
  hint?: ReactNode
  error?: string | null
  required?: boolean
  /** sitan sadržaj desno od labele (npr. brojač znakova) */
  aside?: ReactNode
  className?: string
  children: ReactNode
}

export function Field({ label, htmlFor, hint, error, required, aside, className = '', children }: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className={ADMIN.label}>
          {label}
          {required ? (
            <span className="ml-0.5 text-honey-800" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {aside ? <span className="text-xs text-forest-900/60">{aside}</span> : null}
      </div>
      {children}
      {error ? (
        <p className={ADMIN.error} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className={ADMIN.hint}>{hint}</p>
      ) : null}
    </div>
  )
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean
  /** ikonica levo u polju */
  leading?: ReactNode
  /** sitan tekst desno u polju, npr. "RSD" ili "kg" */
  trailing?: ReactNode
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { invalid, leading, trailing, className = '', ...rest },
  ref,
) {
  const input = (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={`${ADMIN.input} ${invalid ? ADMIN.inputInvalid : ''} ${leading ? 'pl-10' : ''} ${trailing ? 'pr-14' : ''} ${className}`}
      {...rest}
    />
  )
  if (!leading && !trailing) return input
  return (
    <div className="relative">
      {leading ? (
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-forest-900/60">
          {leading}
        </span>
      ) : null}
      {input}
      {trailing ? (
        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-forest-900/60">
          {trailing}
        </span>
      ) : null}
    </div>
  )
})

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { invalid, className = '', rows = 4, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={`${ADMIN.input} min-h-[96px] resize-y leading-relaxed ${invalid ? ADMIN.inputInvalid : ''} ${className}`}
      {...rest}
    />
  )
})

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean
}

/** Nativni select (pouzdan na telefonu), stilizovan za tamnu temu. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid, className = '', children, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={`${ADMIN.input} cursor-pointer appearance-none pr-10 [&>option]:bg-white [&>option]:text-forest-900 ${invalid ? ADMIN.inputInvalid : ''} ${className}`}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-900/60"
        aria-hidden="true"
      />
    </div>
  )
})

export interface ToggleProps {
  checked: boolean
  onChange: (next: boolean) => void
  label?: ReactNode
  description?: ReactNode
  /** obavezno kada nema vidljive labele */
  ariaLabel?: string
  disabled?: boolean
  id?: string
  className?: string
}

/** Prekidač (role="switch"). */
export function Toggle({ checked, onChange, label, description, ariaLabel, disabled, id, className = '' }: ToggleProps) {
  const autoId = useId()
  const switchId = id || autoId
  const descId = `${switchId}-opis`
  const control = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ? undefined : ariaLabel}
      aria-describedby={description ? descId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${ADMIN.focus} ${
        checked ? 'bg-leaf-600' : 'bg-forest-900/[0.12]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.35)] transition-transform duration-200 ease-out ${
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
  if (!label) return <span className={`inline-flex ${className}`}>{control}</span>
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <label htmlFor={switchId} className="block cursor-pointer text-sm font-semibold text-forest-900">
          {label}
        </label>
        {description ? (
          <p id={descId} className="mt-0.5 text-xs leading-relaxed text-forest-900/60">
            {description}
          </p>
        ) : null}
      </div>
      {control}
    </div>
  )
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode
  description?: ReactNode
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, className = '', id, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id || autoId
  return (
    <label htmlFor={inputId} className={`flex cursor-pointer items-start gap-3 ${className}`}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-leaf-700"
        {...rest}
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-forest-900">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-forest-900/60">{description}</span> : null}
      </span>
    </label>
  )
})
