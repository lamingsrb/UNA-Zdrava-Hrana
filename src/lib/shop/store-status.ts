// Šta kupac čita dok prodavnica ne prima porudžbine. Bez runtime zavisnosti: isto na serveru i u pregledaču.
// Vlasnikova poruka iz Podešavanja zamenjuje tekst, a naslov ostaje.
import type { ClosedReason, PublicSettings } from './types'

export type StoreStatus = Pick<PublicSettings, 'storeOpen' | 'closedReason' | 'closedMessage'>

export interface StoreNotice {
  reason: ClosedReason
  title: string
  text: string
}

const COPY: Record<ClosedReason, { title: string; text: string; refusal: string }> = {
  uskoro: {
    title: 'Uskoro otvaramo!',
    // „Online“, jer radnja u Kragujevcu radi kao i uvek
    text: 'Online prodavnica još nije zvanično puštena u rad i ne prima porudžbine.',
    refusal: 'Online prodavnica još nije zvanično puštena u rad i ne prima porudžbine.',
  },
  pauza: {
    title: 'Porudžbine trenutno ne primamo.',
    text: 'Slobodno razgledajte, korpa će vas sačekati na ovom uređaju.',
    refusal: 'Prodavnica trenutno ne prima porudžbine.',
  },
}

function ownText(status: StoreStatus): string {
  return status.closedMessage ? status.closedMessage.trim() : ''
}

/** Obaveštenje za kupca; null = prodavnica prima porudžbine. */
export function storeNotice(status: StoreStatus): StoreNotice | null {
  if (status.storeOpen) return null
  const copy = COPY[status.closedReason]
  return { reason: status.closedReason, title: copy.title, text: ownText(status) || copy.text }
}

/** Pre zvaničnog otvaranja opisi strana ne pozivaju na poručivanje. */
export function opensSoon(status: StoreStatus | null): boolean {
  return Boolean(status && !status.storeOpen && status.closedReason === 'uskoro')
}

/** Zašto porudžbina ne može da se primi: odgovor servera i prepreka u korpi. */
export function orderRefusal(status: StoreStatus): string {
  return ownText(status) || COPY[status.closedReason].refusal
}
