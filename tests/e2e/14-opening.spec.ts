// Prodavnica pre zvaničnog otvaranja: sve se razgleda, ništa ne može da se poruči, a svaka strana to lepo kaže.
// Menja podešavanja koja dele svi testovi, pa ih na kraju vraća.
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import {
  BASE_URL,
  COURIER_CUSTOMER,
  PRODUCTS,
  addFromSearch,
  expectNoHorizontalOverflow,
  findProduct,
  postOrder,
  sameOriginHeaders,
  staffLogin,
  waitForShopReady,
} from './helpers'

const SOON = 'Online prodavnica još nije zvanično puštena u rad i ne prima porudžbine.'

async function saveSettings(page: Page) {
  const saved = page.waitForResponse((res) => res.url().indexOf('/api/admin/podesavanja') >= 0 && res.request().method() === 'PUT')
  await page.getByTestId('admin-settings-save').click()
  const res = await saved
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data.settings
}

/** Vlasnik u Podešavanjima bira šta kupci vide; `null` otvara prodavnicu. */
async function choose(page: Page, reason: 'Uskoro otvaramo' | 'Kratka pauza' | null, message = '') {
  await page.goto('/admin/podesavanja')
  const toggle = page.getByTestId('admin-settings-store-open')
  await expect(toggle).toBeVisible()
  if ((await toggle.getAttribute('aria-checked')) !== String(reason === null)) await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', String(reason === null))
  if (reason) await page.getByText(reason, { exact: true }).click()
  await page.locator('#settings-closed-message').fill(message)
  return saveSettings(page)
}

