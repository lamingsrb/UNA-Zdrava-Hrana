// Greške prodavnice — isti oblik na serveru i u klijentu (API vraća { ok:false, error }).

export type ShopErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CART'
  | 'OUT_OF_STOCK'
  | 'PICKUP_ONLY_ITEMS'
  | 'MIN_ORDER'
  | 'PRICE_CHANGED'
  | 'STORE_CLOSED'
  | 'DELIVERY_UNAVAILABLE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INVALID_TRANSITION'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'BAD_ORIGIN'
  | 'SHOP_UNAVAILABLE'
  | 'INTERNAL'

export interface ApiErrorBody {
  ok: false
  error: { code: ShopErrorCode; message: string; details?: unknown }
}

export class ShopError extends Error {
  code: ShopErrorCode
  status: number
  details?: unknown

  constructor(code: ShopErrorCode, status: number, message: string, details?: unknown) {
    super(message)
    this.name = 'ShopError'
    this.code = code
    this.status = status
    this.details = details
    Object.setPrototypeOf(this, ShopError.prototype)
  }
}

export function isShopError(value: unknown): value is ShopError {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { name?: unknown }).name === 'ShopError' &&
    typeof (value as { code?: unknown }).code === 'string'
  )
}

/** Poruka za kupca/radnicu kada API vrati grešku (fallback ako server ne pošalje tekst). */
export const ERROR_MESSAGES: Record<ShopErrorCode, string> = {
  INVALID_INPUT: 'Proverite unete podatke.',
  INVALID_CART: 'Korpa sadrži artikle koji više nisu dostupni.',
  OUT_OF_STOCK: 'Neki artikli trenutno nisu na stanju.',
  PICKUP_ONLY_ITEMS: 'Neki artikli mogu samo da se preuzmu lično u radnji.',
  MIN_ORDER: 'Iznos porudžbine je manji od minimalnog.',
  PRICE_CHANGED: 'Cene su se u međuvremenu promenile — proverite korpu.',
  STORE_CLOSED: 'Online prodavnica trenutno ne prima porudžbine.',
  DELIVERY_UNAVAILABLE: 'Izabrani način isporuke trenutno nije dostupan.',
  IDEMPOTENCY_CONFLICT: 'Porudžbina je već poslata sa drugim podacima. Osvežite stranicu.',
  RATE_LIMITED: 'Previše pokušaja. Sačekajte nekoliko minuta pa pokušajte ponovo.',
  UNAUTHORIZED: 'Prijavite se da biste nastavili.',
  FORBIDDEN: 'Nemate dozvolu za ovu radnju.',
  PASSWORD_CHANGE_REQUIRED: 'Najpre postavite svoju novu lozinku.',
  NOT_FOUND: 'Traženo nije pronađeno.',
  CONFLICT: 'Podatak je u međuvremenu izmenjen. Osvežite prikaz.',
  INVALID_TRANSITION: 'Ovaj korak nije moguć iz trenutnog statusa.',
  PAYLOAD_TOO_LARGE: 'Zahtev je prevelik.',
  UNSUPPORTED_MEDIA_TYPE: 'Neispravan format zahteva.',
  BAD_ORIGIN: 'Zahtev nije dozvoljen.',
  SHOP_UNAVAILABLE: 'Prodavnica je trenutno nedostupna. Pokušajte za koji minut.',
  INTERNAL: 'Došlo je do greške. Pokušajte ponovo.',
}
