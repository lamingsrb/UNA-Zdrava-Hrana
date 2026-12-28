// Zajednički tipovi prodavnice (bez runtime koda — bezbedno i za klijent i za server).

export type Unit = 'kom' | 'kg'
export type StockStatus = 'na_stanju' | 'malo' | 'nema'
export type DeliveryMethod = 'kurir' | 'preuzimanje'
export type PaymentMethod = 'pouzece' | 'u_radnji'
export type OrderStatus =
  | 'nova'
  | 'u_pripremi'
  | 'spakovana'
  | 'poslata'
  | 'isporucena'
  | 'vracena'
  | 'otkazana'
export type ItemStatus = 'ok' | 'nedostaje'
export type StaffRole = 'admin' | 'worker'
/** zašto prodavnica ne prima porudžbine: još nije zvanično puštena u rad ili je na kratko zatvorena */
export type ClosedReason = 'uskoro' | 'pauza'
/** Šta radimo kad poručenog artikla nema (bira kupac u kasi). */
export type Substitution = 'pozovi' | 'zameni' | 'izostavi'
export type OrderSource = 'sajt' | 'telefon'
/** Ko plaća prevoz: kupac kuriru na vratima, kupac nama u otkupnini ili radnja. */
export type DeliveryPayer = 'kupac_kuriru' | 'kupac_radnji' | 'radnja'
export type AddressStatus = 'ispravna' | 'neispravna'
export type Carrier = 'rucno' | 'post_express'
export type ShipmentState = 'queued' | 'preparing' | 'submitting' | 'saved' | 'review' | 'failed' | 'canceled'
export type NetUnit = 'g' | 'ml' | 'kom'
export type CategoryTone =
  | 'leaf'
  | 'honey'
  | 'rose'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'orange'
  | 'lime'
  | 'teal'
  | 'stone'

export interface PublicCategory {
  id: number
  slug: string
  name: string
  description: string | null
  icon: string
  tone: CategoryTone
  position: number
  productCount: number
}

export interface PublicProduct {
  id: number
  slug: string
  name: string
  brand: string | null
  description: string | null
  categoryId: number | null
  categorySlug: string | null
  categoryName: string | null
  categoryIcon: string | null
  categoryTone: CategoryTone | null
  price: number
  compareAtPrice: number | null
  unit: Unit
  qtyStep: number
  minQty: number
  maxPerOrder: number
  stockStatus: StockStatus
  pickupOnly: boolean
  featured: boolean
  imageId: string | null
  tags: string[]
  /** neto količina pakovanja (upisana ili pročitana iz naziva); null kad se ne zna */
  netAmount: number | null
  netUnit: NetUnit | null
  /** cena po kilogramu ili litru za upakovanu robu */
  basePrice: { value: number; per: 'kg' | 'l' } | null
}

/** Strana proizvoda: i podaci sa deklaracije. */
export interface ProductDetail extends PublicProduct {
  barcode: string | null
  ingredients: string | null
  allergens: string | null
  producer: string | null
  origin: string | null
  storage: string | null
  declarationChecked: boolean
  /** poslednji dan akcije (datum), null = bez roka ili nije na akciji */
  promotionUntil: string | null
}

export type ProductSort = 'popularno' | 'novo' | 'cena-rastuce' | 'cena-opadajuce' | 'naziv'

