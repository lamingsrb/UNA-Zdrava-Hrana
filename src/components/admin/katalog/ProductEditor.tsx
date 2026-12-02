'use client'

// Izmena i dodavanje proizvoda u Kontrolnoj tabli: osnovno, cena i količina, prikaz u prodavnici,
// podaci sa kase, fotografija i adresa (slug). Server proverava sva pravila; ovde su ista pravila
// samo radi brze poruke. Izmena šalje samo promenjena polja uz vreme poslednje izmene (bez gaženja
// tuđe izmene), a nesačuvane izmene se ne gube slučajnim zatvaranjem stranice.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Camera, ExternalLink, ImageOff, Loader2, RefreshCw, Save, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import {
  ADMIN,
  AdminPageHeader,
  Button,
  Field,
  Panel,
  SegmentedControl,
  Select,
  TextArea,
  TextInput,
  Toggle,
  buttonClasses,
  useConfirm,
  useLeaveGuard,
  useToast,
} from '@/components/admin/ui'
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload, errorMessage, fieldErrors, isShopApiError } from '@/lib/shop/api-client'
import { formatDateTime, formatRsd } from '@/lib/shop/format'
import { slugify } from '@/lib/shop/search'
import { PRODUCT_TAGS, TAG_LABELS, type ProductTag } from '@/lib/shop/tags'
import type { StockStatus, Unit } from '@/lib/shop/types'
import { productImageUrl, productUrl } from '@/lib/shop/urls'
import { ProductThumb } from './ProductThumb'
import { photoFormData } from './image-resize'
import {
  NEW_PRODUCT_PATH,
  PRODUCTS_API,
  PRODUCTS_PATH,
  PRODUCT_LIMITS,
  QUANTITY_INPUT,
  QUICK_PHOTO_PATH,
  STOCK_LABELS,
  STOCK_STATUSES,
  UNIT_LABELS,
  defaultQuantities,
  formatDecimalInput,
  parseDecimalInput,
  productApiPath,
  productEditPath,
  productImageApiPath,
  type AdminCategory,
  type AdminProduct,
  type ProductImageResult,
  type ProductPayload,
} from './shared'

interface FormState {
  name: string
  slug: string
  /** vlasnik je sam menjao adresu — više je ne pravimo iz naziva */
  slugTouched: boolean
  brand: string
  categoryId: string
  recommendationCategoryId: string
  description: string
  tags: ProductTag[]
  price: string
  compareAtPrice: string
  promotionPrice: string
  unit: Unit
  qtyStep: string
  minQty: string
  maxPerOrder: string
  active: boolean
  featured: boolean
  pickupOnly: boolean
  stockStatus: StockStatus
  sku: string
  barcode: string
  posName: string
}

type Errors = Partial<Record<keyof ProductPayload | 'form', string>>

function toForm(product: AdminProduct | null): FormState {
  if (!product) {
    const q = defaultQuantities('kom', null)
    return {
      name: '',
      slug: '',
      slugTouched: false,
      brand: '',
      categoryId: '',
      recommendationCategoryId: '',
      description: '',
      tags: [],
      price: '',
      compareAtPrice: '',
      promotionPrice: '',
      unit: 'kom',
      qtyStep: formatDecimalInput(q.qtyStep, 3),
      minQty: formatDecimalInput(q.minQty, 3),
      maxPerOrder: formatDecimalInput(q.maxPerOrder, 3),
      active: true,
      featured: false,
      pickupOnly: false,
      stockStatus: 'na_stanju',
      sku: '',
      barcode: '',
      posName: '',
    }
  }
  return {
    name: product.name,
    slug: product.slug,
    slugTouched: true,
    brand: product.brand || '',
    categoryId: product.categoryId === null ? '' : String(product.categoryId),
    recommendationCategoryId: product.recommendationCategoryId === null ? '' : String(product.recommendationCategoryId),
    description: product.description || '',
    tags: product.tags.slice(),
    price: formatDecimalInput(product.price),
    compareAtPrice: formatDecimalInput(product.compareAtPrice),
    promotionPrice: formatDecimalInput(product.promotionPrice),
    unit: product.unit,
    qtyStep: formatDecimalInput(product.qtyStep, 3),
    minQty: formatDecimalInput(product.minQty, 3),
    maxPerOrder: formatDecimalInput(product.maxPerOrder, 3),
    active: product.active,
    featured: product.featured,
    pickupOnly: product.pickupOnly,
    stockStatus: product.stockStatus,
    sku: product.sku,
    barcode: product.barcode || '',
    posName: product.posName || '',
  }
}

