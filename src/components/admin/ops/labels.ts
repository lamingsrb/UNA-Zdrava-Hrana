// Čitljivi nazivi za Kontrolnu tablu — operacije. Bez 'use client': koristi se i na serveru i u klijentu.
import type { AuditEntity } from '@/lib/shop/audit'
import { formatNumber, formatRsd } from '@/lib/shop/format'
import { ORDER_STATUSES, STATUS_META } from '@/lib/shop/order-status'
import type { OrderStatus, PaymentMethod, StaffRole } from '@/lib/shop/types'

function own(map: Record<string, string>, key: string): string | null {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

// ---------- uloge, plaćanje ----------

export const ROLE_LABELS: Record<StaffRole, string> = {
  worker: 'Radnica',
  admin: 'Administrator',
}

export const ROLE_HINTS: Record<StaffRole, string> = {
  worker: 'Radi u Pultu: preuzima, pakuje i predaje porudžbine.',
  admin: 'Kontrolna tabla i Pult: proizvodi, porudžbine, kupci, tim i podešavanja.',
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pouzece: 'Plaćanje pouzećem',
  u_radnji: 'Plaćanje u radnji',
}

export function isOrderStatus(value: string | null | undefined): value is OrderStatus {
  return !!value && ORDER_STATUSES.indexOf(value as OrderStatus) >= 0
}

// ---------- dnevnik izmena ----------

export const AUDIT_ENTITIES: AuditEntity[] = ['order', 'product', 'category', 'customer', 'staff', 'settings']

export const ENTITY_LABELS: Record<AuditEntity, string> = {
  order: 'Porudžbine',
  product: 'Proizvodi',
  category: 'Kategorije',
  customer: 'Kupci',
  staff: 'Tim',
  settings: 'Podešavanja',
  import: 'Uvoz',
}

const ENTITY_NOUN: Record<AuditEntity, string> = {
  order: 'porudžbina',
  product: 'proizvod',
  category: 'kategorija',
  customer: 'kupac',
  staff: 'član tima',
  settings: 'podešavanja',
  import: 'uvoz',
}

export function isAuditEntity(value: string | null | undefined): value is AuditEntity {
  return !!value && AUDIT_ENTITIES.indexOf(value as AuditEntity) >= 0
}

const ACTION_LABELS: Record<string, string> = {
  'settings.update': 'Izmenjena podešavanja prodavnice',
  'staff.create': 'Dodat član tima',
  'staff.update': 'Izmenjen član tima',
  'staff.activate': 'Uključen nalog člana tima',
  'staff.deactivate': 'Isključen nalog člana tima',
  'staff.password_reset': 'Nova privremena lozinka za člana tima',
  'customer.password_reset': 'Nova privremena lozinka za kupca',
  'customer.deactivate': 'Isključen nalog kupca',
  'customer.activate': 'Uključen nalog kupca',
  'product.catalog_import': 'Upisan katalog dobavljača',
  'product.price_review': 'Odluka o ceni iz kase',
  'product.stock_sync': 'Stanje usklađeno sa kasom',
  'order.created': 'Porudžbina primljena',
  'order.status': 'Promena statusa',
  'order.details': 'Izmenjeni podaci za isporuku',
  'order.return': 'Povraćaj',
  'order.item_missing': 'Stanje artikla u porudžbini',
  'order.item_weight': 'Izmerena težina',
  'order.item_replace': 'Zamenjen artikal',
  'order.item_add': 'Dodat artikal',
  'order.item_stock': 'Stanje artikla u prodavnici',
  'order.delivery_fee': 'Cena dostave',
  'order.receipt': 'Broj fiskalnog računa',
  'order.cod': 'Otkupnina',
  'order.courier': 'Podaci o pošiljci',
  'order.note': 'Interna napomena',
  'order.assign': 'Zaduženje',
  'order.link': 'Link za praćenje',
  'order.privacy': 'Brisanje ličnih podataka',
  'order.claim': 'Reklamacija',
}

const VERB_LABELS: Record<string, string> = {
  create: 'Dodavanje',
  created: 'Dodavanje',
  add: 'Dodavanje',
  insert: 'Dodavanje',
  update: 'Izmena',
  updated: 'Izmena',
  edit: 'Izmena',
  delete: 'Brisanje',
  deleted: 'Brisanje',
  remove: 'Brisanje',
  archive: 'Arhiviranje',
  unarchive: 'Vraćanje iz arhive',
  restore: 'Vraćanje',
  activate: 'Uključivanje',
  deactivate: 'Isključivanje',
  publish: 'Objavljivanje',
  unpublish: 'Sklanjanje iz prodavnice',
  hide: 'Sklanjanje iz prodavnice',
  show: 'Prikazivanje u prodavnici',
  price: 'Promena cene',
  stock: 'Promena stanja',
  status: 'Promena statusa',
  reorder: 'Promena redosleda',
  sort: 'Promena redosleda',
  image: 'Promena slike',
  image_upload: 'Nova slika',
  image_delete: 'Brisanje slike',
  upload: 'Otpremanje',
  import: 'Uvoz',
  apply: 'Primena',
  run: 'Pokretanje',
  bulk: 'Grupna izmena',
  bulk_update: 'Grupna izmena',
  feature: 'Izdvajanje',
  unfeature: 'Uklanjanje iz izdvojenih',
  password_reset: 'Nova lozinka',
}

/** "product.update" → "Izmena — proizvod"; poznate radnje imaju pun opis. */
export function auditActionLabel(action: string, entity?: string | null): string {
  const exact = own(ACTION_LABELS, action)
  if (exact) return exact
  const parts = action.split('.')
  const verb = (parts.length > 1 ? parts.slice(1).join('_') : parts[0]).toLowerCase()
  const verbLabel = own(VERB_LABELS, verb)
  const noun = entity && isAuditEntity(entity) ? ENTITY_NOUN[entity] : null
  if (verbLabel) return noun ? `${verbLabel} — ${noun}` : verbLabel
  return capitalize(action.replace(/[._]+/g, ' ').trim()) || 'Izmena'
}

const FIELD_LABELS: Record<string, string> = {
  storeOpen: 'Prodavnica otvorena',
  closedReason: 'Šta kupci vide dok je zatvoreno',
  closedMessage: 'Poruka kada je zatvoreno',
  announcement: 'Obaveštenje',
  courierEnabled: 'Dostava kurirom',
  pickupEnabled: 'Lično preuzimanje',
  courierName: 'Kurirska služba',
  deliveryFee: 'Cena dostave',
  freeDeliveryOver: 'Besplatna dostava od',
  deliveryTimeText: 'Rok isporuke',
  orderCutoffText: 'Rok za porudžbine',
  minOrder: 'Minimalna porudžbina',
  sellerName: 'Naziv prodavca',
  sellerPib: 'PIB',
  sellerMb: 'Matični broj',
  sellerAddress: 'Adresa prodavca',
  sellerEmail: 'E-pošta prodavca',
  sellerPhone: 'Telefon prodavca',
  displayName: 'Ime za prikaz',
  role: 'Uloga',
  active: 'Aktivan nalog',
  username: 'Korisničko ime',
  name: 'Naziv',
  price: 'Cena',
  oldPrice: 'Prethodna cena',
  compareAtPrice: 'Prethodna cena',
  promotionPrice: 'Akcijska cena',
  newPrice: 'Nova cena',
  stock: 'Stanje',
  status: 'Status',
  sku: 'Šifra',
  barcode: 'Barkod',
  category: 'Kategorija',
  categoryId: 'Kategorija',
  slug: 'Adresa stranice',
  description: 'Opis',
  unit: 'Jedinica',
  featured: 'Izdvojeno',
  visible: 'Vidljivo',
  published: 'Objavljeno',
  count: 'Broj stavki',
  created: 'Dodato',
  updated: 'Izmenjeno',
  skipped: 'Preskočeno',
  errors: 'Greške',
  total: 'Ukupno',
  code: 'Broj porudžbine',
  reason: 'Razlog',
}

const MONEY_KEYS = ['deliveryFee', 'freeDeliveryOver', 'minOrder', 'price', 'oldPrice', 'newPrice', 'total']

export function fieldLabel(key: string): string {
  return own(FIELD_LABELS, key) || capitalize(key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase())
}

function isFromTo(value: unknown): value is { from: unknown; to: unknown } {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.prototype.hasOwnProperty.call(value, 'from') &&
    Object.prototype.hasOwnProperty.call(value, 'to')
  )
}

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return key === 'deliveryFee' ? 'po cenovniku kurira' : '—'
  }
  if (typeof value === 'boolean') return value ? 'da' : 'ne'
  if (typeof value === 'number') return MONEY_KEYS.indexOf(key) >= 0 ? formatRsd(value) : formatNumber(value)
  if (typeof value === 'string') {
    if (key === 'role' && (value === 'admin' || value === 'worker')) return ROLE_LABELS[value]
    if (key === 'status' && isOrderStatus(value)) return STATUS_META[value].label
    return value.length > 60 ? value.slice(0, 57) + '…' : value
  }
  if (Array.isArray(value)) {
    const shown = value.slice(0, 5).map((entry) => formatValue('', entry))
    return shown.join(', ') + (value.length > 5 ? ` i još ${value.length - 5}` : '')
  }
  return '…'
}

