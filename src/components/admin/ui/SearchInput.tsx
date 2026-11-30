'use client'

// Polje za pretragu sa lupom i dugmetom za brisanje. Escape briše tekst.
import { Search, X } from 'lucide-react'
import { forwardRef, type KeyboardEvent } from 'react'
import { useUiTheme, type UiTheme } from './theme'

export interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  autoFocus?: boolean
  className?: string
  theme?: UiTheme
  /** Enter u polju */
  onSubmit?: (value: string) => void
}

const SKIN: Record<UiTheme, { input: string; icon: string; clear: string }> = {
  dark: {
    input:
      'bg-forest-950/70 text-cream-50 placeholder:text-cream-200/35 ring-cream-100/15 focus:ring-leaf-400',
    icon: 'text-cream-200/45',
    clear: 'text-cream-200/55 hover:bg-cream-100/10 hover:text-cream-50',
  },
  light: {
    input: 'bg-white text-ink placeholder:text-ink/40 ring-ink/15 shadow-soft focus:ring-leaf-600',
    icon: 'text-ink/45',
    clear: 'text-ink/50 hover:bg-ink/5 hover:text-ink',
  },
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onChange, placeholder = 'Pretraga…', ariaLabel, autoFocus, className = '', theme, onSubmit },
  ref,
) {
  const ctxTheme = useUiTheme()
  const skin = SKIN[theme || ctxTheme]
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && value) {
      event.preventDefault()
      event.stopPropagation()
      onChange('')
    } else if (event.key === 'Enter' && onSubmit) {
      event.preventDefault()
      onSubmit(value)
    }
  }
  return (
    <div className={`relative ${className}`}>
      <Search
        className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${skin.icon}`}
        aria-hidden="true"
      />
      <input
        ref={ref}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className={`block h-11 w-full rounded-xl pl-10 pr-10 text-sm ring-1 ring-inset transition focus:outline-none focus:ring-2 [&::-webkit-search-cancel-button]:hidden ${skin.input}`}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Obriši pretragu"
          className={`absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-300 ${skin.clear}`}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
})
