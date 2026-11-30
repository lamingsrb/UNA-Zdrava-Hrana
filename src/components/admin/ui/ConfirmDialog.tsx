'use client'

// Potvrda pre rizične radnje: const confirm = useConfirm(); if (await confirm({ title, tone: 'danger' })) { ... }
// Novi zahtev za potvrdu automatski odbija prethodni (vraća false).
import { AlertTriangle, HelpCircle } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Button } from './Button'
import { Modal } from './Modal'
import { useUiTheme } from './theme'

export interface ConfirmOptions {
  title: string
  description?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'primary' | 'danger' | 'honey'
  /** korisnik mora da otkuca ovaj tekst (bez obzira na velika/mala slova) da bi potvrdio */
  requireText?: string
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

function normalize(value: string): string {
  return value.trim().toLocaleUpperCase('sr-Latn')
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const theme = useUiTheme()
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const resolverRef = useRef<((value: boolean) => void) | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const settle = useCallback((value: boolean) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setOpen(false)
    if (resolve) resolve(value)
  }, [])

  const confirm = useCallback<ConfirmFn>((next) => {
    if (resolverRef.current) resolverRef.current(false)
    setOptions(next)
    setTyped('')
    setOpen(true)
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve
    })
  }, [])

  const tone = (options && options.tone) || 'primary'
  const needsText = Boolean(options && options.requireText)
  const canConfirm = !needsText || normalize(typed) === normalize((options && options.requireText) || '')
  const focusRef = needsText ? inputRef : tone === 'danger' ? cancelRef : confirmRef

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (canConfirm) settle(true)
  }

  const dark = theme === 'dark'
  const iconWrap =
    tone === 'danger'
      ? dark
        ? 'bg-rose-500/15 text-rose-300 ring-rose-400/30'
        : 'bg-rose-50 text-rose-600 ring-rose-200'
      : dark
        ? 'bg-leaf-400/15 text-leaf-300 ring-leaf-400/30'
        : 'bg-leaf-50 text-leaf-700 ring-leaf-200'

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal open={open} onClose={() => settle(false)} size="sm" hideCloseButton initialFocusRef={focusRef}>
        {options ? (
          <form onSubmit={onSubmit} className="pt-2">
            <div className="flex items-start gap-4">
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ring-1 ring-inset ${iconWrap}`}>
                {tone === 'danger' ? (
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <HelpCircle className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 pt-0.5">
                <h2 className={`font-display text-lg leading-snug ${dark ? 'text-cream-50' : 'text-ink'}`}>
                  {options.title}
                </h2>
                {options.description ? (
                  <div className={`mt-1.5 text-sm leading-relaxed ${dark ? 'text-cream-200/65' : 'text-ink/65'}`}>
                    {options.description}
                  </div>
                ) : null}
              </div>
            </div>
            {needsText ? (
              <label className="mt-5 block">
                <span className={`text-xs font-semibold ${dark ? 'text-cream-200/70' : 'text-ink/70'}`}>
                  Za potvrdu otkucajte <strong className={dark ? 'text-cream-50' : 'text-ink'}>{options.requireText}</strong>
                </span>
                <input
                  ref={inputRef}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className={
                    dark
                      ? 'mt-1.5 block w-full rounded-xl bg-forest-950/70 px-3.5 py-2.5 text-sm text-cream-50 ring-1 ring-inset ring-cream-100/15 focus:outline-none focus:ring-2 focus:ring-rose-400'
                      : 'mt-1.5 block w-full rounded-xl bg-white px-3.5 py-2.5 text-sm text-ink ring-1 ring-inset ring-ink/15 focus:outline-none focus:ring-2 focus:ring-rose-500'
                  }
                />
              </label>
            ) : null}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button ref={cancelRef} variant="secondary" onClick={() => settle(false)}>
                {options.cancelLabel || 'Odustani'}
              </Button>
              <Button ref={confirmRef} type="submit" variant={tone} disabled={!canConfirm}>
                {options.confirmLabel || 'Potvrdi'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </ConfirmContext.Provider>
  )
}

const fallbackConfirm: ConfirmFn = (options) => {
  if (typeof window === 'undefined') return Promise.resolve(false)
  const text = typeof options.description === 'string' ? `${options.title}\n\n${options.description}` : options.title
  return Promise.resolve(window.confirm(text))
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  return ctx || fallbackConfirm
}
