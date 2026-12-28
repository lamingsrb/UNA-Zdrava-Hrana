// Zajedničke pomoćne funkcije za E2E testove prodavnice. Probni podaci dolaze iz
// scripts/shop/fixtures/e2e-products.json (seed-fake.mjs) — samo izmišljeni artikli "Test …".
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000'

/** Privremena lozinka osoblja iz tests/e2e.sh (STAFF_TEMP_PASSWORD). */
export const STAFF_TEMP_PASSWORD = process.env.E2E_STAFF_TEMP_PASSWORD || '1234'
/** Lozinka koju testovi postavljaju pri obaveznoj promeni (prva prijava). */
export const STAFF_NEW_PASSWORD = 'E2e-probna-lozinka-2026'

/** Probni artikli iz fixture-a (pretraga + tačan naziv). */
export const PRODUCTS = {
  kom: { query: 'nane', name: 'Test čaj od nane 50 g', price: 189 },
  kg: { query: 'bademi', name: 'Test bademi rinfuz', price: 1890 },
  pickup: { query: 'jogurt ovsa', name: 'Test jogurt od ovsa 1 l', price: 259 },
  price: { query: 'livadski', name: 'Test med livadski 450 g', price: 890 },
  search: { query: 'kinoa', name: 'Test kinoa bela 500 g', price: 459 },
} as const

export type ProductRef = (typeof PRODUCTS)[keyof typeof PRODUCTS]

export interface ApiProduct {
  id: number
  slug: string
  name: string
  price: number
  unit: 'kom' | 'kg'
  minQty: number
  pickupOnly: boolean
}

/** Zaglavlja koja šalje pregledač sa iste adrese (API odbija zahteve bez istog porekla). */
export function sameOriginHeaders(): { [key: string]: string } {
  return { Origin: BASE_URL, 'Content-Type': 'application/json' }
}

/** Artikal iz javnog API-ja po pretrazi i tačnom nazivu. */
export async function findProduct(request: APIRequestContext, ref: ProductRef): Promise<ApiProduct> {
  const res = await request.get(`/api/prodavnica/proizvodi?q=${encodeURIComponent(ref.query)}&velicina=20`)
  expect(res.status(), `pretraga "${ref.query}"`).toBe(200)
  const body = (await res.json()) as { ok: boolean; data: { items: ApiProduct[] } }
  const found = body.data.items.filter((p) => p.name === ref.name)[0]
  expect(found, `artikal "${ref.name}" u probnom katalogu`).toBeTruthy()
  return found
}

export interface OrderCustomer {
  firstName: string
  lastName: string
  phone: string
  email?: string | null
  street?: string | null
  houseNumber?: string | null
  city?: string | null
  postalCode?: string | null
  note?: string | null
}

export const COURIER_CUSTOMER: OrderCustomer = {
  firstName: 'Test',
  lastName: 'Kupac',
  phone: '064 123 4567',
  email: 'kupac@example.com',
  street: 'Probna ulica',
  houseNumber: '12',
  city: 'Kragujevac',
  postalCode: '34000',
}

/** Porudžbina preko API-ja (kao iz kase u pregledaču). Vraća status i telo odgovora. */
export async function postOrder(
  request: APIRequestContext,
  input: {
    method: 'kurir' | 'preuzimanje'
    items: Array<{ productId: number; quantity: number }>
    customer?: OrderCustomer
    origin?: string
    idempotencyKey?: string
    expectedSubtotal?: number
    expectedTotal?: number
    /** posebna adresa klijenta (CF-Connecting-IP, kao iza Cloudflare tunela) — sopstvena kvota porudžbina */
    clientIp?: string
  },
): Promise<{ status: number; body: any }> {
  const c = input.customer || COURIER_CUSTOMER
  const headers: Record<string, string> = { Origin: input.origin || BASE_URL, 'Content-Type': 'application/json' }
  if (input.clientIp) {
    headers['CF-Connecting-IP'] = input.clientIp
    // lažna adresa koju server iza tunela mora da zanemari
    headers['X-Forwarded-For'] = '203.0.113.250'
  }
  const expected: Record<string, number> = {}
  if (input.expectedSubtotal !== undefined) expected.expectedSubtotal = input.expectedSubtotal
  if (input.expectedTotal !== undefined) expected.expectedTotal = input.expectedTotal
  const res = await request.post('/api/prodavnica/porudzbina', {
    headers,
    data: {
      ...expected,
      idempotencyKey: input.idempotencyKey || randomUUID(),
      deliveryMethod: input.method,
      customer: {
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email === undefined ? null : c.email,
        phone: c.phone,
        street: input.method === 'kurir' ? c.street || null : null,
        houseNumber: input.method === 'kurir' ? c.houseNumber || null : null,
        city: input.method === 'kurir' ? c.city || null : null,
        postalCode: input.method === 'kurir' ? c.postalCode || null : null,
        note: c.note === undefined ? null : c.note,
      },
      items: input.items,
      termsAccepted: true,
    },
  })
  let body: any = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  return { status: res.status(), body }
}

/** Nova porudžbina preko API-ja; vraća broj i token za praćenje. */
export async function createOrder(
  request: APIRequestContext,
  input: { method: 'kurir' | 'preuzimanje'; items: Array<{ productId: number; quantity: number }> },
): Promise<{ code: number; token: string }> {
  const res = await postOrder(request, input)
  expect(res.status, `porudžbina nije napravljena: ${JSON.stringify(res.body && res.body.error)}`).toBe(201)
  return { code: res.body.data.code, token: res.body.data.token }
}

