// UNA Pult: prijava radnica (prvi put obavezna nova lozinka) → tabla → porudžbina → preuzimanje,
// pakovanje svih stavki, "Spakovano", "Predato kuriru" → kupac na stranici praćenja vidi "Poslata".
import { expect, test } from '@playwright/test'
import { BASE_URL, PRODUCTS, createOrder, findProduct, staffLogin, trackingUrl } from './helpers'

test.describe('Pult', () => {
  test('radnica vodi porudžbinu od nove do predate kuriru', async ({ page, request, browser }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    const quinoa = await findProduct(request, PRODUCTS.search)
    const order = await createOrder(request, {
      method: 'kurir',
      items: [
        { productId: tea.id, quantity: 1 },
        { productId: quinoa.id, quantity: 2 },
      ],
    })

    await staffLogin(page, 'pult', 'radnice')
    const board = page.getByTestId('pult-board')
    await expect(board).toBeVisible()
    await page.getByTestId('pult-tab-nova').click()
    const card = page.locator(`[data-testid="pult-order-card"][data-code="${order.code}"]`)
    await expect(card).toBeVisible()
    await card.click()
    await page.waitForURL(`**/pult/porudzbina/${order.code}`)

    const next = page.getByTestId('pult-next-action')
    await expect(next).toHaveText(/Preuzmi porudžbinu/)
    await next.click()
    await expect(next).toHaveText(/Spakovano/)

    const picks = page.locator('[data-testid^="pick-item-"]')
    await expect(picks).toHaveCount(2)
    const count = await picks.count()
    for (let i = 0; i < count; i += 1) {
      const pick = picks.nth(i)
      await pick.click()
      await expect(pick).toHaveAttribute('aria-checked', 'true')
    }

    await next.click()
    await expect(next).toHaveText(/Predato kuriru/)
    // roba ne izlazi iz radnje bez iskucanog računa: Pult to pita pre predaje
    await next.click()
    await page.getByRole('button', { name: 'Iskucan je' }).click()
    await expect(next).toHaveText(/Isporučeno/)

    // kupac (bez prijave) otvara link za praćenje iz potvrde
    const customer = await browser.newContext({ baseURL: BASE_URL })
    try {
      const tracking = await customer.newPage()
      await tracking.goto(trackingUrl(order.code, order.token))
      await tracking.waitForURL(new RegExp(`/prodavnica/porudzbina/${order.code}$`))
      await expect(tracking.getByTestId('order-status')).toContainText('Poslata')
      await expect(tracking.getByTestId('order-code').first()).toBeVisible()
    } finally {
      await customer.close()
    }
  })

  test('zvuk i štampa su dostupni na Pultu', async ({ page }) => {
    await staffLogin(page, 'pult', 'radnice')
    await expect(page.getByTestId('pult-sound-toggle')).toBeVisible()
    const firstCard = page.getByTestId('pult-order-card').first()
    await page.getByTestId('pult-tab-sve').click()
    await expect(firstCard).toBeVisible()
    await firstCard.click()
    await expect(page.getByTestId('pult-print')).toBeVisible()
  })
})
