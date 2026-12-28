// Raspored: navigacija zaglavlja u jednom redu na 1024/1280/1440 px i prodavnica bez
// horizontalnog pomeranja na telefonu od 360 px.
import { expect, test, type Page } from '@playwright/test'
import { PRODUCTS, addFromSearch, expectNoHorizontalOverflow, findProduct } from './helpers'

async function expectHeaderOneRow(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Glavna navigacija' })
  await expect(nav).toBeVisible()
  const items = nav.locator('div.lg\\:flex > a')
  const count = await items.count()
  const boxes: Array<{ y: number; height: number; text: string }> = []
  for (let i = 0; i < count; i += 1) {
    const item = items.nth(i)
    // poslednji linkovi se na užem ekranu namerno ne prikazuju
    if (!(await item.isVisible())) continue
    const box = await item.boundingBox()
    if (box) boxes.push({ y: box.y + box.height / 2, height: box.height, text: (await item.innerText()).trim() })
  }
  expect(boxes.length).toBeGreaterThan(3)
  const first = boxes[0]
  for (const b of boxes) {
    // svi linkovi na istoj visini (jedan red) i nijedan se ne prelama u dva reda
    expect(Math.abs(b.y - first.y), `"${b.text}" nije u istom redu`).toBeLessThanOrEqual(6)
    expect(b.height, `"${b.text}" se prelama`).toBeLessThanOrEqual(52)
  }
}

test.describe('raspored', () => {
  for (const width of [1024, 1280, 1440]) {
    test(`zaglavlje u jednom redu na ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await expectHeaderOneRow(page)
      await expectNoHorizontalOverflow(page)
      await page.goto('/prodavnica')
      await expectHeaderOneRow(page)
      await expectNoHorizontalOverflow(page)
    })
  }

  test('prodavnica na 360 px bez horizontalnog pomeranja', async ({ page, request }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/prodavnica')
    await expect(page.getByTestId('shop-product-card').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)

    const product = await findProduct(request, PRODUCTS.search)
    await page.goto(`/prodavnica/proizvod/${product.slug}`)
    await expect(page.getByTestId('shop-product-price')).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await addFromSearch(page, PRODUCTS.kg)
    await expectNoHorizontalOverflow(page)
    await page.goto('/prodavnica/korpa')
    await expect(page.getByTestId('cart-line')).toHaveCount(1)
    await expectNoHorizontalOverflow(page)
    await page.goto('/prodavnica/porudzbina?nacin=kurir')
    await expect(page.getByTestId('checkout-form')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
