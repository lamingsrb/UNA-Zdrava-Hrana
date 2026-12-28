'use client'

// Kad artikal ne može da se spakuje kako je poručen: nema ga, ima ga manje ili ide zamena.
import { ArrowLeftRight, ChevronRight, Loader2, Minus, PackageX, Phone, RotateCcw, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, useToast } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { errorMessage } from '@/lib/shop/api-client'
import { formatPhoneDisplay, formatQty, formatRsd, keepUnits } from '@/lib/shop/format'
import type { OrderItemView, StaffOrderDetail, StaffProduct, StockStatus } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { ProductSearch } from '../ProductSearch'
import { QuantityInput } from '../QuantityInput'
import { PULT_FOCUS, SUBSTITUTION_WISH, pultButton } from '../shared'

type Step = 'menu' | 'missing' | 'less' | 'replace'

const STOCK_OPTIONS: { value: StockStatus; label: string }[] = [
  { value: 'na_stanju', label: 'Ima' },
  { value: 'malo', label: 'Još malo' },
  { value: 'nema', label: 'Nema' },
]

function MenuRow({ icon: Icon, label, hint, danger, onClick }: { icon: LucideIcon; label: string; hint: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl px-2 text-left transition hover:bg-forest-900/[0.03] active:bg-forest-900/[0.06] ${PULT_FOCUS}`}
    >
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${danger ? 'bg-rose-100 text-rose-700' : 'bg-leaf-100 text-leaf-800'}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-snug text-forest-900">{label}</span>
        <span className="block text-[13px] leading-snug text-forest-900/60">{hint}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-forest-900/35" aria-hidden="true" />
    </button>
  )
}

export function ItemSheet({
  item,
  order,
  onClose,
  run,
}: {
  /** null = zatvoreno */
  item: OrderItemView | null
  order: StaffOrderDetail
  onClose: () => void
  run: (action: StaffOrderActionInput) => Promise<StaffOrderDetail | null>
}) {
  const toast = useToast()
  const [step, setStep] = useState<Step>('menu')
  const [markStock, setMarkStock] = useState(true)
  const [less, setLess] = useState(1)
  const [chosen, setChosen] = useState<StaffProduct | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const itemId = item ? item.id : null

  // svako otvaranje počinje od spiska radnji
  useEffect(() => {
    if (!itemId) return
    setStep('menu')
    setMarkStock(true)
    setLess(1)
    setChosen(null)
  }, [itemId])

  if (!item) return <Modal open={false} onClose={onClose} />
  const missing = item.status === 'nedostaje'

  async function send(actions: StaffOrderActionInput[], done: (order: StaffOrderDetail) => string) {
    if (busy) return
    setBusy(true)
    try {
      let fresh: StaffOrderDetail | null = null
      for (let i = 0; i < actions.length; i++) {
        fresh = await run(actions[i])
        if (!fresh) return
      }
      if (fresh) toast.success(done(fresh), `Novi iznos ${formatRsd(fresh.total)}`)
      onClose()
    } catch (err) {
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const id = item.id
  const stockAction: StaffOrderActionInput[] =
    markStock && item.productId !== null ? [{ action: 'item_stock', itemId: id, stockStatus: 'nema' }] : []

  function choose(product: StaffProduct) {
    setChosen(product)
    // ista količina kao poručena kad je i jedinica ista
    setQuantity(product.unit === item!.unit ? item!.quantity : product.unit === 'kom' ? 1 : product.minQty)
  }

  const title = step === 'menu' ? item.name : step === 'missing' ? 'Nema na stanju' : step === 'less' ? 'Ima manje od poručenog' : 'Zamena'
  const back =
    step === 'menu' ? null : (
      <button type="button" onClick={() => (chosen ? setChosen(null) : setStep('menu'))} className={pultButton('ghost', 'mr-auto px-3')} disabled={busy}>
        Nazad
      </button>
    )

  let footer = null
  if (step === 'missing') {
    footer = (
      <>
        {back}
        <button type="button" onClick={() => setStep('replace')} disabled={busy} className={pultButton('secondary')}>
          Zameni
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void send([{ action: 'item_missing', itemId: id, missing: true }, ...stockAction], () => 'Artikal je izostavljen')}
          className={pultButton('dangerSolid')}
        >
          {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Izostavi
        </button>
      </>
    )
  } else if (step === 'less') {
    footer = (
      <>
        {back}
        <button
          type="button"
          disabled={busy}
          onClick={() => void send([{ action: 'item_weight', itemId: id, packedQuantity: less }], () => `Pakuje se ${less} od ${item.quantity}`)}
          className={pultButton('primary')}
        >
          {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Pakuje se {formatQty(less, 'kom')}
        </button>
      </>
    )
  } else if (step === 'replace') {
    footer = chosen ? (
      <>
        {back}
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void send(
              [{ action: 'item_replace', itemId: id, productId: chosen.id, quantity }, ...stockAction],
              () => `Umesto toga ide ${chosen.name}`,
            )
          }
          className={pultButton('primary')}
        >
          {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Zameni · {formatRsd(Math.round(chosen.price * quantity))}
        </button>
      </>
    ) : (
      back
    )
  }

  return (
    <Modal
      open
      onClose={() => (busy ? undefined : onClose())}
      title={title}
      description={step === 'menu' ? `Poručeno ${formatQty(item.quantity, item.unit)}, ${formatRsd(item.unitPrice)}${item.unit === 'kg' ? ' za kg' : ' po komadu'}` : undefined}
      footer={footer || undefined}
    >
      {step === 'menu' ? (
        <div className="space-y-1">
          {missing ? (
            <MenuRow
              icon={RotateCcw}
              label="Ipak ima, vrati u porudžbinu"
              hint="Ako je dodata zamena, ona se skida."
              onClick={() => void send([{ action: 'item_missing', itemId: id, missing: false }], () => 'Artikal je vraćen')}
            />
          ) : (
            <>
              <MenuRow icon={PackageX} danger label="Nema na stanju" hint="Ne pakuje se i ne naplaćuje." onClick={() => setStep('missing')} />
              {item.unit === 'kom' && item.quantity > 1 ? (
                <MenuRow
                  icon={Minus}
                  label="Ima manje komada"
                  hint={`Poručeno je ${item.quantity}, naplaćuje se koliko spakujete.`}
                  onClick={() => {
                    setLess(item.packedQuantity !== null ? item.packedQuantity : item.quantity - 1)
                    setStep('less')
                  }}
                />
              ) : null}
            </>
          )}
          <MenuRow icon={ArrowLeftRight} label="Zameni drugim artiklom" hint="Kupac plaća cenu zamene." onClick={() => setStep('replace')} />
          {item.productId !== null ? (
            <div className="flex items-center justify-between gap-3 border-t border-forest-900/[0.07] px-2 pt-4">
              <span className="text-[15px] font-bold text-forest-900">U prodavnici</span>
              <span className="flex gap-1.5">
                {STOCK_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void send([{ action: 'item_stock', itemId: id, stockStatus: option.value }], () => `U prodavnici: ${option.label.toLowerCase()}`)
                    }
                    className={`h-10 rounded-xl px-3 text-sm font-bold text-forest-900 ring-1 ring-inset ring-forest-900/15 transition hover:bg-forest-900/[0.04] active:scale-95 ${PULT_FOCUS}`}
                  >
                    {option.label}
                  </button>
                ))}
              </span>
            </div>
          ) : null}
        </div>
      ) : step === 'missing' ? (
        <div className="space-y-4">
          <p className="rounded-2xl bg-honey-100 px-4 py-3 text-[15px] font-semibold leading-snug text-honey-900">{SUBSTITUTION_WISH[order.substitution]}</p>
          {order.substitution === 'pozovi' ? (
            <a href={`tel:${order.phone}`} className={pultButton('soft', 'w-full')}>
              <Phone className="h-5 w-5" aria-hidden="true" />
              Pozovi {formatPhoneDisplay(order.phone)}
            </a>
          ) : null}
          {item.productId !== null ? (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px] font-semibold leading-snug text-forest-900">
              <input
                type="checkbox"
                checked={markStock}
                onChange={(event) => setMarkStock(event.target.checked)}
                className="h-6 w-6 shrink-0 rounded-md accent-leaf-700"
              />
              I u prodavnici upiši da ga nema, da ga niko ne poruči
            </label>
          ) : null}
        </div>
      ) : step === 'less' ? (
        <div className="flex items-center justify-between gap-4 py-2">
          <span className="text-[15px] font-semibold text-forest-900">Koliko komada pakujete?</span>
          <QuantityInput id="manje-komada" unit="kom" value={less} max={Math.max(1, item.quantity - 1)} onChange={setLess} label="Broj komada" />
        </div>
      ) : chosen ? (
        <div className="flex items-center gap-4 py-2">
          <ProductImage
            imageId={chosen.imageId}
            name={chosen.name}
            unit={chosen.unit}
            brand={chosen.brand}
            tone={chosen.categoryTone}
            icon={chosen.categoryIcon}
            variant="t"
            compact
            className="h-16 w-16 shrink-0 rounded-2xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold leading-snug text-forest-900">{keepUnits(chosen.name)}</p>
            <p className="text-sm text-forest-900/60">
              {formatRsd(chosen.price)}
              {chosen.unit === 'kg' ? ' za kg' : ' po komadu'}
            </p>
          </div>
          <QuantityInput id="kolicina-zamene" unit={chosen.unit} value={quantity} reference={item.quantity} onChange={setQuantity} label="Količina zamene" />
        </div>
      ) : (
        <div className="min-h-[52vh] sm:min-h-[380px]">
          <ProductSearch similarTo={item.productId} onPick={choose} autoFocus={false} inputId="zamena-artikal" />
        </div>
      )}
    </Modal>
  )
}
