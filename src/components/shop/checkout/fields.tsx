'use client'

// Polja forme za kasu i nalog kupca: velike mete za dodir, 16 px tekst (iOS ne zumira),
// labela iznad, pomoćni tekst i greška povezani preko aria-describedby.
import { useState, type ReactNode } from 'react'
import { AlertCircle, Check, Eye, EyeOff } from 'lucide-react'

const INPUT_BASE =
  'block w-full min-h-[52px] rounded-2xl border bg-white px-4 py-3 font-sans text-base text-forest-900 shadow-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-ink/35 focus:ring-4 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-ink/50'
const INPUT_OK = 'border-ink/15 hover:border-ink/30 focus:border-leaf-500 focus:ring-leaf-500/15'
const INPUT_ERROR = 'border-rose-400 hover:border-rose-500 focus:border-rose-500 focus:ring-rose-500/15'

function describedBy(...ids: Array<string | null | false | undefined>): string | undefined {
  const list = ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
  return list.length ? list.join(' ') : undefined
}

export function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null
  return (
    <p id={id} className="mt-2 flex items-start gap-1.5 font-sans text-sm font-medium text-rose-700">
      <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}

function FieldLabel({ htmlFor, label, optional }: { htmlFor: string; label: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 flex items-baseline gap-2 font-sans text-sm font-semibold text-forest-900">
      <span>{label}</span>
      {/* oznaka je samo vizuelna: obavezna polja nose aria-required, pa ime polja ostaje čisto ("E-mail") */}
      {optional ? (
        <span aria-hidden="true" className="text-xs font-medium text-ink/50">
          opciono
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
    <div className={className}>
      <FieldLabel htmlFor={id} label={label} optional={optional} />
      <div className="relative">
        <input
          id={id}
          name={name || id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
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
          className={`${INPUT_BASE} ${error ? INPUT_ERROR : INPUT_OK} ${trailing ? 'pr-14' : ''}`}
        />
        {trailing ? <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div> : null}
      </div>
      {hint ? (
        <p id={hintId || undefined} className="mt-2 font-sans text-sm text-ink/55">
          {hint}
        </p>
      ) : null}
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
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink/55 transition hover:bg-cream-100 hover:text-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-500"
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
  const countId = maxLength ? `${id}-count` : null
  return (
    <div className={className}>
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
        className={`${INPUT_BASE} ${error ? INPUT_ERROR : INPUT_OK} min-h-[104px] resize-y leading-relaxed`}
      />
      <div className="mt-2 flex items-start justify-between gap-3">
        {hint ? (
          <p id={hintId || undefined} className="font-sans text-sm text-ink/55">
            {hint}
          </p>
        ) : (
          <span />
        )}
        {maxLength ? (
          <span id={countId || undefined} className="flex-none font-sans text-xs tabular-nums text-ink/45">
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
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
        <span className="relative mt-0.5 flex h-7 w-7 flex-none items-center justify-center">
          <input
            id={id}
            name={name || id}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(hintId, errorId)}
            className={`peer h-6 w-6 cursor-pointer appearance-none rounded-lg border-2 bg-white transition checked:border-leaf-600 checked:bg-leaf-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25 disabled:cursor-not-allowed disabled:opacity-50 ${
              error ? 'border-rose-400' : 'border-ink/25 hover:border-leaf-500'
            }`}
          />
          <Check
            className="pointer-events-none absolute h-4 w-4 text-cream-50 opacity-0 transition-opacity peer-checked:opacity-100"
            strokeWidth={3}
            aria-hidden="true"
          />
        </span>
        <label htmlFor={id} className="min-h-[28px] cursor-pointer pt-0.5 font-sans text-base leading-snug text-forest-900">
          {children}
        </label>
      </div>
      {hint ? (
        <p id={hintId || undefined} className="ml-10 mt-1.5 font-sans text-sm text-ink/55">
          {hint}
        </p>
      ) : null}
      <div className="ml-10">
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
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : tone === 'success'
        ? 'border-leaf-200 bg-leaf-50 text-leaf-900'
        : 'border-honey-200 bg-honey-50 text-forest-900'
  return (
    <div
      id={id}
      data-testid={testId}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 font-sans text-sm leading-relaxed sm:text-base ${styles}`}
    >
      {children}
    </div>
  )
}
