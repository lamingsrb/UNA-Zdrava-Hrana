'use client'

// Mesto i poštanski broj. Kupac ukuca nekoliko slova i izabere mesto, a poštanski broj se upiše sam.
// Radi i obrnuto: pet cifara popunjava mesto. Ako predlozi ne stignu, oba polja se pišu ručno.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { apiGet } from '@/lib/shop/api-client'
import { FIELD_CONTROL, FieldError, FieldLabel, TextField, describedBy, fieldBox } from './fields'

interface Place {
  name: string
  postalCode: string
}

const PLACES_URL = '/api/prodavnica/mesta'

function plain(value: string): string {
  return value
    .toLowerCase()
    .replace(/[čć]/g, 'c')
    .replace(/š/g, 's')
    .replace(/ž/g, 'z')
    .replace(/đ/g, 'dj')
    .replace(/\s+/g, ' ')
    .trim()
}

export function PlaceField({
  city,
  postalCode,
  onCity,
  onPostalCode,
  cityId,
  postalId,
  cityError,
  postalError,
  optional,
}: {
  city: string
  postalCode: string
  onCity: (value: string) => void
  onPostalCode: (value: string) => void
  cityId: string
  postalId: string
  cityError?: string | null
  postalError?: string | null
  optional?: boolean
}) {
  const reduce = useReducedMotion()
  const [places, setPlaces] = useState<Place[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const request = useRef<AbortController | null>(null)
  const timer = useRef(0)
  const focused = useRef(false)
  const latest = useRef({ city, postalCode })
  latest.current = { city, postalCode }
  /** broj koji smo mi upisali; menja se zajedno sa mestom */
  const filled = useRef('')

  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      if (request.current) request.current.abort()
    },
    [],
  )

  function ask(text: string, use: (found: Place[]) => void, delay: number) {
    window.clearTimeout(timer.current)
    if (request.current) request.current.abort()
    if (text.trim().length < 2) {
      use([])
      return
    }
    timer.current = window.setTimeout(() => {
      const controller = new AbortController()
      request.current = controller
      apiGet<Place[]>(`${PLACES_URL}?q=${encodeURIComponent(text.trim())}`, controller.signal)
        .then((found) => {
          if (!controller.signal.aborted) use(found)
        })
        .catch(() => {
          // bez predloga: mesto i poštanski broj se upisuju ručno
        })
    }, delay)
  }

  function fillPostal(value: string) {
    filled.current = value
    onPostalCode(value)
  }

  /** Mesto je upisano do kraja bez izbora iz spiska: broj se upisuje samo kada je jedini moguć. */
  function matchPostal(found: Place[]) {
    if (latest.current.postalCode.trim()) return
    const same = found.filter((place) => plain(place.name) === plain(latest.current.city))
    if (same.length !== 1) return
    // Upisuje se odmah, pre nego što pregledač prebaci kursor u polje. Ako je kupac već u njemu, broj
    // ostaje označen: kucanje ga menja umesto da se nadoveže.
    flushSync(() => fillPostal(same[0].postalCode))
    const input = document.getElementById(postalId)
    if (input instanceof HTMLInputElement && document.activeElement === input) input.select()
  }

  /** Broj koji smo mi upisali označi se pri ulasku u polje, da ga kucanje zameni. */
  function enterPostal(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget
    if (!input.value || input.value !== filled.current) return
    window.requestAnimationFrame(() => {
      if (document.activeElement === input && input.value === filled.current) input.select()
    })
  }

  function typeCity(value: string) {
    onCity(value)
    setActive(-1)
    if (postalCode && postalCode === filled.current) fillPostal('')
    ask(
      value,
      (found) => {
        setPlaces(found)
        setOpen(focused.current && found.length > 0)
        if (!focused.current) matchPostal(found)
      },
      140,
    )
  }

  function pick(place: Place) {
    onCity(place.name)
    fillPostal(place.postalCode)
    setOpen(false)
    setActive(-1)
  }

  function leaveCity() {
    focused.current = false
    setOpen(false)
    matchPostal(places)
  }

  function typePostal(value: string) {
    onPostalCode(value)
    const digits = value.replace(/\s+/g, '')
    if (!city.trim() && /^\d{5}$/.test(digits)) {
      ask(
        digits,
        (found) => {
          if (found[0]) onCity(found[0].name)
        },
        0,
      )
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => (current + step + places.length) % places.length)
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault()
      pick(places[active])
    } else if (event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
    }
  }

  const listId = `${cityId}-predlozi`
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-start gap-2.5 sm:gap-3">
      <div className="relative min-w-0">
        <div className={fieldBox(cityError)}>
          <FieldLabel htmlFor={cityId} label="Mesto" optional={optional} />
          <input
            id={cityId}
            name="city"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
            aria-required={optional ? undefined : true}
            aria-invalid={cityError ? true : undefined}
            aria-describedby={describedBy(cityError ? `${cityId}-error` : null)}
            autoComplete="address-level2"
            autoCapitalize="words"
            spellCheck={false}
            maxLength={80}
            value={city}
            onChange={(event) => typeCity(event.target.value)}
            onKeyDown={onKeyDown}
            onFocus={() => {
              focused.current = true
            }}
            onBlur={leaveCity}
            className={FIELD_CONTROL}
          />
        </div>
        <AnimatePresence>
          {open ? (
            <motion.ul
              id={listId}
              role="listbox"
              aria-label="Predložena mesta"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.14 }}
              className="absolute left-0 top-full z-30 mt-1.5 max-h-72 w-[calc(100%+9rem)] max-w-[min(24rem,calc(100vw-4rem))] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-forest-900/10"
            >
              {places.map((place, index) => (
                <li
                  key={`${place.postalCode}-${place.name}`}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  // pre nego što polje izgubi fokus, da izbor ne propadne
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(place)}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl px-3 font-sans text-[15px] font-semibold text-forest-900 ${
                    index === active ? 'bg-leaf-100' : 'hover:bg-leaf-50'
                  }`}
                >
                  <span className="min-w-0 truncate">{place.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-forest-900/55">{place.postalCode}</span>
                </li>
              ))}
            </motion.ul>
          ) : null}
        </AnimatePresence>
        <FieldError id={`${cityId}-error`} message={cityError} />
      </div>
      <TextField
        id={postalId}
        name="postalCode"
        label="Poštanski broj"
        inputMode="numeric"
        autoComplete="postal-code"
        maxLength={6}
        placeholder="34000"
        value={postalCode}
        onChange={typePostal}
        onFocus={enterPostal}
        error={postalError}
        required={!optional}
      />
    </div>
  )
}
