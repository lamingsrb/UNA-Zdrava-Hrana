'use client'

// Promena sopstvene lozinke (vlasnik i radnice). Server proverava pravila; ovde samo brza pomoć.
import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle2, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { apiPost, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import type { StaffUser } from '@/lib/shop/types'
import { Spinner } from '@/components/shop/ui/Spinner'
import { PasswordField } from './PasswordField'
import { STAFF_THEME, type StaffTheme } from './styles'

const MIN = 8

function strength(password: string): number {
  if (!password) return 0
  if (password.length < MIN) return 1
  let score = 2
  if (password.length >= 12) score++
  const kinds = [/[a-zšđčćž]/, /[A-ZŠĐČĆŽ]/, /\d/, /[^A-Za-z0-9šđčćžŠĐČĆŽ]/].filter((r) => r.test(password)).length
  if (kinds >= 3) score++
  return Math.min(4, score)
}

const STRENGTH_LABEL = ['', 'Slaba', 'Može', 'Dobra', 'Odlična']
const STRENGTH_COLOR = ['', 'bg-rose-500', 'bg-honey-400', 'bg-leaf-400', 'bg-leaf-500']

export function PasswordChangeForm({
  theme,
  onDone,
  submitLabel = 'Sačuvaj novu lozinku',
  intro,
}: {
  theme: StaffTheme
  onDone?: (staff: StaffUser) => void
  submitLabel?: string
  intro?: string
}) {
  const t = STAFF_THEME[theme]
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [done, setDone] = useState(false)

  const score = strength(next)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const local: Record<string, string> = {}
    if (!current) local.currentPassword = 'Unesite trenutnu lozinku.'
    if (next.length < MIN) local.newPassword = `Nova lozinka mora imati najmanje ${MIN} znakova.`
    else if (next === current) local.newPassword = 'Nova lozinka mora biti drugačija od trenutne.'
    if (!local.newPassword && confirm !== next) local.confirm = 'Lozinke se ne poklapaju.'
    setFields(local)
    setError(null)
    if (Object.keys(local).length) return

    setBusy(true)
    try {
      const result = await apiPost<{ staff: StaffUser }>('/api/osoblje/lozinka', {
        currentPassword: current,
        newPassword: next,
      })
      setDone(true)
      setCurrent('')
      setNext('')
      setConfirm('')
      if (onDone) onDone(result.staff)
    } catch (err) {
      const f = fieldErrors(err)
      setFields(f)
      if (!Object.keys(f).length) setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {intro ? <p className={`text-sm leading-relaxed ${t.muted}`}>{intro}</p> : null}
      <PasswordField
        id="pw-current"
        label="Trenutna lozinka"
        value={current}
        onChange={(v) => {
          setCurrent(v)
          setDone(false)
        }}
        theme={theme}
        autoComplete="current-password"
        error={fields.currentPassword}
      />
      <div>
        <PasswordField
          id="pw-new"
          label="Nova lozinka"
          value={next}
          onChange={(v) => {
            setNext(v)
            setDone(false)
          }}
          theme={theme}
          autoComplete="new-password"
          error={fields.newPassword}
          placeholder={`najmanje ${MIN} znakova`}
        />
        <div className="mt-2 flex items-center gap-3" aria-hidden={!next}>
          <div className="flex flex-1 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  score >= i ? STRENGTH_COLOR[score] : t.meterOff
                }`}
              />
            ))}
          </div>
          <span className={`w-14 text-right text-xs font-medium ${t.muted}`}>{next ? STRENGTH_LABEL[score] : ''}</span>
        </div>
      </div>
      <PasswordField
        id="pw-confirm"
        label="Ponovite novu lozinku"
        value={confirm}
        onChange={setConfirm}
        theme={theme}
        autoComplete="new-password"
        error={fields.confirm}
      />

      <AnimatePresence>
        {error ? (
          <motion.p
            key="err"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-xl px-4 py-3 text-sm ${t.error}`}
            role="alert"
          >
            {error}
          </motion.p>
        ) : null}
        {done ? (
          <motion.p
            key="ok"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${t.success}`}
            role="status"
          >
            <CheckCircle2 className="h-4 w-4" /> Lozinka je promenjena. Ostali uređaji su odjavljeni.
          </motion.p>
        ) : null}
      </AnimatePresence>

      <button
        type="submit"
        disabled={busy}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold transition disabled:opacity-60 ${t.button}`}
      >
        {busy ? <Spinner className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
        {submitLabel}
      </button>
    </form>
  )
}