export interface ProductListResult {
  items: PublicProduct[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  /** nije nađeno tačno ono što je upisano, ovo su najsličniji artikli */
  similar: boolean
}

export interface PublicSettings {
  storeOpen: boolean
  /** važi samo dok je zatvorena */
  closedReason: ClosedReason
  closedMessage: string | null
  announcement: string | null
  minOrder: number
  courierEnabled: boolean
  pickupEnabled: boolean
  /** null = dostavu plaća kupac kuriru po cenovniku kurirske službe */
  deliveryFee: number | null
  freeDeliveryOver: number | null
  courierName: string
  /** null = vlasnik još nije upisao rok isporuke (tada se rok ne prikazuje) */
  deliveryTimeText: string | null
  orderCutoffText: string | null
  sellerName: string | null
  sellerPib: string | null
  sellerMb: string | null
  sellerAddress: string | null
  sellerEmail: string | null
  sellerPhone: string | null
  termsVersion: string
}

/** Stavka u localStorage korpi — bez cena (cene uvek dolaze sa servera). */
export interface CartLine {
  productId: number
  quantity: number
}

export interface OrderItemView {
  id: string
  productId: number | null
  position: number
  sku: string
  barcode: string | null
  name: string
  posName: string | null
  unit: Unit
  unitPrice: number
  quantity: number
  packedQuantity: number | null
  lineTotal: number
  status: ItemStatus
  picked: boolean
  pickedAt: string | null
  imageId: string | null
  /** stavka dodata umesto one koje nije bilo */
  replacesItemId: string | null
  returnedQuantity: number | null
  categoryTone: CategoryTone | null
  categoryIcon: string | null
  /** količina po kasi; postoji samo u pogledu osoblja */
  posStock: number | null
}

/** Pošiljka kako je vide kupac i osoblje. */
export interface ShipmentView {
  id: string
  carrier: Carrier
  state: ShipmentState
  trackingNumber: string | null
  trackingUrl: string | null
  weightG: number
  parcels: number
  codAmount: number
  goodsAmount: number
  note: string | null
  postage: number | null
  errorCode: string | null
  errorMessage: string | null
  hasLabel: boolean
  labelPrintedAt: string | null
  handoverId: number | null
  handedOverAt: string | null
  lastEventText: string | null
  lastEventPlace: string | null
  lastEventAt: string | null
  returned: boolean
  createdAt: string
}

export interface ShipmentEventView {
  code: string
  description: string | null
  place: string | null
  at: string
}

export interface OrderEventView {
  id: number
  kind: string
  fromStatus: OrderStatus | null
  toStatus: OrderStatus | null
  message: string | null
  actorType: 'customer' | 'staff' | 'system'
  actorName: string | null
  createdAt: string
}

/** Kupcu vidljiv prikaz porudžbine (stranica za praćenje). */
export interface PublicOrderView {
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  paymentMethod: PaymentMethod
  firstName: string
  lastName: string
  phone: string
  email: string | null
  address: string | null
  city: string | null
  postalCode: string | null
  note: string | null
  originalSubtotal: number
  subtotal: number
  deliveryFee: number | null
  total: number
  itemCount: number
  hasWeighted: boolean
  courierName: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  shipmentEvents: ShipmentEventView[]
  deliveryPayer: DeliveryPayer | null
  substitution: Substitution
  /** kupac još može sam da otkaže (niko je nije preuzeo) */
  canCancel: boolean
  /** lični podaci su sakriveni jer je porudžbina odavno završena */
  redacted: boolean
  createdAt: string
  confirmedAt: string | null
  packedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  cancelledAt: string | null
  returnedAt: string | null
  cancelReason: string | null
  items: Array<
    Pick<
      OrderItemView,
      | 'productId'
      | 'name'
      | 'unit'
      | 'unitPrice'
      | 'quantity'
      | 'packedQuantity'
      | 'lineTotal'
      | 'status'
      | 'imageId'
      | 'categoryTone'
      | 'categoryIcon'
    >
  >
}

export interface StaffOrderListItem {
  id: string
  code: number
  status: OrderStatus
  deliveryMethod: DeliveryMethod
  firstName: string
  lastName: string
  phone: string
  city: string | null
  total: number
  deliveryFee: number | null
  itemCount: number
  pickedCount: number
  missingCount: number
  hasWeighted: boolean
  note: string | null
  assignedToName: string | null
  assignedTo: string | null
  source: OrderSource
  createdAt: string
  updatedAt: string
  shippedAt: string | null
  /** kad je račun iskucan u kasi */
  receiptAt: string | null
  receiptNumber: string | null
  /** pošiljka koja važi (poslednja koja nije poništena) */
  shipment: ShipmentView | null
}

/** Koliko je porudžbina sa istog telefona završeno na koji način. */
export interface CustomerHistory {
  delivered: number
  returned: number
  cancelled: number
  open: number
}

export interface StaffOrderDetail extends StaffOrderListItem {
  customerId: string | null
  email: string | null
  address: string | null
  postalCode: string | null
  paymentMethod: PaymentMethod
  originalSubtotal: number
  subtotal: number
  courierName: string | null
  trackingNumber: string | null
  internalNote: string | null
  cancelReason: string | null
  street: string | null
  houseNumber: string | null
  addressExtra: string | null
  phone2: string | null
  substitution: Substitution
  deliveryPayer: DeliveryPayer | null
  addressStatus: AddressStatus | null
  addressMessage: string | null
  codPaidAmount: number | null
  codPaidAt: string | null
  refundAmount: number | null
  /** ista porudžbina sa istog telefona u poslednjih 30 minuta */
  possibleDuplicateOf: number | null
  /** besplatna dostava je data, a posle izmena iznos je pao ispod praga */
  belowFreeDelivery: number | null
  anonymized: boolean
  confirmedAt: string | null
  packedAt: string | null
  deliveredAt: string | null
  returnedAt: string | null
  cancelledAt: string | null
  history: CustomerHistory
  items: OrderItemView[]
  events: OrderEventView[]
  shipmentEvents: ShipmentEventView[]
  /** procena mase paketa u gramima iz artikala (null kad za neki artikal nema podatka) */
  estimatedWeightG: number | null
  /** putanja stranice za praćenje koju radnica šalje kupcu */
  customerLink: string
}

export interface StaffOrderCounts {
  nova: number
  u_pripremi: number
  spakovana: number
  poslata: number
  isporucena: number
  vracena: number
  otkazana: number
  aktivne: number
  /** spakovane koje čekaju kurira (bez ličnog preuzimanja) */
  zaKurira: number
}

/** Artikal kako ga vidi osoblje kad ga dodaje u porudžbinu: i naziv na kasi, šifra i barkod. */
export interface StaffProduct {
  id: number
  name: string
  posName: string | null
  sku: string
  barcode: string | null
  unit: Unit
  price: number
  minQty: number
  qtyStep: number
  stockStatus: StockStatus
  posStock: number | null
  pickupOnly: boolean
  imageId: string | null
  brand: string | null
  categoryTone: CategoryTone | null
  categoryIcon: string | null
}

/** Podaci iz poslednje porudžbine sa istog telefona (telefonska porudžbina). */
export interface KnownCustomer {
  firstName: string
  lastName: string
  phone2: string | null
  street: string | null
  houseNumber: string | null
  addressExtra: string | null
  city: string | null
  postalCode: string | null
  deliveryMethod: DeliveryMethod
  lastCode: number
  history: CustomerHistory
}

export interface StaffUser {
  id: string
  username: string
  displayName: string
  role: StaffRole
  mustChangePassword: boolean
}

export interface CustomerUser {
  id: string
  email: string
  firstName: string
  lastName: string
  phone: string | null
  address: string | null
  city: string | null
  postalCode: string | null
  street: string | null
  houseNumber: string | null
  addressExtra: string | null
  /** lozinku je dala radnja; kupac bira svoju pre nego što nastavi */
  passwordTemp: boolean
}

export interface ApiOk<T> {
  ok: true
  data: T
}