function payloadOf(product: AdminProduct): ProductPayload {
  return {
    name: product.name,
    slug: product.slug,
    brand: product.brand,
    categoryId: product.categoryId,
    recommendationCategoryId: product.recommendationCategoryId,
    description: product.description,
    tags: product.tags.slice(),
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    promotionPrice: product.promotionPrice,
    unit: product.unit,
    qtyStep: product.qtyStep,
    minQty: product.minQty,
    maxPerOrder: product.maxPerOrder,
    active: product.active,
    featured: product.featured,
    pickupOnly: product.pickupOnly,
    stockStatus: product.stockStatus,
    sku: product.sku,
    barcode: product.barcode,
    posName: product.posName,
  }
}

function isWhole(value: number): boolean {
  return Math.abs(value - Math.round(value)) < 1e-9
}

function text(value: string): string | null {
  const clean = value.trim()
  return clean ? clean : null
}

/** Forma -> telo zahteva; greške po poljima kada nešto nije ispravno. */
function buildPayload(form: FormState): { payload: ProductPayload | null; errors: Errors } {
  const errors: Errors = {}
  const name = form.name.trim()
  if (name.length < PRODUCT_LIMITS.nameMin) errors.name = 'Naziv mora imati bar 2 znaka.'

  const price = parseDecimalInput(form.price)
  if (price === null || price <= 0) errors.price = 'Unesite cenu veću od nule.'
  let compareAtPrice: number | null = null
  if (form.compareAtPrice.trim()) {
    compareAtPrice = parseDecimalInput(form.compareAtPrice)
    if (compareAtPrice === null || compareAtPrice <= 0) errors.compareAtPrice = 'Unesite staru cenu kao broj.'
    else if (price !== null && compareAtPrice <= price) errors.compareAtPrice = 'Stara cena mora biti veća od trenutne cene.'
  }

  const promotionPrice = form.promotionPrice.trim() ? parseDecimalInput(form.promotionPrice) : null
  if (form.promotionPrice.trim() && (promotionPrice === null || promotionPrice <= 0)) {
    errors.promotionPrice = 'Unesite akcijsku cenu veću od nule.'
  }

  // količine: tačka je uvek decimalni zarez („0.500" kg nije 500 kg)
  const qtyStep = parseDecimalInput(form.qtyStep, QUANTITY_INPUT)
  const minQty = parseDecimalInput(form.minQty, QUANTITY_INPUT)
  const maxPerOrder = parseDecimalInput(form.maxPerOrder, QUANTITY_INPUT)
  if (qtyStep === null || qtyStep <= 0) errors.qtyStep = 'Unesite korak veći od nule.'
  if (minQty === null || minQty <= 0) errors.minQty = 'Unesite najmanju količinu veću od nule.'
  if (maxPerOrder === null || maxPerOrder <= 0) errors.maxPerOrder = 'Unesite najveću količinu veću od nule.'
  if (form.unit === 'kom') {
    if (qtyStep !== null && !isWhole(qtyStep)) errors.qtyStep = 'Za prodaju na komad korak mora biti ceo broj.'
    if (minQty !== null && !isWhole(minQty)) errors.minQty = 'Za prodaju na komad unesite ceo broj.'
    if (maxPerOrder !== null && !isWhole(maxPerOrder)) errors.maxPerOrder = 'Za prodaju na komad unesite ceo broj.'
  }
  if (minQty !== null && maxPerOrder !== null && maxPerOrder < minQty && !errors.maxPerOrder) {
    errors.maxPerOrder = 'Najveća količina ne može biti manja od najmanje.'
  }

  const sku = form.sku.trim()
  if (!sku) errors.sku = 'Unesite šifru artikla.'

  const slug = form.slug.trim() ? slugify(form.slug, PRODUCT_LIMITS.slugMax) : ''
  if (form.slug.trim() && slug.length < PRODUCT_LIMITS.slugMin) errors.slug = 'Adresa mora imati bar 2 slova ili cifre.'

  if (Object.keys(errors).length > 0) return { payload: null, errors }
  return {
    payload: {
      name,
      slug,
      brand: text(form.brand),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      recommendationCategoryId: form.recommendationCategoryId ? Number(form.recommendationCategoryId) : null,
      description: text(form.description),
      tags: PRODUCT_TAGS.filter((t) => form.tags.indexOf(t) !== -1),
      price: price as number,
      compareAtPrice,
      promotionPrice,
      unit: form.unit,
      qtyStep: qtyStep as number,
      minQty: minQty as number,
      maxPerOrder: maxPerOrder as number,
      active: form.active,
      featured: form.featured,
      pickupOnly: form.pickupOnly,
      stockStatus: form.stockStatus,
      sku,
      barcode: text(form.barcode),
      posName: text(form.posName),
    },
    errors,
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i])
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9
  return a === b
}