/** Kratki redovi opisa izmene iz details (polja, stara → nova vrednost). Najviše 6 redova. */
export function describeAuditDetails(details: Record<string, unknown> | null | undefined): string[] {
  if (!details || typeof details !== 'object') return []
  const lines: string[] = []
  const keys = Object.keys(details)
  for (const key of keys) {
    if (lines.length >= 6) break
    const value = details[key]
    if (key === 'fields' && Array.isArray(value)) {
      const names = value.filter((entry): entry is string => typeof entry === 'string').map(fieldLabel)
      if (names.length) lines.push(`Izmenjeno: ${names.join(', ')}`)
      continue
    }
    if (isFromTo(value)) {
      lines.push(`${fieldLabel(key)}: ${formatValue(key, value.from)} → ${formatValue(key, value.to)}`)
      continue
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) continue
    if (key === 'message' && typeof value === 'string') {
      lines.push(value)
      continue
    }
    lines.push(`${fieldLabel(key)}: ${formatValue(key, value)}`)
  }
  return lines
}

/** Link ka predmetu izmene (ako postoji stranica za njega). */
export function auditEntityHref(entity: string, entityId: string | null): string | null {
  if (entity === 'settings') return '/admin/podesavanja'
  if (entity === 'staff') return '/admin/tim'
  if (entity === 'category') return '/admin/kategorije'
  if (!entityId) return null
  if (entity === 'product') return `/admin/proizvodi/${encodeURIComponent(entityId)}`
  if (entity === 'customer') return `/admin/kupci?kupac=${encodeURIComponent(entityId)}`
  if (entity === 'order') return `/admin/porudzbine/${encodeURIComponent(entityId)}`
  return null
}

export const ACTOR_LABELS: Record<'customer' | 'staff' | 'system', string> = {
  customer: 'Kupac',
  staff: 'Tim',
  system: 'Sistem',
}

/** Inicijali za avatar ("Ana Petrović" → "AP"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((part) => part.length > 0)
  if (!parts.length) return '?'
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''
  return (first + last).toUpperCase()
}
