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
}

export type ProductSort = 'popularno' | 'novo' | 'cena-rastuce' | 'cena-opadajuce' | 'naziv'

export interface ProductListResult {
  items: PublicProduct[]
  total: number
  page: number
  pageSize: number
  pageCount: number
}

export interface PublicSettings {
  storeOpen: boolean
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
      'name' | 'unit' | 'unitPrice' | 'quantity' | 'packedQuantity' | 'lineTotal' | 'status' | 'imageId'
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
  createdAt: string
  updatedAt: string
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
  assignedTo: string | null
  confirmedAt: string | null
  packedAt: string | null
  shippedAt: string | null
  deliveredAt: string | null
  returnedAt: string | null
  cancelledAt: string | null
  previousOrders: number
  items: OrderItemView[]
  events: OrderEventView[]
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
}

export interface ApiOk<T> {
  ok: true
  data: T
}