export function trackingUrl(code: number, token: string): string {
  return `/prodavnica/porudzbina/${code}?t=${encodeURIComponent(token)}`
}

/** Kartica artikla u glavnoj listi po tačnom nazivu. */
export function productCard(page: Page, name: string): Locator {
  return page.getByTestId('shop-product-card').filter({ has: page.getByRole('link', { name, exact: true }) })
}

/** Pretraga u traci prodavnice (Enter vodi na /prodavnica?q=…). */
export async function searchShop(page: Page, query: string): Promise<void> {
  const input = page.getByTestId('shop-search-input')
  await input.fill(query)
  await input.press('Enter')
  await page.waitForURL((url) => url.pathname === '/prodavnica' && url.searchParams.get('q') === query)
}

/** Izlog je spreman za klik (hidratisan): dugme korpe tada umesto "Korpa" prikazuje stanje korpe. */
export async function waitForShopReady(page: Page): Promise<void> {
  await expect(page.getByTestId('shop-cart-button')).not.toHaveAttribute('aria-label', 'Korpa')
}

/** Dodaje artikal u korpu iz rezultata pretrage (kartica prelazi u birač količine). */
export async function addFromSearch(page: Page, ref: ProductRef): Promise<Locator> {
  await page.goto('/prodavnica')
  await searchShop(page, ref.query)
  const card = productCard(page, ref.name)
  await expect(card).toBeVisible()
  await waitForShopReady(page)
  await card.getByTestId('shop-add-to-cart').click()
  await expect(card.getByTestId('shop-qty-input')).toBeVisible()
  return card
}

/** Polja kase (id-jevi iz CheckoutForm). */
export async function fillCheckout(page: Page, method: 'kurir' | 'preuzimanje', customer: OrderCustomer = COURIER_CUSTOMER) {
  await page.locator('#checkout-first-name').fill(customer.firstName)
  await page.locator('#checkout-last-name').fill(customer.lastName)
  await page.locator('#checkout-phone').fill(customer.phone)
  if (customer.email) await page.locator('#checkout-email').fill(customer.email)
  if (method === 'kurir') {
    // mesto pre poštanskog broja: izbor mesta sam upisuje broj, a upisan broj ima prednost
    await page.locator('#checkout-city').fill(customer.city || '')
    await page.locator('#checkout-city').press('Escape')
    await page.locator('#checkout-postal-code').fill(customer.postalCode || '')
    await page.locator('#checkout-address').fill(customer.street || '')
    await page.locator('#checkout-house-number').fill(customer.houseNumber || '')
  }
  await page.locator('#checkout-terms').check()
}

/** Posle slanja: stranica praćenja bez tokena u adresi, sa porukom o uspehu. Vraća broj porudžbine. */
export async function expectOrderPlaced(page: Page): Promise<number> {
  await page.waitForURL(/\/prodavnica\/porudzbina\/\d+$/, { timeout: 45 * 1000 })
  expect(page.url()).not.toContain('t=')
  await expect(page.getByTestId('order-success')).toBeVisible()
  await expect(page.getByTestId('order-code').first()).toBeVisible()
  const match = /\/porudzbina\/(\d+)$/.exec(new URL(page.url()).pathname)
  expect(match).toBeTruthy()
  return Number(match ? match[1] : 0)
}

/**
 * Prijava osoblja. Prvi put važi privremena lozinka i sledi obavezna promena; ako je lozinka
 * već promenjena u nekom ranijem testu, koristi se nova. Završava na Pultu (pult-board) ili u
 * Kontrolnoj tabli (admin-nav-pregled).
 */
export async function staffLogin(page: Page, area: 'pult' | 'admin', username: string): Promise<void> {
  const ready = area === 'pult' ? page.getByTestId('pult-board') : page.getByTestId('admin-nav-pregled').first()
  const loginAlert = page.locator('form:has(#staff-username) [role="alert"]')
  const changeForm = page.locator('#pw-new')

  const submit = async (password: string) => {
    await page.locator('#staff-username').fill(username)
    await page.locator('#staff-password').fill(password)
    await page.getByRole('button', { name: 'Prijavi se', exact: true }).click()
    await expect(ready.or(changeForm).or(loginAlert).first()).toBeVisible({ timeout: 30 * 1000 })
  }

  await page.goto(`/${area}/prijava`)
  await submit(STAFF_TEMP_PASSWORD)
  if (await loginAlert.isVisible()) {
    await submit(STAFF_NEW_PASSWORD)
    await expect(loginAlert).toBeHidden()
  }
  if (await changeForm.isVisible()) {
    await page.locator('#pw-current').fill(STAFF_TEMP_PASSWORD)
    await page.locator('#pw-new').fill(STAFF_NEW_PASSWORD)
    await page.locator('#pw-confirm').fill(STAFF_NEW_PASSWORD)
    await page.getByRole('button', { name: 'Postavi lozinku i nastavi' }).click()
  }
  await expect(ready).toBeVisible({ timeout: 30 * 1000 })
}

/** Strana nema horizontalno pomeranje (sadržaj ne izlazi van širine prozora). */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(sizes.scroll, `scrollWidth ${sizes.scroll} > clientWidth ${sizes.client}`).toBeLessThanOrEqual(sizes.client + 1)
}