const PAYLOAD_KEYS: Array<keyof ProductPayload> = [
  'name',
  'slug',
  'brand',
  'categoryId',
  'recommendationCategoryId',
  'description',
  'tags',
  'price',
  'compareAtPrice',
  'promotionPrice',
  'unit',
  'qtyStep',
  'minQty',
  'maxPerOrder',
  'active',
  'featured',
  'pickupOnly',
  'stockStatus',
  'sku',
  'barcode',
  'posName',
]

function diffPayload(before: ProductPayload, after: ProductPayload): Partial<ProductPayload> {
  const patch: Partial<ProductPayload> = {}
  const target = patch as Record<string, unknown>
  PAYLOAD_KEYS.forEach((key) => {
    if (!sameValue(before[key], after[key])) target[key] = after[key]
  })
  return patch
}

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <Panel id={id} title={title} description={description}>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </Panel>
  )
}

export function ProductEditor({
  product: initialProduct,
  categories,
}: {
  /** null = novi proizvod */
  product: AdminProduct | null
  categories: AdminCategory[]
}) {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const reduce = useReducedMotion()
  const creating = initialProduct === null

  const [product, setProduct] = useState<AdminProduct | null>(initialProduct)
  const [form, setForm] = useState<FormState>(() => toForm(initialProduct))
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [stale, setStale] = useState(false)
  const [photoBusy, setPhotoBusy] = useState<'upload' | 'remove' | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const leavingRef = useRef(false)

  const built = useMemo(() => buildPayload(form), [form])
  const patch = useMemo(() => {
    if (!product || !built.payload) return null
    return diffPayload(payloadOf(product), built.payload)
  }, [product, built])

  const dirty = creating
    ? form.name.trim() !== '' || form.price.trim() !== '' || form.sku.trim() !== ''
    : built.payload
      ? Object.keys(patch || {}).length > 0
      : true

  // zaštita od gubitka nesačuvanih izmena: zatvaranje kartice, osvežavanje i klik na link u aplikaciji
  useLeaveGuard(dirty, leavingRef)

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value }
      if (key === 'name' && !current.slugTouched) next.slug = slugify(String(value), PRODUCT_LIMITS.slugMax)
      return next
    })
    if (errors[key as keyof Errors]) setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function changeUnit(unit: Unit) {
    if (unit === form.unit) return
    const q = defaultQuantities(unit, parseDecimalInput(form.price))
    setForm((current) => ({
      ...current,
      unit,
      qtyStep: formatDecimalInput(q.qtyStep, 3),
      minQty: formatDecimalInput(q.minQty, 3),
      maxPerOrder: formatDecimalInput(q.maxPerOrder, 3),
    }))
    setErrors((current) => ({ ...current, qtyStep: undefined, minQty: undefined, maxPerOrder: undefined }))
  }

  function toggleTag(tag: ProductTag) {
    setForm((current) => ({
      ...current,
      tags: current.tags.indexOf(tag) !== -1 ? current.tags.filter((t) => t !== tag) : current.tags.concat([tag]),
    }))
  }

  async function reloadLatest() {
    if (!product) return
    try {
      const fresh = await apiGet<AdminProduct>(productApiPath(product.id))
      setProduct(fresh)
      setForm(toForm(fresh))
      setErrors({})
      setStale(false)
      toast.info('Učitana je najnovija verzija proizvoda')
    } catch (err) {
      toast.error('Proizvod nije učitan', errorMessage(err))
    }
  }

  async function submit(event?: FormEvent) {
    if (event) event.preventDefault()
    if (saving) return
    if (!built.payload) {
      setErrors(built.errors)
      toast.error('Proverite označena polja')
      return
    }
    setSaving(true)
    setErrors({})
    try {
      if (creating) {
        const created = await apiPost<AdminProduct>(PRODUCTS_API, built.payload)
        leavingRef.current = true
        toast.success('Proizvod je dodat', created.name)
        router.replace(productEditPath(created.id))
        router.refresh()
        return
      }
      if (!product || !patch || Object.keys(patch).length === 0) return
      const saved = await apiPatch<AdminProduct>(productApiPath(product.id), {
        ...patch,
        expectedUpdatedAt: product.updatedAt,
      })
      setProduct(saved)
      setForm(toForm(saved))
      toast.success('Izmene su sačuvane', saved.name)
    } catch (err) {
      const fields = fieldErrors(err)
      if (isShopApiError(err) && err.code === 'CONFLICT' && (err.details as { reason?: string } | undefined)?.reason === 'stale') {
        setStale(true)
      }
      const next: Errors = {}
      Object.keys(fields).forEach((key) => {
        ;(next as Record<string, string>)[key] = fields[key]
      })
      next.form = errorMessage(err)
      setErrors(next)
      toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file || !product) return
    setPhotoError(null)
    setPhotoBusy('upload')
    try {
      const formData = await photoFormData(file)
      const result = await apiUpload<ProductImageResult>(productImageApiPath(product.id), formData)
      setProduct((current) => (current ? { ...current, imageId: result.imageId, updatedAt: result.updatedAt } : current))
      toast.success('Fotografija je sačuvana')
    } catch (err) {
      setPhotoError(errorMessage(err))
    } finally {
      setPhotoBusy(null)
    }
  }

  async function removePhoto() {
    if (!product || !product.imageId) return
    const yes = await confirm({
      title: 'Ukloniti fotografiju?',
      description: 'Proizvod će u prodavnici imati ilustraciju kategorije dok ne dodate novu fotografiju.',
      confirmLabel: 'Ukloni',
      cancelLabel: 'Odustani',
      tone: 'danger',
    })
    if (!yes) return
    setPhotoError(null)
    setPhotoBusy('remove')
    try {
      const result = await apiDelete<ProductImageResult>(productImageApiPath(product.id))
      setProduct((current) => (current ? { ...current, imageId: result.imageId, updatedAt: result.updatedAt } : current))
      toast.success('Fotografija je uklonjena')
    } catch (err) {
      setPhotoError(errorMessage(err))
    } finally {
      setPhotoBusy(null)
    }
  }

  const unitOptions = [
    { value: 'kom' as Unit, label: UNIT_LABELS.kom },
    { value: 'kg' as Unit, label: UNIT_LABELS.kg },
  ]
  const kg = form.unit === 'kg'
  const priceValue = parseDecimalInput(form.price)
  const imported = !creating && !!(product && product.posName)
  const title = creating ? 'Novi proizvod' : (product && product.name) || 'Proizvod'
  const changedCount = creating ? 0 : Object.keys(patch || {}).length

  return (
    <>
      <AdminPageHeader
        eyebrow="Katalog"
        title={title}
        description={
          creating
            ? 'Popunite osnovne podatke — fotografiju dodajete posle čuvanja.'
            : product
              ? `Šifra ${product.sku} · poslednja izmena ${formatDateTime(product.updatedAt)}`
              : undefined
        }
        backHref={PRODUCTS_PATH}
        backLabel="Proizvodi"
        actions={
          !creating && product ? (
            <>
              {product.active ? (
                <a
                  href={productUrl(product.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses('secondary', 'md', 'min-h-11')}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Pogledaj u prodavnici
                </a>
              ) : null}
              <Link href={NEW_PRODUCT_PATH} className={buttonClasses('ghost', 'md', 'min-h-11')}>
                Novi proizvod
              </Link>
            </>
          ) : null
        }
      />

      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
        <AnimatePresence>
          {stale ? (
            <motion.div
              initial={reduce ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="flex flex-col gap-3 rounded-2xl bg-honey-400/10 p-4 text-sm text-honey-100 ring-1 ring-inset ring-honey-400/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>Proizvod je u međuvremenu izmenjen na drugom mestu. Učitajte najnoviju verziju pa ponovite izmenu.</span>
              <Button variant="honey" size="sm" onClick={() => void reloadLatest()} icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}>
                Učitaj najnovije
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
          <div className="min-w-0 space-y-5">
            <Section id="osnovno" title="Osnovno">
              <Field label="Naziv" htmlFor="p-name" required error={errors.name} className="sm:col-span-2">
                <TextInput
                  id="p-name"
                  value={form.name}
                  maxLength={PRODUCT_LIMITS.nameMax}
                  onChange={(e) => update('name', e.target.value)}
                  invalid={!!errors.name}
                  autoFocus={creating}
                />
              </Field>
              <Field label="Brend" htmlFor="p-brand" hint="Proizvođač, npr. Nutrimax" error={errors.brand}>
                <TextInput
                  id="p-brand"
                  value={form.brand}
                  maxLength={PRODUCT_LIMITS.brandMax}
                  onChange={(e) => update('brand', e.target.value)}
                />
              </Field>
              <Field label="Kategorija" htmlFor="p-category" error={errors.categoryId}>
                <Select id="p-category" value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)}>
                  <option value="">Bez kategorije</option>
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                      {c.active ? '' : ' (skrivena)'}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Opis"
                htmlFor="p-description"
                error={errors.description}
                aside={`${form.description.length}/${PRODUCT_LIMITS.descriptionMax}`}
                className="sm:col-span-2"
              >
                <TextArea
                  id="p-description"
                  rows={5}
                  value={form.description}
                  maxLength={PRODUCT_LIMITS.descriptionMax}
                  onChange={(e) => update('description', e.target.value)}
                  placeholder="Kratko i tačno: šta je proizvod, pakovanje, kako se koristi."
                />
              </Field>
              <fieldset className="sm:col-span-2">
                <legend className={ADMIN.label}>Oznake</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PRODUCT_TAGS.map((tag) => {
                    const on = form.tags.indexOf(tag) !== -1
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleTag(tag)}
                        className={`min-h-[44px] rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition ${ADMIN.focus} ${
                          on
                            ? 'bg-leaf-400/20 text-leaf-100 ring-leaf-400/50'
                            : 'bg-forest-950/50 text-cream-200/70 ring-cream-100/15 hover:text-cream-50'
                        }`}
                      >
                        {TAG_LABELS[tag]}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            </Section>

            <Section id="cena" title="Cena i količina">
              <Field label="Redovna cena" htmlFor="p-price" required error={errors.price} hint={kg ? 'Cena za 1 kg' : 'Cena za 1 komad'}>
                <TextInput
                  id="p-price"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => update('price', e.target.value)}
                  invalid={!!errors.price}
                  trailing="RSD"
                />
              </Field>
              <Field
                label="Ranija cena"
                htmlFor="p-compare"
                error={errors.compareAtPrice}
                hint="Unesite samo ako želite da prikažete raniju, višu cenu."
              >
                <TextInput
                  id="p-compare"
                  inputMode="decimal"
                  value={form.compareAtPrice}
                  onChange={(e) => update('compareAtPrice', e.target.value)}
                  invalid={!!errors.compareAtPrice}
                  trailing="RSD"
                />
              </Field>
              <Field
                label="Online akcijska cena"
                htmlFor="p-promotion"
                error={errors.promotionPrice}
                hint="Niža je od redovne. Ostavite prazno da završite akciju. Uvoz iz kase menja redovnu cenu."
              >
                <TextInput
                  id="p-promotion"
                  inputMode="decimal"
                  value={form.promotionPrice}
                  onChange={(e) => update('promotionPrice', e.target.value)}
                  invalid={!!errors.promotionPrice}
                  trailing="RSD"
                />
              </Field>
              <div className="sm:col-span-2">
                <p className={ADMIN.label}>Prodaje se</p>
                <SegmentedControl
                  className="mt-2"
                  value={form.unit}
                  onChange={changeUnit}
                  options={unitOptions}
                  ariaLabel="Jedinica prodaje"
                />
                <p className={`mt-2 ${ADMIN.hint}`}>
                  {kg
                    ? 'Na meru: kupac bira količinu u koracima (npr. 0,1 kg), a radnica upisuje izmerenu težinu.'
                    : 'Na komad: kupac bira cele komade.'}
                </p>
              </div>
              <Field label={kg ? 'Korak (kg)' : 'Korak (kom)'} htmlFor="p-step" required error={errors.qtyStep}>
                <TextInput id="p-step" inputMode="decimal" value={form.qtyStep} onChange={(e) => update('qtyStep', e.target.value)} invalid={!!errors.qtyStep} />
              </Field>
              <Field label={kg ? 'Najmanje (kg)' : 'Najmanje (kom)'} htmlFor="p-min" required error={errors.minQty}>
                <TextInput id="p-min" inputMode="decimal" value={form.minQty} onChange={(e) => update('minQty', e.target.value)} invalid={!!errors.minQty} />
              </Field>
              <Field label={kg ? 'Najviše po porudžbini (kg)' : 'Najviše po porudžbini (kom)'} htmlFor="p-max" required error={errors.maxPerOrder}>
                <TextInput id="p-max" inputMode="decimal" value={form.maxPerOrder} onChange={(e) => update('maxPerOrder', e.target.value)} invalid={!!errors.maxPerOrder} />
              </Field>
              {priceValue !== null && priceValue > 0 ? (
                <p className={`self-end pb-3 text-sm ${ADMIN.muted}`}>
                  Kupac vidi: <span className="font-semibold text-cream-50">{formatRsd(Math.min(priceValue, parseDecimalInput(form.promotionPrice) || priceValue))}</span>
                  {kg ? ' / kg' : ''}
                </p>
              ) : null}
            </Section>

            <Section id="preporuke" title="Preporuke">
              <Field
                label="Šta ponuditi uz ovaj proizvod"
                htmlFor="p-recommendation"
                error={errors.recommendationCategoryId}
                hint="Automatski prikaz bira dopunske proizvode iz srodnih kategorija."
              >
                <select
                  id="p-recommendation"
                  value={form.recommendationCategoryId}
                  onChange={(event) => update('recommendationCategoryId', event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-cream-100/15 bg-forest-950 px-3 text-sm text-cream-50"
                >
                  <option value="">Automatski</option>
                  {categories.map((category) => (
                    <option key={category.id} value={String(category.id)}>{category.name}</option>
                  ))}
                </select>
              </Field>
            </Section>

            <Section id="kasa" title="Kasa" description="Radnice po ovim podacima kucaju porudžbinu na kasi.">
              <Field label="Šifra artikla" htmlFor="p-sku" required error={errors.sku} hint="Šifra sa kase (jedinstvena)">
                <TextInput
                  id="p-sku"
                  value={form.sku}
                  maxLength={PRODUCT_LIMITS.skuMax}
                  onChange={(e) => update('sku', e.target.value)}
                  invalid={!!errors.sku}
                  autoComplete="off"
                />
              </Field>
              <Field label="Barkod" htmlFor="p-barcode" error={errors.barcode}>
                <TextInput
                  id="p-barcode"
                  inputMode="numeric"
                  value={form.barcode}
                  maxLength={PRODUCT_LIMITS.barcodeMax}
                  onChange={(e) => update('barcode', e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field
                label="Naziv na kasi"
                htmlFor="p-posname"
                error={errors.posName}
                hint={imported ? 'Uvezeno sa kase — menja se uvozom.' : 'Kako artikal piše na kasi, ako se razlikuje.'}
                className="sm:col-span-2"
              >
                <TextInput
                  id="p-posname"
                  value={form.posName}
                  maxLength={PRODUCT_LIMITS.posNameMax}
                  onChange={(e) => update('posName', e.target.value)}
                  readOnly={imported}
                  aria-readonly={imported || undefined}
                />
              </Field>
            </Section>
          </div>

          <div className="min-w-0 space-y-5">
            <Panel title="Prikaz u prodavnici">
              <div className="space-y-4">
                <Toggle
                  checked={form.active}
                  onChange={(v) => update('active', v)}
                  label="Aktivan"
                  description="Vidljiv u prodavnici i može da se poruči."
                />
                <Toggle
                  checked={form.featured}
                  onChange={(v) => update('featured', v)}
                  label="Istaknut"
                  description="Prikazuje se u redu „Izdvajamo”."
                />
                <Toggle
                  checked={form.pickupOnly}
                  onChange={(v) => update('pickupOnly', v)}
                  label="Samo u radnji"
                  description="Ne šalje se kurirom (npr. mora u frižider)."
                />
                <Field label="Stanje" htmlFor="p-stock">
                  <Select id="p-stock" value={form.stockStatus} onChange={(e) => update('stockStatus', e.target.value as StockStatus)}>
                    {STOCK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STOCK_LABELS[s]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </Panel>

            <Panel title="Fotografija">
              {creating || !product ? (
                <p className={`text-sm ${ADMIN.muted}`}>Fotografiju dodajete posle prvog čuvanja proizvoda.</p>
              ) : (
                <div className="space-y-4">
                  <div className="relative mx-auto aspect-square w-full max-w-[16rem] overflow-hidden rounded-2xl bg-forest-950/60 ring-1 ring-inset ring-cream-100/10">
                    {product.imageId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={product.imageId}
                        src={productImageUrl(product.imageId, 'm')}
                        alt={`Fotografija: ${product.name}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-cream-200/50">
                        <ImageOff className="h-8 w-8" aria-hidden="true" />
                        <span className="text-sm">Još nema fotografije</span>
                      </div>
                    )}
                    {photoBusy ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-forest-950/70" aria-live="polite">
                        <Loader2 className="h-8 w-8 animate-spin text-leaf-300" aria-hidden="true" />
                        <span className="sr-only">{photoBusy === 'upload' ? 'Otpremanje fotografije…' : 'Uklanjanje fotografije…'}</span>
                      </div>
                    ) : null}
                  </div>
                  <input
                    ref={fileRef}
                    id="p-photo"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void uploadPhoto(e)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="honey"
                      onClick={() => fileRef.current && fileRef.current.click()}
                      disabled={photoBusy !== null}
                      icon={<Camera className="h-4 w-4" aria-hidden="true" />}
                    >
                      {product.imageId ? 'Zameni fotografiju' : 'Dodaj fotografiju'}
                    </Button>
                    {product.imageId ? (
                      <Button
                        variant="ghost"
                        onClick={() => void removePhoto()}
                        disabled={photoBusy !== null}
                        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                      >
                        Ukloni
                      </Button>
                    ) : null}
                  </div>
                  {photoError ? (
                    <p role="alert" className={ADMIN.error}>
                      {photoError}
                    </p>
                  ) : (
                    <p className={ADMIN.hint}>
                      JPG, PNG ili WebP do 4 MB. Za mnogo proizvoda brže je{' '}
                      <Link href={QUICK_PHOTO_PATH} className={ADMIN.link}>
                        fotografisanje redom
                      </Link>
                      .
                    </p>
                  )}
                  <div className="flex items-center gap-3">
                    <ProductThumb imageId={product.imageId} size="sm" />
                    <span className={`text-xs ${ADMIN.subtle}`}>Ovako izgleda u listi</span>
                  </div>
                </div>
              )}
            </Panel>

            <Panel title="Adresa u prodavnici">
              <Field
                label="Adresa (slug)"
                htmlFor="p-slug"
                error={errors.slug}
                hint={form.slugTouched ? 'Mala slova, cifre i crtice.' : 'Pravi se sama iz naziva.'}
              >
                <TextInput
                  id="p-slug"
                  value={form.slug}
                  maxLength={PRODUCT_LIMITS.slugMax}
                  onChange={(e) => {
                    setForm((current) => ({ ...current, slug: e.target.value, slugTouched: true }))
                    if (errors.slug) setErrors((current) => ({ ...current, slug: undefined }))
                  }}
                  onBlur={() =>
                    setForm((current) => ({ ...current, slug: slugify(current.slug || current.name, PRODUCT_LIMITS.slugMax) }))
                  }
                  autoComplete="off"
                  spellCheck={false}
                  invalid={!!errors.slug}
                />
              </Field>
              <p className={`mt-2 break-all text-xs ${ADMIN.subtle}`}>
                unazdravahrana.com{productUrl(form.slug || slugify(form.name, PRODUCT_LIMITS.slugMax) || '…')}
              </p>
            </Panel>
          </div>
        </div>

        <div className="sticky bottom-[calc(5.25rem_+_env(safe-area-inset-bottom))] z-20 lg:bottom-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-forest-900/95 px-4 py-3 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.7)] ring-1 ring-cream-100/15 backdrop-blur-xl">
            <p className={`text-sm ${errors.form ? 'font-semibold text-rose-300' : ADMIN.muted}`} aria-live="polite">
              {errors.form
                ? errors.form
                : creating
                  ? 'Novi proizvod još nije sačuvan.'
                  : changedCount > 0
                    ? `Nesačuvane izmene: ${changedCount}`
                    : !built.payload
                      ? 'Ispravite označena polja.'
                      : 'Sve izmene su sačuvane.'}
            </p>
            <Button
              type="submit"
              size="lg"
              loading={saving}
              disabled={saving || (!creating && changedCount === 0 && !!built.payload)}
              icon={<Save className="h-4 w-4" aria-hidden="true" />}
              data-testid="admin-product-save"
            >
              {creating ? 'Sačuvaj proizvod' : 'Sačuvaj izmene'}
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
