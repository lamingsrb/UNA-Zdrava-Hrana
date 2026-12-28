'use client'

// Jedna stavka porudžbine: dodir na red znači „spakovano", roba na meru ima polje za vagu, a sve
// ostalo (nema, zamena, manje komada) je iza dugmeta sa tri tačke.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, MoreHorizontal, PackageX, Scale } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { formatQty, formatRsd, formatTillStock, keepUnits } from '@/lib/shop/format'
import type { OrderItemView } from '@/lib/shop/types'
import { PULT_FOCUS, parseWeightKg, weightInputValue } from '../shared'

export function OrderItemRow({
  item,
  replaces,
  editable,
  busy,
  onPick,
  onWeight,
  onMore,
}: {
  item: OrderItemView
  /** naziv artikla umesto kog je ovaj dodat */
  replaces: string | null
  /** stavke se menjaju samo dok je porudžbina nova ili u pripremi */
  editable: boolean
  busy: boolean
  onPick: (item: OrderItemView, picked: boolean) => void
  /** vraća false kada težina nije sačuvana */
  onWeight: (item: OrderItemView, kg: number | null) => Promise<boolean>
  onMore: (item: OrderItemView) => void
}) {
  const reduce = useReducedMotion()
  const missing = item.status === 'nedostaje'
  const kg = item.unit === 'kg'
  const weighed = kg && item.packedQuantity !== null
  const [weight, setWeight] = useState(weightInputValue(item.packedQuantity))
  const [weightError, setWeightError] = useState<string | null>(null)
  const [weightBusy, setWeightBusy] = useState(false)
  const weightRef = useRef<HTMLInputElement>(null)

  // nova vrednost sa servera (druga radnica, ponovno učitavanje): polje prati bazu
  useEffect(() => {
    setWeight(weightInputValue(item.packedQuantity))
    setWeightError(null)
  }, [item.packedQuantity])

  async function commitWeight() {
    const raw = weight.trim()
    const current = item.packedQuantity
    if (!raw && current === null) return
    const parsed = raw ? parseWeightKg(raw, item.quantity) : null
    if (raw && parsed === null) {
      setWeightError('Upišite težinu, npr. 0,35 ili 350 g.')
      return
    }
    setWeightError(null)
    if (parsed !== null && current !== null && Math.abs(current - parsed) < 0.0005) {
      setWeight(weightInputValue(parsed))
      return
    }
    setWeightBusy(true)
    const saved = await onWeight(item, parsed)
    setWeightBusy(false)
    if (!saved) setWeight(weightInputValue(item.packedQuantity))
  }

  function onWeightKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      setWeight(weightInputValue(item.packedQuantity))
      setWeightError(null)
    }
  }

  function toggle() {
    if (!editable || missing || busy) return
    onPick(item, !item.picked)
    // roba na meru nije gotova dok se ne upiše težina
    if (kg && !item.picked && item.packedQuantity === null && weightRef.current) weightRef.current.focus()
  }

  const pickDisabled = !editable || missing || busy
  const weightId = `tezina-${item.id}`
  const partial = !kg && item.packedQuantity !== null && item.packedQuantity !== item.quantity
  const posName = item.posName && item.posName !== item.name ? item.posName : null
  const tillStock = editable && !missing && !item.picked ? formatTillStock(item.posStock, item.unit) : null
  const tillShort = tillStock !== null && item.posStock !== null && item.posStock < item.quantity

  return (
    <li className={`rounded-[22px] ring-1 transition-colors ${missing ? 'bg-rose-50/60 ring-rose-200' : item.picked ? 'bg-leaf-50 ring-leaf-300' : 'bg-white ring-forest-900/[0.07]'}`}>
      <div className="flex items-stretch">
        <button
          type="button"
          role="checkbox"
          aria-checked={item.picked}
          aria-disabled={pickDisabled || undefined}
          data-testid={`pick-item-${item.id}`}
          onClick={toggle}
          className={`flex min-w-0 flex-1 items-center gap-3 rounded-[22px] py-3 pl-3 pr-1 text-left ${PULT_FOCUS} ${pickDisabled ? 'cursor-default' : 'active:opacity-80'}`}
        >
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2 ring-inset transition-colors ${
              missing ? 'bg-rose-100 text-rose-600 ring-rose-200' : item.picked ? 'bg-leaf-700 text-white ring-leaf-700' : 'bg-white ring-forest-900/20'
            }`}
          >
            {missing ? (
              <PackageX className="h-5 w-5" />
            ) : (
              <motion.span
                initial={false}
                animate={{ scale: item.picked ? 1 : 0.3, opacity: item.picked ? 1 : 0 }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 26 }}
              >
                <Check className="h-5 w-5" strokeWidth={3} />
              </motion.span>
            )}
          </span>
          <ProductImage
            imageId={item.imageId}
            name={item.name}
            unit={item.unit}
            tone={item.categoryTone}
            icon={item.categoryIcon}
            variant="t"
            compact
            className={`h-12 w-12 shrink-0 rounded-xl ${missing ? 'opacity-50' : ''}`}
          />
          <span className="min-w-0 flex-1">
            <span className={`line-clamp-2 text-[15.5px] font-bold leading-snug ${missing ? 'text-forest-900/50 line-through' : 'text-forest-900'}`}>
              {keepUnits(item.name)}
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-forest-900/60">
              šifra <span className="font-bold tabular-nums text-forest-900/80">{item.sku}</span>
              {posName ? <> · na kasi {posName}</> : null}
              {tillStock ? <span className={tillShort ? 'font-bold text-honey-900' : ''}> · {tillStock}</span> : null}
            </span>
            {replaces ? <span className="mt-0.5 block text-[13px] font-semibold text-sky-800">umesto: {replaces}</span> : null}
            {missing ? <span className="mt-0.5 block text-[13px] font-bold text-rose-700">Nema, ne naplaćuje se</span> : null}
          </span>
          <span className="shrink-0 text-right">
            <span className={`block text-lg font-extrabold leading-tight tabular-nums ${missing ? 'text-forest-900/40 line-through' : 'text-forest-900'}`}>
              {partial ? `${item.packedQuantity} od ${item.quantity}` : formatQty(item.quantity, item.unit, { grams: true })}
            </span>
            <span className={`block text-[13px] font-semibold tabular-nums ${missing ? 'text-forest-900/40' : 'text-forest-900/65'}`}>
              {missing ? '0 RSD' : formatRsd(item.lineTotal)}
            </span>
          </span>
        </button>
        {editable ? (
          <button
            type="button"
            onClick={() => onMore(item)}
            disabled={busy}
            aria-label={`Još za ${item.name}`}
            className={`flex w-11 shrink-0 items-center justify-center rounded-[22px] text-forest-900/50 transition hover:text-forest-900 active:scale-90 disabled:opacity-40 ${PULT_FOCUS}`}
          >
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <span className="w-3 shrink-0" />
        )}
      </div>

      {kg && !missing && (editable || weighed) ? (
        <div className="flex items-center gap-3 pb-3 pl-[60px] pr-3">
          <label htmlFor={weightId} className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-forest-900/75">
            <Scale className="h-4 w-4" aria-hidden="true" />
            Vaga
          </label>
          {editable ? (
            <div className="relative w-28 shrink-0">
              <input
                ref={weightRef}
                id={weightId}
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="done"
                placeholder={weightInputValue(item.quantity)}
                value={weight}
                disabled={weightBusy}
                onChange={(event) => {
                  setWeight(event.target.value)
                  if (weightError) setWeightError(null)
                }}
                onBlur={() => void commitWeight()}
                onKeyDown={onWeightKey}
                aria-invalid={weightError ? true : undefined}
                aria-describedby={`${weightId}-opis`}
                className={`h-11 w-full rounded-xl bg-white pl-3 pr-9 text-base font-bold tabular-nums text-forest-900 ring-1 ring-inset transition placeholder:font-medium placeholder:text-forest-900/30 focus:outline-none focus:ring-2 focus:ring-leaf-600 disabled:opacity-60 ${
                  weightError ? 'ring-rose-500' : weighed ? 'ring-leaf-400' : 'ring-honey-400'
                }`}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-semibold text-forest-900/50">
                kg
              </span>
            </div>
          ) : (
            <span id={weightId} className="text-base font-bold tabular-nums text-forest-900">
              {formatQty(item.packedQuantity || 0, 'kg')}
            </span>
          )}
          <span
            id={`${weightId}-opis`}
            aria-live="polite"
            className={`min-w-0 text-[13px] font-semibold leading-snug ${weightError ? 'text-rose-700' : weighed ? 'text-leaf-800' : 'text-honey-800'}`}
          >
            {weightError || (weightBusy ? 'Čuvam…' : weighed ? `${formatRsd(item.unitPrice)} za kg` : 'Upišite izmereno')}
          </span>
        </div>
      ) : null}
    </li>
  )
}