test.describe('pre zvaničnog otvaranja', () => {
  test('kupac razgleda i puni korpu, a poručivanje je zatvoreno svuda', async ({ page, browser, request }) => {
    test.slow()
    const tea = await findProduct(request, PRODUCTS.kom)
    await staffLogin(page, 'admin', 'lazar')
    const phone = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })
    const shop = await phone.newPage()
    const desktop = await browser.newContext({ baseURL: BASE_URL })
    const wide = await desktop.newPage()
    try {
      const saved = await choose(page, 'Uskoro otvaramo')
      expect(saved).toMatchObject({ storeOpen: false, closedReason: 'uskoro', closedMessage: null })

      // ista traka na vrhu svake strane, i na uskom telefonu bez vodoravnog pomeranja
      for (const path of ['/prodavnica', '/prodavnica?sve=1', '/prodavnica/kategorije', `/prodavnica/proizvod/${tea.slug}`, '/prodavnica/korpa', '/prodavnica/porudzbina', '/prodavnica/nalog/prijava', '/prodavnica/uslovi']) {
        await shop.goto(path)
        const bar = shop.getByTestId('shop-store-closed')
        await expect(bar, path).toBeVisible()
        await expect(bar, path).toHaveAttribute('data-reason', 'uskoro')
        await expect(bar, path).toContainText(`Uskoro otvaramo! ${SOON}`)
        expect((await bar.boundingBox())?.y, path).toBe(0)
        await expectNoHorizontalOverflow(shop)
      }

      // početna najavljuje otvaranje umesto teme sezone
      await shop.goto('/prodavnica')
      await expect(shop.getByTestId('shop-opening').getByRole('heading', { name: 'Još malo pa otvaramo' })).toBeVisible()
      await expect(shop.getByRole('heading', { name: 'Kad otvorimo' })).toBeAttached()
      // naslov, tekst i dugmad ne smeju da budu odsečeni ni kad je kartica niska, a kolona uska
      for (const width of [320, 390, 768, 1024, 1100, 1152, 1280]) {
        await wide.setViewportSize({ width, height: 800 })
        if (width === 320) await wide.goto('/prodavnica')
        const cut = await wide.getByTestId('shop-opening').evaluate((card) => {
          const box = card.getBoundingClientRect()
          return Array.from(card.querySelectorAll('h2, p, a')).filter((el) => {
            const r = el.getBoundingClientRect()
            return r.height > 0 && (r.top < box.top + 8 || r.bottom > box.bottom - 8 || r.right > box.right - 8)
          }).length
        })
        expect(cut, `${width}px`).toBe(0)
      }

      // pretraživač ne dobija ponudu koju niko ne može da kupi preko sajta
      const html = await (await request.get(`/prodavnica/proizvod/${tea.slug}`)).text()
      expect(html).toContain('https://schema.org/InStoreOnly')
      expect(html).not.toContain('https://schema.org/InStock')

      // korpa radi i čeka, a dugme za poručivanje ne vodi nikuda
      await addFromSearch(shop, PRODUCTS.kom)
      await expect(shop.getByTestId('cart-added-notice')).toContainText('Sačuvano u korpi')
      // ne kroz obaveštenje: ono se samo sklanja, a preopterećena mašina ne stigne da ga dodirne
      await shop.getByTestId('mobile-cart-bar').click()
      const drawer = shop.getByTestId('cart-drawer')
      await expect(drawer.getByTestId('cart-store-closed')).toContainText('Korpa vas čeka do otvaranja')
      const order = drawer.getByTestId('cart-checkout-link')
      await expect(order).toBeDisabled()
      await expect(order).toHaveText('Poručivanje uskoro')
      await expect(drawer.getByTestId('cart-blockers')).toHaveCount(0)

      // ko ipak otvori stranu porudžbine, ne upisuje podatke uzalud
      await shop.goto('/prodavnica/porudzbina?nacin=kurir')
      await expect(shop.getByTestId('checkout-store-closed')).toContainText('Još malo pa otvaramo')
      await expect(shop.getByTestId('checkout-form')).toHaveCount(0)
      await expect(shop.locator('input[name="firstName"]')).toHaveCount(0)

      // ni direktan zahtev ne pravi porudžbinu
      for (const method of ['kurir', 'preuzimanje'] as const) {
        const refused = await postOrder(request, { method, items: [{ productId: tea.id, quantity: 1 }] })
        expect(refused.status).toBe(409)
        expect(refused.body.error).toMatchObject({ code: 'STORE_CLOSED', message: SOON })
      }

      // radnica i dalje može da upiše porudžbinu koju prima telefonom
      const byPhone = await page.request.post('/api/pult/nova', {
        headers: sameOriginHeaders(),
        data: {
          idempotencyKey: randomUUID(),
          deliveryMethod: 'preuzimanje',
          customer: { firstName: COURIER_CUSTOMER.firstName, lastName: COURIER_CUSTOMER.lastName, phone: COURIER_CUSTOMER.phone },
          items: [{ productId: tea.id, quantity: 1 }],
          termsAccepted: true,
        },
      })
      expect(byPhone.status(), await byPhone.text()).toBe(201)
    } finally {
      await choose(page, null)
      await phone.close()
      await desktop.close()
    }
  })

  test('kratka pauza ima svoj tekst, a otvaranje vraća kasu', async ({ page, browser }) => {
    test.slow()
    await staffLogin(page, 'admin', 'lazar')
    const visitor = await browser.newContext({ baseURL: BASE_URL })
    const shop = await visitor.newPage()
    // zaseban kupac za pomeranje sata: lažni sat zaustavlja i animacije na strani
    const waiting = await browser.newContext({ baseURL: BASE_URL })
    const left = await waiting.newPage()
    try {
      const message = 'Radimo popis, porudžbine ponovo primamo u ponedeljak.'
      expect(await choose(page, 'Kratka pauza', message)).toMatchObject({ storeOpen: false, closedReason: 'pauza', closedMessage: message })
      await shop.goto('/prodavnica')
      const bar = shop.getByTestId('shop-store-closed')
      await expect(bar).toHaveAttribute('data-reason', 'pauza')
      await expect(bar).toContainText(`Porudžbine trenutno ne primamo. ${message}`)
      await expect(shop.getByTestId('shop-opening')).toHaveCount(0)
      await shop.goto('/prodavnica/porudzbina')
      await expect(shop.getByTestId('checkout-store-closed')).toContainText(message)
      await left.clock.install()
      await left.goto('/prodavnica')
      await expect(left.getByTestId('shop-store-closed')).toBeVisible()
      await waitForShopReady(left)
    } finally {
      // posle otvaranja je svako sledeće zatvaranje pauza, a ne najava otvaranja
      expect(await choose(page, null)).toMatchObject({ storeOpen: true, closedReason: 'pauza', closedMessage: null })
    }
    // kome je strana ostala otvorena, obaveštenje nestaje samo, najkasnije za minut
    await left.clock.fastForward(61000)
    await expect(left.getByTestId('shop-store-closed')).toHaveCount(0)
    await waiting.close()
    await shop.goto('/prodavnica')
    await expect(shop.getByTestId('shop-store-closed')).toHaveCount(0)
    await expect(shop.getByTestId('shop-opening')).toHaveCount(0)
    await waitForShopReady(shop)
    await addFromSearch(shop, PRODUCTS.kom)
    await shop.goto('/prodavnica/porudzbina')
    await expect(shop.getByTestId('checkout-form')).toBeVisible()
    await visitor.close()
  })
})
