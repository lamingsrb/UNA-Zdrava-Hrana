// Podaci za pravne strane prodavnice (uslovi, dostava, povraćaj, privatnost).
// Čitaju se iz podešavanja prodavnice; ako baza nije dostupna, strane se i dalje prikazuju sa
// javnim podacima radnje sa sajta, a operativni detalji (cena i rok dostave) se ne nagađaju.
import { getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { courierDisplayName, deliveryFeeSentence, formatPhoneDisplay } from '@/lib/shop/format'
import { TERMS_VERSION } from '@/lib/shop/legal-version'
import type { PublicSettings } from '@/lib/shop/types'
import { site } from '@/lib/site'

export interface LegalData {
  /** podešavanja su učitana iz baze */
  live: boolean
  sellerName: string
  sellerAddress: string
  sellerEmail: string
  sellerPhoneE164: string
  sellerPhoneDisplay: string
  /** null = vlasnik ga još nije upisao u podešavanjima */
  sellerPib: string | null
  sellerMb: string | null
  courierName: string
  /** naziv kurirske službe kada ga je vlasnik upisao (null = podrazumevani opšti naziv) */
  courierNamed: string | null
  courierEnabled: boolean
  pickupEnabled: boolean
  /** null = nepoznato (baza nije dostupna) */
  deliveryTimeText: string | null
  orderCutoffText: string | null
  /** rečenica o ceni dostave za kupca */
  deliveryFeeText: string
  deliveryFee: number | null
  freeDeliveryOver: number | null
  minOrder: number
  /** datum poslednje izmene pravnih strana (YYYY-MM-DD) */
  termsVersion: string
}

const GENERIC_COURIER = 'kurirska služba'

const SITE_ADDRESS = `${site.address.street}, ${site.address.postalCode} ${site.address.city} (${site.address.landmarkInline})`

function fromSettings(s: PublicSettings): LegalData {
  const phone = s.sellerPhone || site.phones.landline.e164
  return {
    live: true,
    sellerName: s.sellerName || site.name,
    sellerAddress: s.sellerAddress || SITE_ADDRESS,
    sellerEmail: s.sellerEmail || site.email,
    sellerPhoneE164: phone,
    sellerPhoneDisplay: formatPhoneDisplay(phone),
    sellerPib: s.sellerPib,
    sellerMb: s.sellerMb,
    courierName: s.courierName,
    courierNamed: courierDisplayName(s.courierName),
    courierEnabled: s.courierEnabled,
    pickupEnabled: s.pickupEnabled,
    deliveryTimeText: s.deliveryTimeText,
    orderCutoffText: s.orderCutoffText,
    deliveryFeeText: deliveryFeeSentence({
      deliveryFee: s.deliveryFee,
      freeDeliveryOver: s.freeDeliveryOver,
      courierName: s.courierName,
    }),
    deliveryFee: s.deliveryFee,
    freeDeliveryOver: s.freeDeliveryOver,
    minOrder: s.minOrder,
    termsVersion: s.termsVersion,
  }
}

function fallback(): LegalData {
  return {
    live: false,
    sellerName: site.name,
    sellerAddress: SITE_ADDRESS,
    sellerEmail: site.email,
    sellerPhoneE164: site.phones.landline.e164,
    sellerPhoneDisplay: site.phones.landline.display,
    sellerPib: null,
    sellerMb: null,
    courierName: GENERIC_COURIER,
    courierNamed: null,
    courierEnabled: true,
    pickupEnabled: true,
    deliveryTimeText: null,
    orderCutoffText: null,
    deliveryFeeText: 'Cenu dostave vidite u korpi, pre slanja porudžbine.',
    deliveryFee: null,
    freeDeliveryOver: null,
    minOrder: 0,
    termsVersion: TERMS_VERSION,
  }
}

export async function loadLegalData(): Promise<LegalData> {
  if (!isShopConfigured()) return fallback()
  try {
    return fromSettings(await getPublicSettings())
  } catch (err) {
    console.error('[prodavnica/pravno] podešavanja nisu učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return fallback()
  }
}
