'use client'

// Polja forme za porudžbinu i nalog kupca. Natpis je u samom polju, iznad upisanog teksta: forma je
// kraća, a natpis se vidi i kada je polje popunjeno. Tekst je 16 px (iOS tada ne uvećava stranu),
// pomoćni tekst i greška povezani su preko aria-describedby.
import { useState, type FocusEvent, type ReactNode } from 'react'
import { AlertCircle, Check, Eye, EyeOff } from 'lucide-react'

const BOX = 'relative rounded-2xl border bg-white transition-[border-color,box-shadow] duration-150 focus-within:ring-4'
const BOX_OK = 'border-forest-900/15 hover:border-forest-900/30 focus-within:border-leaf-600 focus-within:ring-leaf-600/15'
const BOX_ERROR = 'border-rose-500 focus-within:border-rose-600 focus-within:ring-rose-500/15'
export const FIELD_CONTROL =
  'block w-full rounded-2xl bg-transparent px-4 pb-2.5 pt-7 font-sans text-base font-semibold leading-6 text-forest-900 outline-none placeholder:font-medium placeholder:text-forest-900/35 focus-visible:ring-0 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:text-forest-900/50'

/** Okvir polja u boji stanja; isti za tekst, mesto i napomenu. */
export function fieldBox(error?: string | null): string {
  return `${BOX} ${error ? BOX_ERROR : BOX_OK}`
}

export function describedBy(...ids: Array<string | null | false | undefined>): string | undefined {
  const list = ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
  return list.length ? list.join(' ') : undefined
}

export function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 px-1 font-sans text-sm font-semibold text-rose-700">
      <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}

