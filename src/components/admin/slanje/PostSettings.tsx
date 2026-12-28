'use client'

// Veza sa Poštom i podaci koji idu na svaki paket. Bez veze sve radi ručno: radnica prepiše broj sa nalepnice.
// Korisničko ime i lozinka za Poštin servis se ovde ne upisuju, drži ih samo posrednik na serveru.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Circle, Copy, Mail } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ADMIN, Button, Field, Modal, Panel, TextInput, Toggle, buttonClasses, useLeaveGuard, useToast } from '@/components/admin/ui'
import { api, errorMessage, fieldErrors } from '@/lib/shop/api-client'
import { formatDateTime } from '@/lib/shop/format'
import type { IntegrationState, ShippingBoard, ShippingSettings } from '@/lib/shop/shipping'
import type { ShippingSettingsInput } from '@/lib/shop/validation'
import { BOARD_API, postRequestEmail, type PostRequestInfo } from './shared'

type TextKey =
  | 'trackingUrlTemplate'
  | 'defaultWeight'
  | 'maxWeight'
  | 'contentText'
  | 'senderName'
  | 'senderContact'
  | 'senderPhone'
  | 'senderStreet'
  | 'senderNumber'
  | 'senderPostal'
  | 'senderCity'
  | 'codAccount'
  | 'paymentCode'
  | 'codDueDays'

type FormState = Record<TextKey, string> & { carrier: ShippingSettings['carrier']; courierPickup: boolean; notifyNewOrders: boolean }

const kg = (g: number) => String(g / 1000).replace('.', ',')
const grams = (value: string) => Math.round(Number(value.trim().replace(',', '.')) * 1000)
const orNull = (value: string) => value.replace(/\s+/g, ' ').trim() || null

function toForm(s: ShippingSettings): FormState {
  return {
    carrier: s.carrier,
    trackingUrlTemplate: s.trackingUrlTemplate || '',
    defaultWeight: kg(s.defaultWeightG),
    maxWeight: kg(s.maxWeightG),
    contentText: s.contentText,
    senderName: s.senderName || '',
    senderContact: s.senderContact || '',
    senderPhone: s.senderPhone || '',
    senderStreet: s.senderStreet || '',
    senderNumber: s.senderNumber || '',
    senderPostal: s.senderPostal || '',
    senderCity: s.senderCity || '',
    codAccount: s.codAccount || '',
    paymentCode: s.paymentCode,
    courierPickup: s.courierPickup,
    codDueDays: String(s.codDueDays),
    notifyNewOrders: s.notifyNewOrders,
  }
}

function toInput(f: FormState): ShippingSettingsInput {
  return {
    carrier: f.carrier,
    trackingUrlTemplate: orNull(f.trackingUrlTemplate),
    defaultWeightG: grams(f.defaultWeight),
    maxWeightG: grams(f.maxWeight),
    contentText: f.contentText.trim(),
    senderName: orNull(f.senderName),
    senderContact: orNull(f.senderContact),
    senderPhone: orNull(f.senderPhone),
    senderStreet: orNull(f.senderStreet),
    senderNumber: orNull(f.senderNumber),
    senderPostal: orNull(f.senderPostal),
    senderCity: orNull(f.senderCity),
    codAccount: orNull(f.codAccount),
    paymentCode: f.paymentCode.trim(),
    courierPickup: f.courierPickup,
    codDueDays: Number(f.codDueDays.trim()),
    notifyNewOrders: f.notifyNewOrders,
  }
}

const FIELD_OF: Record<string, TextKey> = { defaultWeightG: 'defaultWeight', maxWeightG: 'maxWeight' }

