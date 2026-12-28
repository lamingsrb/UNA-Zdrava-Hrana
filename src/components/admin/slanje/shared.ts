// Delovi ekrana „Slanje". Bez 'use client': čita ih i serverska stranica.
export type ShippingTab = 'slanje' | 'putuje' | 'otkupnina' | 'podesavanja'

export const SHIPPING_PATH = '/admin/slanje'
export const BOARD_API = '/api/admin/slanje'

const TABS: ShippingTab[] = ['slanje', 'putuje', 'otkupnina', 'podesavanja']

export function parseShippingTab(value: string | string[] | undefined): ShippingTab {
  const raw = Array.isArray(value) ? value[0] : value
  return TABS.filter((tab) => tab === raw)[0] || 'slanje'
}

export interface PostRequestInfo {
  sellerName: string
  sellerAddress: string
  sellerEmail: string
  sellerPib: string
  codAccount: string
}

/** Zahtev za pristup Poštinom servisu; prazna mesta popunjava vlasnik pre slanja. */
export function postRequestEmail(info: PostRequestInfo): { to: string; subject: string; body: string } {
  const blank = '________'
  return {
    to: 'b2b@posta.rs',
    subject: 'Zahtev za pristup WSP servisu (Post Express)',
    body: [
      'Poštovani,',
      '',
      `${info.sellerName || blank} prodaje zdravu hranu preko sajta prodavnica.unazdravahrana.com. Pošiljke želimo da prijavljujemo direktno iz svog programa, preko WSP servisa. Molimo vas da nam u jednom odgovoru pošaljete:`,
      '',
      '1. korisničko ime i lozinku za testno okruženje;',
      '2. tačan ExtBrend i ExtMagacin za naš nalog, uz potvrdu da su oba upisana u vašoj bazi;',
      '3. potvrdu da su nam ugovoreni usluga 58 (Danas za sutra do 19 h), otkupnina, vrednosna pošiljka i prijem na našoj adresi, kao i način plaćanja poštarine;',
      '4. potvrdu računa na koji uplaćujete otkupninu;',
      '5. spisak onoga što treba da vam pošaljemo da biste odobrili produkcioni nalog (probne pošiljke, adresnice, prijemna knjiga).',
      '',
      'Ako za neku od ovih usluga još nemamo ugovor, pošaljite nam predlog ugovora i cenovnik.',
      '',
      'Podaci za registraciju:',
      `Firma: ${info.sellerName || blank}`,
      `Adresa: ${info.sellerAddress || blank}`,
      `PIB: ${info.sellerPib || blank}`,
      `Korisničko ime (e-adresa): ${info.sellerEmail || blank}`,
      `Račun za otkupninu: ${info.codAccount || blank}`,
      '',
      'Lozinku ćemo vam javiti telefonom.',
      '',
      'Hvala i prijatan pozdrav,',
      info.sellerName || blank,
    ].join('\n'),
  }
}
