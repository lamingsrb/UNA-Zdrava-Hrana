'use client'

// Jedna stavka porudžbine u Pultu: ceo red je veliko polje za štikliranje „spakovano", ispod su
// podaci za kasu (naziv na kasi, šifra, barkod) i — dok se porudžbina pakuje — „Nema na stanju"
// i unos izmerene težine za artikle na meru.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, PackageX, Scale } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { formatQty, formatRsd } from '@/lib/shop/format'
import type { OrderItemView } from '@/lib/shop/types'
import { PULT_FOCUS, parseWeightKg, weightInputValue } from './shared'

export function OrderItemRow({
  item,
  editable,
  busy,
  onPick,
  onMissing,
  onWeight,
}: {
  item: OrderItemView
  /** stavke se menjaju samo dok je porudžbina nova ili u pripremi */
  editable: boolean
  busy: boolean
  onPick: (item: OrderItemView, picked: boolean) => void
  onMissing: (item: OrderItemView, missing: boolean) => void
  /** vraća false kada unos nije ispravan */
  onWeight: (item: OrderItemView, kg: number | null) => Promise<boolean>
}) {
  const reduce = useReducedMotion()
  const missing = item.status === 'nedostaje'
  const kg = item.unit === 'kg'
  const [weight, setWeight] = useState(weightInputValue(item.packedQuantity))
  const [weightError, setWeightError] = useState<string | null>(null)
  const [weightBusy, setWeightBusy] = useState(false)

  // nova vrednost sa servera (druga radnica, ponovno učitavanje) — polje prati bazu dok se ne kuca
  useEffect(() => {
    setWeight(weightInputValue(item.packedQuantity))
    setWeightError(null)
  }, [item.packedQuantity])

  async function commitWeight() {
    const raw = weight.trim()
    const current = item.packedQuantity
    if (!raw) {
      if (current === null) return
      setWeightBusy(true)
      await onWeight(item, null)
      setWeightBusy(false)
      return
    }
    const parsed = parseWeightKg(raw)
    if (parsed === null) {
      setWeightError('Upišite težinu u kg, npr. 0,35 ili 350 g.')
      return
    }
    // broj bez jedinice višestruko veći od poručenog je verovatno u gramima (vaga pokazuje g)
    if (!/[a-z]$/i.test(raw) && parsed >= 1 && parsed > item.quantity * 5) {
      setWeightError(
        `Poručeno je ${weightInputValue(item.quantity)} kg. Ako je na vagi ${raw} g, upišite „${raw} g“; ako je zaista ${raw} kg, upišite „${raw} kg“.`,
      )
      return
    }
    setWeightError(null)
    if (current !== null && Math.abs(current - parsed) < 0.0005) {
      setWeight(weightInputValue(parsed))
      return
    }
    setWeightBusy(true)
    const okSaved = await onWeight(item, parsed)
    setWeightBusy(false)
    if (!okSaved) setWeight(weightInputValue(item.packedQuantity))
  }

  function onWeightKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void commitWeight()
    } else if (event.key === 'Escape') {
      setWeight(weightInputValue(item.packedQuantity))
      setWeightError(null)
    }
  }

  const posLine = [
    item.posName && item.posName !== item.name ? `Na kasi: ${item.posName}` : 'Na kasi: isti naziv',
    `šifra ${item.sku}`,
  ].join(' · ')

  const pickDisabled = !editable || missing || busy
  const weightId = `tezina-${item.id}`

  return (
    <li
      className={`overflow-hidden rounded-3xl bg-white shadow-soft ring-1 transition ${
        missing ? 'ring-rose-200' : item.picked ? 'ring-2 ring-leaf-400' : 'ring-ink/[0.07]'
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={item.picked}
        aria-disabled={pickDisabled || undefined}
        data-testid={`pick-item-${item.id}`}
        onClick={() => {
          if (pickDisabled) return
          onPick(item, !item.picked)
        }}
        className={`flex w-full items-start gap-3 p-4 text-left transition sm:gap-4 sm:p-5 ${PULT_FOCUS} ${
          pickDisabled ? 'cursor-default' : 'active:bg-cream-50'
        } ${item.picked ? 'bg-leaf-50/60' : ''}`}
      >
        <span
          aria-hidden="true"
          className={`mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-2 ring-inset transition ${
            missing
              ? 'bg-rose-50 text-rose-500 ring-rose-200'
              : item.picked
                ? 'bg-leaf-600 text-white ring-leaf-600'
                : 'bg-white text-transparent ring-ink/20'
          }`}
        >
          {missing ? (
            <PackageX className="h-6 w-6" />
          ) : (
            <motion.span
              initial={false}
              animate={{ scale: item.picked ? 1 : 0.4, opacity: item.picked ? 1 : 0 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 28 }}
            >
              <Check className="h-7 w-7" strokeWidth={3} />
            </motion.span>
          )}
        </span>

        <ProductImage
          imageId={item.imageId}
          name={item.name}
          variant="t"
          compact
          className="relative hidden h-16 w-16 shrink-0 overflow-hidden rounded-2xl sm:block"
        />

        <span className="min-w-0 flex-1">
          <span
            className={`block text-lg font-semibold leading-snug sm:text-xl ${
              missing ? 'text-ink/45 line-through decoration-2' : 'text-ink'
            }`}
          >
            {item.name}
          </span>
          <span className="mt-1 block text-sm leading-snug text-ink/65">
            {posLine}
            {item.barcode ? <span className="block text-ink/50">barkod {item.barcode}</span> : null}
          </span>
          {missing ? (
            <span className="mt-2 inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-sm font-semibold text-rose-800">
              Nema na stanju — ne naplaćuje se
            </span>
          ) : null}
        </span>

        <span className="shrink-0 text-right">
          <span
            className={`block font-display text-2xl font-bold leading-none tabular-nums sm:text-[28px] ${
              missing ? 'text-ink/40 line-through' : 'text-ink'
            }`}
          >
            {formatQty(item.quantity, item.unit, { grams: true })}
          </span>
          <span className="mt-1.5 block text-sm tabular-nums text-ink/55">
            {formatRsd(item.unitPrice)}
            {kg ? ' / kg' : ''}
          </span>
          <span className={`mt-0.5 block text-base font-bold tabular-nums ${missing ? 'text-ink/40' : 'text-ink'}`}>
            {formatRsd(item.lineTotal)}
          </span>
        </span>
      </button>

      {editable || (kg && item.packedQuantity !== null) ? (
        <div className="flex flex-wrap items-end gap-3 border-t border-ink/[0.06] bg-cream-50/60 px-4 py-3 sm:px-5">
          {kg && !missing ? (
            <div className="min-w-0 flex-1 basis-56">
              <label htmlFor={weightId} className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink/80">
                <Scale className="h-4 w-4" aria-hidden="true" />
                Izmerena težina (kg)
              </label>
              {editable ? (
                <div className="flex items-center gap-2">
                  <input
                    id={weightId}
                    inputMode="decimal"
                    autoComplete="off"
                    enterKeyHint="done"
                    placeholder={`npr. ${weightInputValue(item.quantity)}`}
                    value={weight}
                    disabled={weightBusy}
                    onChange={(event) => {
                      setWeight(event.target.value)
                      if (weightError) setWeightError(null)
                    }}
                    onBlur={() => void commitWeight()}
                    onKeyDown={onWeightKey}
                    aria-invalid={weightError ? true : undefined}
                    aria-describedby={weightError ? `${weightId}-greska` : undefined}
                    className="block h-14 w-full max-w-[11rem] rounded-2xl bg-white px-4 text-lg tabular-nums text-ink ring-1 ring-inset ring-ink/15 transition placeholder:text-ink/35 focus:outline-none focus:ring-2 focus:ring-leaf-500 disabled:opacity-60"
                  />
                  <span className="text-sm text-ink/60" aria-live="polite">
                    {weightBusy
                      ? 'Čuvam…'
                      : item.packedQuantity !== null
                        ? `Naplaćuje se ${formatRsd(item.lineTotal)}`
                        : 'Još nije izmereno'}
                  </span>
                </div>
              ) : (
                <p id={weightId} className="text-lg font-semibold tabular-nums text-ink">
                  {formatQty(item.packedQuantity || 0, 'kg')}
                </p>
              )}
              {weightError ? (
                <p id={`${weightId}-greska`} role="alert" className="mt-1 text-sm font-semibold text-rose-700">
                  {weightError}
                </p>
              ) : null}
            </div>
          ) : null}

          {editable ? (
            <button
              type="button"
              onClick={() => onMissing(item, !missing)}
              disabled={busy}
              aria-pressed={missing}
              className={`ml-auto inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 text-sm font-bold transition disabled:opacity-50 ${PULT_FOCUS} ${
                missing
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50'
              }`}
            >
              <PackageX className="h-4 w-4" aria-hidden="true" />
              {missing ? 'Ipak ima — vrati' : 'Nema na stanju'}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