export function PostSettings({ board, seller, onSaved }: { board: ShippingBoard; seller: PostRequestInfo; onSaved: (settings: ShippingSettings) => void }) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const { settings, integrations } = board
  const [form, setForm] = useState<FormState>(() => toForm(settings))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(toForm(settings)), [form, settings])
  useLeaveGuard(dirty)

  const post = integrations.posta
  const connected = post.state === 'povezano'
  const senderReady = Boolean(settings.senderName && settings.senderPhone && settings.senderStreet && settings.senderNumber && settings.senderPostal && settings.senderCity)

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const fresh = await api<ShippingSettings>(`${BOARD_API}/podesavanja`, { method: 'PATCH', body: toInput(form) })
      setForm(toForm(fresh))
      setErrors({})
      onSaved(fresh)
      toast.success('Podešavanja slanja su sačuvana')
    } catch (err) {
      const found = fieldErrors(err)
      const mapped: Record<string, string> = {}
      Object.keys(found).forEach((key) => (mapped[FIELD_OF[key] || key] = found[key]))
      setErrors(mapped)
      toast.error('Nije sačuvano', errorMessage(err))
      const first = Object.keys(mapped)[0]
      if (first) window.requestAnimationFrame(() => document.getElementById(`slanje-${first}`)?.focus())
    } finally {
      setSaving(false)
    }
  }

  const input = (key: TextKey, label: string, options: { hint?: string; mode?: 'numeric' | 'decimal' | 'tel'; trailing?: string; placeholder?: string; className?: string } = {}) => (
    <Field label={label} htmlFor={`slanje-${key}`} hint={options.hint} error={errors[key]} className={options.className}>
      <TextInput
        id={`slanje-${key}`}
        value={form[key]}
        inputMode={options.mode}
        placeholder={options.placeholder}
        trailing={options.trailing}
        invalid={Boolean(errors[key])}
        autoComplete="off"
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  )

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="grid items-start gap-3 sm:gap-5 xl:grid-cols-2">
      <Panel title="Veza sa Poštom">
        <Status state={post} />
        <ul className="mt-4 space-y-1">
          <Step done={connected || post.state === 'greska'} title="Nalog za Poštin servis">
            Pošta ga otvara na pisani zahtev.{' '}
            <button type="button" onClick={() => setMailOpen(true)} className={`rounded font-bold text-leaf-700 underline underline-offset-4 hover:text-leaf-800 ${ADMIN.focus}`}>
              Pogledaj spreman zahtev
            </button>
          </Step>
          <Step done={senderReady} title="Podaci pošiljaoca">
            Naziv, telefon i adresa radnje, upisuju se na ovoj strani.
          </Step>
          <Step done={Boolean(settings.codAccount)} title="Račun za otkupninu">
            Na njega Pošta uplaćuje novac od kupaca.
          </Step>
          <Step done={connected} title="Probne pošiljke i odobrenje">
            Pošta pregleda tri probne adresnice, pa pušta nalog u rad.
          </Step>
        </ul>

        <fieldset className="mt-4">
          <legend className={ADMIN.label}>Kako paket dobija broj</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Choice checked={form.carrier === 'rucno'} onSelect={() => set('carrier', 'rucno')} title="Ručno" text="Radnica prepiše broj sa nalepnice." />
            <Choice
              checked={form.carrier === 'post_express'}
              disabled={!connected && settings.carrier !== 'post_express'}
              onSelect={() => set('carrier', 'post_express')}
              title="Preko Pošte"
              text={connected ? 'Broj i adresnica stižu sami.' : 'Moguće čim veza proradi.'}
            />
          </div>
          {board.missing.length && form.carrier === 'post_express' ? <p className={`mt-2 ${ADMIN.error}`}>Nedostaje: {board.missing.join(', ')}.</p> : null}
        </fieldset>
      </Panel>

      <Panel title="Pošiljalac" description="Štampa se na svakoj adresnici.">
        <div className="grid grid-cols-6 gap-3">
          {input('senderName', 'Naziv', { className: 'col-span-6' })}
          {input('senderContact', 'Kontakt osoba', { className: 'col-span-6 sm:col-span-3' })}
          {input('senderPhone', 'Telefon', { mode: 'tel', className: 'col-span-6 sm:col-span-3' })}
          {input('senderStreet', 'Ulica', { className: 'col-span-4' })}
          {input('senderNumber', 'Broj', { className: 'col-span-2' })}
          {input('senderPostal', 'Poštanski broj', { mode: 'numeric', className: 'col-span-3 sm:col-span-2' })}
          {input('senderCity', 'Mesto', { className: 'col-span-3 sm:col-span-4' })}
        </div>
        <div className="mt-4">
          <Toggle checked={form.courierPickup} onChange={(v) => set('courierPickup', v)} label="Kurir dolazi po pakete u radnju" description="Isključite ako pakete nosite u poštu." />
        </div>
      </Panel>

      <Panel title="Otkupnina i paket">
        <div className="grid grid-cols-2 gap-3">
          {input('codAccount', 'Račun za otkupninu', { placeholder: '160-123456-78', className: 'col-span-2 sm:col-span-1' })}
          {input('codDueDays', 'Kasni posle', { mode: 'numeric', trailing: 'dana', className: 'col-span-2 sm:col-span-1' })}
          {input('defaultWeight', 'Uobičajena masa', { mode: 'decimal', trailing: 'kg' })}
          {input('maxWeight', 'Najteži paket', { mode: 'decimal', trailing: 'kg' })}
          {input('contentText', 'Šta je u paketu')}
          {input('paymentCode', 'Šifra plaćanja', { mode: 'numeric' })}
        </div>
      </Panel>

      <Panel title="Kupac i vi">
        {input('trackingUrlTemplate', 'Link za praćenje paketa', {
          placeholder: 'https://…{broj}',
          hint: 'Umesto {broj} dolazi broj pošiljke. Kupac ga vidi na strani svoje porudžbine.',
        })}
        <div className="mt-4">
          <Toggle
            checked={form.notifyNewOrders}
            onChange={(v) => set('notifyNewOrders', v)}
            label="Obaveštenja o porudžbinama"
            description={
              integrations.obavestenja.state === 'povezano'
                ? `Poruke stižu. ${integrations.obavestenja.message || ''}`
                : `${integrations.obavestenja.message || 'Još nisu uključena.'} Uključuju se na strani „Moj nalog”, na svakom telefonu posebno.`
            }
          />
        </div>
      </Panel>

      <AnimatePresence>
        {dirty ? (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
            className="sticky bottom-[calc(4.75rem_+_env(safe-area-inset-bottom))] z-20 flex items-center gap-2 rounded-[24px] bg-white p-3 shadow-lift ring-1 ring-forest-900/[0.08] lg:bottom-4 xl:col-span-2"
          >
            <p className="min-w-0 flex-1 truncate pl-2 text-[15px] font-bold text-forest-900">Izmene nisu sačuvane</p>
            <Button variant="ghost" onClick={() => (setForm(toForm(settings)), setErrors({}))}>
              Poništi
            </Button>
            <Button type="submit" loading={saving}>
              Sačuvaj
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <RequestMail open={mailOpen} onClose={() => setMailOpen(false)} info={{ ...seller, codAccount: settings.codAccount || seller.codAccount }} />
    </form>
  )
}