export function FieldHint({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null
  return (
    <p id={id} className="mt-1.5 px-1 font-sans text-[13px] leading-snug text-forest-900/60">
      {children}
    </p>
  )
}

export function FieldLabel({ htmlFor, label, optional }: { htmlFor: string; label: string; optional?: boolean }) {
  return (
    <label
      htmlFor={htmlFor}
      className="pointer-events-none absolute left-4 right-4 top-2 z-10 truncate font-sans text-[13px] font-semibold leading-4 text-forest-900/60"
    >
      {label}
      {/* oznaka je samo vizuelna: obavezna polja nose aria-required, pa ime polja ostaje čisto ("E-mail") */}
      {optional ? (
        <span aria-hidden="true" className="font-medium text-forest-900/45">
          {' '}
          (nije obavezno)
        </span>
      ) : null}
    </label>
  )
}

export interface TextFieldProps {
  id: string
  /** atribut name (podrazumevano isto kao id) */
  name?: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void
  error?: string | null
  hint?: ReactNode
  optional?: boolean
  type?: 'text' | 'email' | 'tel' | 'password'
  inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'search'
  autoComplete?: string
  autoCapitalize?: 'off' | 'none' | 'on' | 'sentences' | 'words' | 'characters'
  maxLength?: number
  pattern?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  className?: string
  /** dugme ili ikonica sa desne strane polja (npr. prikaži lozinku) */
  trailing?: ReactNode
}

export function TextField({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  onFocus,
  error,
  hint,
  optional,
  type = 'text',
  inputMode,
  autoComplete,
  autoCapitalize,
  maxLength,
  pattern,
  placeholder,
  disabled,
  required,
  className = '',
  trailing,
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : null
  const errorId = error ? `${id}-error` : null
  return (
    <div className={`min-w-0 ${className}`}>
      <div className={fieldBox(error)}>
        <FieldLabel htmlFor={id} label={label} optional={optional} />
        <input
          id={id}
          name={name || id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          onFocus={onFocus}
          inputMode={inputMode}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          maxLength={maxLength}
          pattern={pattern}
          placeholder={placeholder}
          disabled={disabled}
          aria-required={required ? true : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hintId, errorId)}
          className={`${FIELD_CONTROL} ${trailing ? 'pr-14' : ''}`}
        />
        {trailing ? <div className="absolute inset-y-0 right-1.5 z-10 flex items-center">{trailing}</div> : null}
      </div>
      <FieldHint id={`${id}-hint`}>{hint}</FieldHint>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

export function PasswordField(
  props: Omit<TextFieldProps, 'type' | 'trailing' | 'inputMode' | 'autoCapitalize'> & { autoComplete: string },
) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Sakrij lozinku' : 'Prikaži lozinku'}
          aria-pressed={visible}
          aria-controls={props.id}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-forest-900/60 transition-colors hover:bg-forest-900/5 hover:text-forest-900"
        >
          {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      }
    />
  )
}

export function TextAreaField({
  id,
  name,
  label,
  value,
  onChange,
  error,
  hint,
  optional,
  maxLength,
  rows = 3,
  placeholder,
  disabled,
  className = '',
}: {
  id: string
  name?: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
  hint?: ReactNode
  optional?: boolean
  maxLength?: number
  rows?: number
  placeholder?: string
  disabled?: boolean
  className?: string
}) {
  const hintId = hint ? `${id}-hint` : null
  const errorId = error ? `${id}-error` : null
  // brojač tek kad je kraj blizu; pre toga samo smeta
  const showCount = Boolean(maxLength && value.length > maxLength * 0.7)
  const countId = showCount ? `${id}-count` : null
  return (
    <div className={`min-w-0 ${className}`}>
      <div className={fieldBox(error)}>
        <FieldLabel htmlFor={id} label={label} optional={optional} />
        <textarea
          id={id}
          name={name || id}
          value={value}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hintId, errorId, countId)}
          className={`${FIELD_CONTROL} resize-none leading-relaxed`}
        />
        {showCount ? (
          <span id={countId || undefined} className="absolute right-4 top-2 z-10 font-sans text-xs font-semibold tabular-nums text-forest-900/55">
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
      <FieldHint id={`${id}-hint`}>{hint}</FieldHint>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

export function CheckboxField({
  id,
  name,
  checked,
  onChange,
  children,
  hint,
  error,
  disabled,
  className = '',
}: {
  id: string
  name?: string
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
  hint?: ReactNode
  error?: string | null
  disabled?: boolean
  className?: string
}) {
  const hintId = hint ? `${id}-hint` : null
  const errorId = error ? `${id}-error` : null
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <span className="relative mt-px flex h-6 w-6 flex-none items-center justify-center">
          <input
            id={id}
            name={name || id}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(hintId, errorId)}
            className={`peer h-6 w-6 cursor-pointer appearance-none rounded-lg border-2 bg-white transition-colors checked:border-leaf-700 checked:bg-leaf-700 disabled:cursor-not-allowed disabled:opacity-50 ${
              error ? 'border-rose-500' : 'border-forest-900/25 hover:border-leaf-600'
            }`}
          />
          <Check
            className="pointer-events-none absolute h-4 w-4 text-white opacity-0 transition-opacity peer-checked:opacity-100"
            strokeWidth={3}
            aria-hidden="true"
          />
        </span>
        <label htmlFor={id} className="min-h-[26px] cursor-pointer pt-0.5 font-sans text-[15px] leading-snug text-forest-900">
          {children}
        </label>
      </div>
      {hint ? (
        <p id={hintId || undefined} className="ml-9 mt-1 font-sans text-[13px] leading-snug text-forest-900/60">
          {hint}
        </p>
      ) : null}
      <div className="ml-8">
        <FieldError id={`${id}-error`} message={error} />
      </div>
    </div>
  )
}

/** Poruka o grešci/uspehu za ceo obrazac. */
export function FormNotice({
  tone,
  children,
  testId,
  id,
}: {
  tone: 'error' | 'success' | 'info'
  children: ReactNode
  testId?: string
  id?: string
}) {
  const styles =
    tone === 'error' ? 'bg-rose-50 text-rose-900' : tone === 'success' ? 'bg-leaf-100 text-leaf-900' : 'bg-honey-100 text-forest-900'
  return (
    <div
      id={id}
      data-testid={testId}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl px-4 py-3 font-sans text-[15px] leading-relaxed ${styles}`}
    >
      {children}
    </div>
  )
}
