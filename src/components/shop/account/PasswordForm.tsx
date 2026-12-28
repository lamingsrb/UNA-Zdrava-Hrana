'use client'

// Promena lozinke (POST /api/prodavnica/nalog/lozinka), sklopljena dok kupac ne zatraži.
// Server proverava trenutnu lozinku i pravila za novu; njegove poruke stižu na polja
// currentPassword / newPassword.
import { useId, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, KeyRound, Loader2 } from 'lucide-react'
import { FormNotice, PasswordField } from '@/components/shop/checkout/fields'
import { apiPost, errorMessage } from '@/lib/shop/api-client'
import { PASSWORD_MIN, newPasswordProblem } from '@/lib/shop/validation'
import { PASSWORD_API, focusFirstError, hasErrors, serverFieldErrors, type FormErrors } from './account-forms'

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const
const IDS: Record<string, string> = {
  currentPassword: 'account-pw-current',
  newPassword: 'account-pw-new',
  confirmPassword: 'account-pw-confirm',
}

function idFor(key: string): string {
  return IDS[key] || key
}

export function PasswordForm({ email, temporary = false }: { email: string; temporary?: boolean }) {
  const reduceMotion = useReducedMotion()
  const router = useRouter()
  const panelId = useId()
  const [open, setOpen] = useState(temporary)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  function clearError(key: string) {
    setNotice(null)
    setErrors((state) => {
      if (!state[key]) return state
      const copy: FormErrors = {}
      Object.keys(state).forEach((k) => {
        if (k !== key) copy[k] = state[k]
      })
      return copy
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current) return

    const found: FormErrors = {}
    if (!current) found.currentPassword = 'Unesite trenutnu lozinku.'
    const problem = newPasswordProblem(next, email)
    if (problem) found.newPassword = problem
    else if (current && next === current) found.newPassword = 'Nova lozinka mora biti drugačija od trenutne.'
    if (!found.newPassword && confirm !== next) found.confirmPassword = 'Lozinke se ne poklapaju.'
    setErrors(found)
    setNotice(null)
    if (hasErrors(found)) {
      focusFirstError(FIELDS, found, idFor)
      return
    }

    busyRef.current = true
    setBusy(true)
    try {
      await apiPost<{ changed: true }>(PASSWORD_API, { currentPassword: current, newPassword: next })
      setCurrent('')
      setNext('')
      setConfirm('')
      setNotice({ tone: 'success', text: 'Lozinka je promenjena. Sledeći put se prijavite novom lozinkom.' })
      if (temporary) router.refresh()
    } catch (err) {
      const fields = serverFieldErrors(err)
      const known: FormErrors = {}
      if (fields.currentPassword) known.currentPassword = fields.currentPassword
      if (fields.newPassword) known.newPassword = fields.newPassword
      if (hasErrors(known)) {
        setErrors(known)
        focusFirstError(FIELDS, known, idFor)
      } else {
        setNotice({ tone: 'error', text: errorMessage(err, 'Lozinka trenutno nije promenjena. Pokušajte ponovo.') })
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl bg-leaf-50 px-4 text-left font-sans text-[15px] font-bold text-forest-900 transition-colors hover:bg-leaf-100"
      >
        <span className="flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-leaf-700" aria-hidden="true" />
          Promena lozinke
        </span>
        <ChevronDown
          className={`h-4 w-4 flex-none text-ink/50 transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            id={panelId}
            key="panel"
            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <form noValidate onSubmit={onSubmit} aria-busy={busy} aria-label="Promena lozinke" className="space-y-2.5 pt-3">
              <PasswordField
                id="account-pw-current"
                name="currentPassword"
                label={temporary ? 'Lozinka koju ste dobili od nas' : 'Trenutna lozinka'}
                autoComplete="current-password"
                maxLength={200}
                required
                value={current}
                onChange={(value) => {
                  setCurrent(value)
                  clearError('currentPassword')
                }}
                error={errors.currentPassword}
              />
              <PasswordField
                id="account-pw-new"
                name="newPassword"
                label="Nova lozinka"
                autoComplete="new-password"
                maxLength={200}
                required
                value={next}
                onChange={(value) => {
                  setNext(value)
                  clearError('newPassword')
                }}
                error={errors.newPassword}
                hint={`Najmanje ${PASSWORD_MIN} znakova.`}
              />
              <PasswordField
                id="account-pw-confirm"
                name="confirmPassword"
                label="Ponovite novu lozinku"
                autoComplete="new-password"
                maxLength={200}
                required
                value={confirm}
                onChange={(value) => {
                  setConfirm(value)
                  clearError('confirmPassword')
                }}
                error={errors.confirmPassword}
              />

              {notice ? (
                <FormNotice tone={notice.tone} testId={notice.tone === 'error' ? 'password-error' : 'password-changed'}>
                  {notice.text}
                </FormNotice>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="btn-outline-dark min-h-[48px] w-full disabled:cursor-wait disabled:opacity-70 sm:w-auto"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    Menjamo lozinku…
                  </>
                ) : (
                  'Promeni lozinku'
                )}
              </button>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