function Status({ state }: { state: IntegrationState }) {
  const text = state.state === 'povezano' ? 'Povezano' : state.state === 'greska' ? 'Veza ne radi' : 'Nije povezano'
  const dot = state.state === 'povezano' ? 'bg-leaf-600' : state.state === 'greska' ? 'bg-rose-600' : 'bg-forest-900/25'
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-forest-900/[0.035] px-4 py-3">
      <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      <div className="min-w-0 leading-snug">
        <p className="text-[15px] font-bold text-forest-900">{text}</p>
        <p className="text-sm text-forest-900/65">
          {state.message || (state.state === 'povezano' ? 'Pošiljke se prijavljuju same.' : 'Do tada broj pošiljke upisuje radnica.')}
          {state.checkedAt && state.state !== 'nije_povezano' ? ` Provereno ${formatDateTime(state.checkedAt)}.` : ''}
        </p>
      </div>
    </div>
  )
}

function Step({ done, title, children }: { done: boolean; title: string; children: ReactNode }) {
  const Icon = done ? CheckCircle2 : Circle
  return (
    <li className="flex items-start gap-3 py-1.5">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${done ? 'text-leaf-700' : 'text-forest-900/30'}`} aria-hidden="true" />
      <div className="min-w-0 leading-snug">
        <p className="text-[15px] font-bold text-forest-900">
          {title}
          <span className="sr-only">{done ? ', završeno' : ', nije završeno'}</span>
        </p>
        <p className="text-sm text-forest-900/65">{children}</p>
      </div>
    </li>
  )
}

function Choice({ checked, disabled = false, onSelect, title, text }: { checked: boolean; disabled?: boolean; onSelect: () => void; title: string; text: string }) {
  return (
    <label
      className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-4 py-2.5 ring-inset transition focus-within:ring-2 focus-within:ring-leaf-600 ${
        checked ? 'bg-leaf-50 ring-2 ring-leaf-600' : 'ring-1 ring-forest-900/15'
      } ${disabled ? 'opacity-55' : 'cursor-pointer'}`}
    >
      <input type="radio" name="slanje-nacin" checked={checked} disabled={disabled} onChange={onSelect} className="h-5 w-5 shrink-0 accent-leaf-700" />
      <span className="min-w-0 leading-snug">
        <span className="block text-[15px] font-bold text-forest-900">{title}</span>
        <span className="block text-sm text-forest-900/65">{text}</span>
      </span>
    </label>
  )
}

/** Tekst zahteva za Poštu: vlasnik ga šalje sam, iz svoje pošte. */
function RequestMail({ open, onClose, info }: { open: boolean; onClose: () => void; info: PostRequestInfo }) {
  const toast = useToast()
  const mail = postRequestEmail(info)
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Za: ${mail.to}\nNaslov: ${mail.subject}\n\n${mail.body}`)
      toast.success('Tekst je kopiran')
    } catch {
      toast.error('Kopiranje nije uspelo', 'Označite tekst i kopirajte ga ručno.')
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Zahtev za Poštu"
      description="Šalje se sa vaše e-adrese. Prazna mesta popunite pre slanja."
      footer={
        <>
          <Button variant="secondary" onClick={() => void copy()} icon={<Copy className="h-4 w-4" aria-hidden="true" />} className="flex-1 sm:flex-none">
            Kopiraj
          </Button>
          <a href={`mailto:${mail.to}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`} className={buttonClasses('primary', 'md', 'flex-1 sm:flex-none')}>
            <Mail className="h-4 w-4" aria-hidden="true" />
            Otvori u pošti
          </a>
        </>
      }
    >
      <p className="text-sm text-forest-900/65">
        Za <span className="font-bold text-forest-900">{mail.to}</span>, naslov <span className="font-bold text-forest-900">{mail.subject}</span>
      </p>
      <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-forest-900/[0.035] p-4 text-[15px] leading-relaxed text-forest-900">{mail.body}</p>
    </Modal>
  )
}
