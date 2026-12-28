'use client'

// Kratka obaveštenja: const toast = useToast(); toast.success('Sačuvano'); toast.error('Greška', opis)
// Najviše 4 odjednom; zadržavanje miša pauzira odbrojavanje; duration 0 = ostaje dok se ne zatvori.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useMounted } from './overlay'

export type ToastTone = 'success' | 'error' | 'info' | 'warning'

export interface ToastInput {
  title: string
  description?: string
  tone?: ToastTone
  /** milisekunde; 0 = ne nestaje sam */
  duration?: number
}

export interface ToastApi {
  toast: (input: ToastInput) => number
  success: (title: string, description?: string) => number
  error: (title: string, description?: string) => number
  info: (title: string, description?: string) => number
  warning: (title: string, description?: string) => number
  /** bez id-a zatvara sva obaveštenja */
  dismiss: (id?: number) => void
}

interface ToastItem {
  id: number
  title: string
  description?: string
  tone: ToastTone
  duration: number
}

const MAX_TOASTS = 4
const DEFAULT_DURATION = 4200
const ERROR_DURATION = 7000

const ToastContext = createContext<ToastApi | null>(null)

const TONE_ICON: Record<ToastTone, typeof Info> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: AlertTriangle,
}

const SKIN: { card: string; title: string; description: string; close: string; tone: Record<ToastTone, string>; bar: Record<ToastTone, string> } = {
  card: 'bg-white ring-1 ring-forest-900/10 shadow-lift',
  title: 'text-forest-900',
  description: 'text-forest-900/65',
  close: 'text-forest-900/45 hover:bg-forest-900/[0.05] hover:text-forest-900',
  tone: { success: 'text-leaf-600', error: 'text-rose-600', info: 'text-sky-600', warning: 'text-honey-600' },
  bar: { success: 'bg-leaf-500', error: 'bg-rose-500', info: 'bg-sky-500', warning: 'bg-honey-500' },
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false)
  const remaining = useRef(item.duration)
  const reduce = useReducedMotion()
  const skin = SKIN
  const Icon = TONE_ICON[item.tone]

  useEffect(() => {
    if (item.duration <= 0 || paused) return
    const startedAt = Date.now()
    const timer = window.setTimeout(() => onDismiss(item.id), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(900, remaining.current - (Date.now() - startedAt))
    }
  }, [paused, item.duration, item.id, onDismiss])

  return (
    <motion.li
      layout={!reduce}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 40, scale: 0.96, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      role={item.tone === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl p-4 pr-11 ${skin.card}`}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${skin.bar[item.tone]}`} />
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${skin.tone[item.tone]}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className={`text-sm font-bold leading-snug ${skin.title}`}>{item.title}</p>
        {item.description ? (
          <p className={`mt-0.5 text-[13px] leading-relaxed ${skin.description}`}>{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Zatvori obaveštenje"
        className={`absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 ${skin.close}`}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </motion.li>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const mounted = useMounted()
  const [items, setItems] = useState<ToastItem[]>([])
  const sequence = useRef(0)

  const dismiss = useCallback((id?: number) => {
    setItems((current) => (typeof id === 'number' ? current.filter((item) => item.id !== id) : []))
  }, [])

  const toast = useCallback((input: ToastInput) => {
    sequence.current += 1
    const id = sequence.current
    const tone = input.tone || 'info'
    const duration =
      typeof input.duration === 'number' ? Math.max(0, input.duration) : tone === 'error' ? ERROR_DURATION : DEFAULT_DURATION
    const item: ToastItem = { id, title: input.title, description: input.description, tone, duration }
    setItems((current) => {
      const next = current.concat(item)
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next
    })
    return id
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      success: (title, description) => toast({ title, description, tone: 'success' }),
      error: (title, description) => toast({ title, description, tone: 'error' }),
      info: (title, description) => toast({ title, description, tone: 'info' }),
      warning: (title, description) => toast({ title, description, tone: 'warning' }),
      dismiss,
    }),
    [toast, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted
        ? createPortal(
            <div
              aria-live="polite"
              aria-relevant="additions"
              className="pointer-events-none fixed inset-x-0 top-0 z-[90] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:inset-x-auto sm:bottom-0 sm:right-0 sm:top-auto sm:justify-end sm:p-6"
            >
              <ul className="flex w-full max-w-sm flex-col gap-2">
                <AnimatePresence initial={false}>
                  {items.map((item) => (
                    <ToastCard key={item.id} item={item} onDismiss={dismiss} />
                  ))}
                </AnimatePresence>
              </ul>
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  )
}

function warnMissingProvider(): number {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.warn('useToast(): nedostaje <UiProvider> iznad komponente, obaveštenje nije prikazano.')
  }
  return 0
}

const fallbackApi: ToastApi = {
  toast: () => warnMissingProvider(),
  success: () => warnMissingProvider(),
  error: () => warnMissingProvider(),
  info: () => warnMissingProvider(),
  warning: () => warnMissingProvider(),
  dismiss: () => undefined,
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  return ctx || fallbackApi
}
