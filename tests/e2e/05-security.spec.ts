// Bezbednost: radnica ne ulazi u Kontrolnu tablu, API traži prijavu i isto poreklo,
// a praćenje porudžbine bez tokena izgleda kao nepostojeća porudžbina.
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { BASE_URL, PRODUCTS, createOrder, findProduct, postOrder, staffLogin } from './helpers'

test.describe('bezbednost', () => {
  test('radnica na /admin završava na Pultu', async ({ page }) => {
    await staffLogin(page, 'pult', 'radnice')
    await page.goto('/admin')
    await page.waitForURL((url) => url.pathname === '/pult')
    await expect(page.getByTestId('pult-board')).toBeVisible()
    await page.goto('/admin/proizvodi')
    await page.waitForURL((url) => url.pathname === '/pult')
  })

  test('bez prijave Pult i Kontrolna tabla vode na prijavu (sa povratkom)', async ({ page }) => {
    await page.goto('/admin/porudzbine?status=nova')
    await page.waitForURL((url) => url.pathname === '/admin/prijava')
    expect(new URL(page.url()).searchParams.get('next')).toBe('/admin/porudzbine?status=nova')
    await expect(page.locator('#staff-username')).toBeVisible()
    await page.goto('/pult')
    await page.waitForURL((url) => url.pathname === '/pult/prijava')
    await expect(page.locator('#staff-username')).toBeVisible()
  })

  test('statistika bez prijave vraća 401', async ({ playwright }) => {
    const anonymous = await playwright.request.newContext({ baseURL: BASE_URL })
    try {
      const res = await anonymous.get('/api/admin/statistika?period=30d')
      expect(res.status()).toBe(401)
      const body = await res.json()
      expect(body.ok).toBe(false)
      const pult = await anonymous.get('/api/pult/porudzbine?status=nova')
      expect(pult.status()).toBe(401)
    } finally {
      await anonymous.dispose()
    }
  })

  test('porudžbina sa drugog sajta se odbija (403)', async ({ request }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    const res = await postOrder(request, {
      method: 'kurir',
      items: [{ productId: tea.id, quantity: 1 }],
      origin: 'https://napadac.example',
    })
    expect(res.status).toBe(403)
    expect(res.body && res.body.error && res.body.error.code).toBe('BAD_ORIGIN')
  })

  test('ključ pokušaja i očekivani iznos ne dozvoljavaju duplu ni pogrešnu porudžbinu', async ({ request }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    const items = [{ productId: tea.id, quantity: 1 }]
    const idempotencyKey = randomUUID()
    // sopstvena adresa klijenta, da test ne troši kvotu porudžbina ostalih testova
    const clientIp = '198.51.100.23'

    // ukupno sa dostavom koje kupac nije video (npr. promenjena cena dostave) → porudžbina se ne pravi
    const wrongTotal = await postOrder(request, { method: 'kurir', items, idempotencyKey, clientIp, expectedTotal: 1 })
    expect(wrongTotal.status).toBe(409)
    expect(wrongTotal.body.error.code).toBe('PRICE_CHANGED')

    // odbijen pokušaj ne zauzima ključ; isti zahtev posle uspeha vraća istu porudžbinu
    const first = await postOrder(request, { method: 'kurir', items, idempotencyKey, clientIp })
    expect(first.status).toBe(201)
    expect(first.body.data.linked).toBe(false)
    const repeated = await postOrder(request, { method: 'kurir', items, idempotencyKey, clientIp })
    expect(repeated.status).toBe(200)
    expect(repeated.body.data.code).toBe(first.body.data.code)

    // isti ključ sa izmenjenim podacima (kupac posle prekida veze promeni količinu) → nema druge porudžbine
    const changed = await postOrder(request, {
      method: 'kurir',
      items: [{ productId: tea.id, quantity: 2 }],
      idempotencyKey,
      clientIp,
    })
    expect(changed.status).toBe(409)
    expect(changed.body.error.code).toBe('IDEMPOTENCY_CONFLICT')
  })

  test('praćenje bez tokena prikazuje "nije pronađena"', async ({ request, browser }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    const order = await createOrder(request, { method: 'kurir', items: [{ productId: tea.id, quantity: 1 }] })
    const stranger = await browser.newContext({ baseURL: BASE_URL })
    try {
      const page = await stranger.newPage()
      const notFound = page.getByRole('heading', { name: 'Porudžbina nije pronađena' })
      // (sa loading.tsx granicom Next može da pošalje 200 pre notFound(), pa se proverava sadržaj)
      await page.goto(`/prodavnica/porudzbina/${order.code}`)
      await expect(notFound).toBeVisible()
      await expect(page.getByTestId('order-code')).toHaveCount(0)
      // pogrešan token ispravnog oblika (24 znaka): middleware ga prebacuje u kolačić i čisti adresu
      await page.goto(`/prodavnica/porudzbina/${order.code}?t=pogresantoken_12345678ab`)
      await page.waitForURL(new RegExp(`/prodavnica/porudzbina/${order.code}$`))
      await expect(notFound).toBeVisible()
      await expect(page.getByTestId('order-code')).toHaveCount(0)
    } finally {
      await stranger.close()
    }
  })
})
