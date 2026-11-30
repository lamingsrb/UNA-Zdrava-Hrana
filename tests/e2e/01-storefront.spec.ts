// Izlog: početna, kategorija, pretraga, strana proizvoda, korpa (fioka), birač količine, artikal na meru.
import { expect, test } from '@playwright/test'
import { PRODUCTS, addFromSearch, findProduct, productCard, searchShop, waitForShopReady } from './helpers'

test.describe('izlog prodavnice', () => {
  test('početna prikazuje kategorije i proizvode', async ({ page }) => {
    await page.goto('/prodavnica')
    await expect(page.getByTestId('shop-category-card').first()).toBeVisible()
    await expect(page.getByTestId('shop-product-card').first()).toBeVisible()
    await expect(page.getByTestId('shop-search-input')).toBeVisible()
    await expect(page.getByTestId('shop-cart-button')).toBeVisible()
  })

  test('neaktivan artikal se ne nalazi pretragom', async ({ page }) => {
    await page.goto('/prodavnica')
    await searchShop(page, 'neaktivan')
    await expect(page.getByTestId('shop-product-card')).toHaveCount(0)
  })

  test('kategorija vodi na listu svojih proizvoda', async ({ page }) => {
    await page.goto('/prodavnica')
    const first = page.getByTestId('shop-category-card').first()
    await first.click()
    await page.waitForURL(/\/prodavnica\/kategorija\/[a-z0-9-]+/)
    await expect(page.getByTestId('shop-product-card').first()).toBeVisible()
  })

  test('pretraga nalazi artikal, a strana proizvoda prikazuje cenu', async ({ page, request }) => {
    await page.goto('/prodavnica')
    await searchShop(page, PRODUCTS.search.query)
    const card = productCard(page, PRODUCTS.search.name)
    await expect(card).toBeVisible()

    const product = await findProduct(request, PRODUCTS.search)
    await card.getByRole('link', { name: PRODUCTS.search.name, exact: true }).click()
    await page.waitForURL(`**/prodavnica/proizvod/${product.slug}`)
    await expect(page.getByTestId('shop-product-price')).toContainText(String(PRODUCTS.search.price))
    await expect(page.getByRole('heading', { level: 1 })).toContainText(PRODUCTS.search.name)
  })

  test('dodavanje u korpu, birač količine i fioka korpe', async ({ page }) => {
    const card = await addFromSearch(page, PRODUCTS.search)
    await expect(page.getByTestId('cart-added-notice')).toBeVisible()

    await card.getByTestId('shop-qty-plus').click()
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('2')
    await card.getByTestId('shop-qty-plus').click()
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('3')
    await card.getByTestId('shop-qty-minus').click()
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('2')

    await page.getByTestId('shop-cart-button').click()
    const drawer = page.getByTestId('cart-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer.getByTestId('cart-line')).toHaveCount(1)
    // 2 × 459 RSD
    await expect(drawer.getByTestId('cart-subtotal')).toContainText('918')
    await expect(drawer.getByTestId('cart-checkout-link')).toBeVisible()

    // korpa preživljava ponovno učitavanje (čuva se u pregledaču); dugme je spremno kad prikaže broj
    await page.reload()
    await waitForShopReady(page)
    await page.getByTestId('shop-cart-button').click()
    await expect(page.getByTestId('cart-drawer').getByTestId('cart-line')).toHaveCount(1)
  })

  test('artikal na meru ide u koracima od 100 g', async ({ page }) => {
    const card = await addFromSearch(page, PRODUCTS.kg)
    await expect(card).toContainText('cena po kg')
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('100 g')
    await card.getByTestId('shop-qty-plus').click()
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('200 g')

    await page.getByTestId('shop-cart-button').click()
    // 0,2 kg × 1.890 RSD = 378 RSD
    await expect(page.getByTestId('cart-drawer').getByTestId('cart-subtotal')).toContainText('378')
  })

  test('artikla kog nema na stanju ne može da se doda', async ({ page }) => {
    await page.goto('/prodavnica')
    await searchShop(page, 'borovnice')
    const card = productCard(page, 'Test sok od borovnice 0,75 l')
    await expect(card).toBeVisible()
    await expect(card.getByTestId('shop-add-to-cart')).toHaveCount(0)
    await expect(card.getByRole('button', { name: 'Trenutno nema' })).toBeDisabled()
  })
})
