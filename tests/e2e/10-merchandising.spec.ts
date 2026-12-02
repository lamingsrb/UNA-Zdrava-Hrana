import { expect, test } from '@playwright/test'
import { PRODUCTS, addFromSearch, expectNoHorizontalOverflow, findProduct, postOrder, sameOriginHeaders, staffLogin } from './helpers'

test('mobilni izlog, dopune korpe i alternative proizvoda', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 667 })
  await page.goto('/prodavnica')
  const dock = page.getByRole('navigation', { name: 'Brzi pristup prodavnici' })
  await expect(dock).toBeVisible()
  await dock.getByRole('link', { name: 'Akcije' }).click()
  await expect(page.getByRole('heading', { name: 'Akcije', exact: true })).toBeVisible()
  await expect(page.getByTestId('shop-product-card').first()).toBeVisible()
  await expectNoHorizontalOverflow(page)
  const manifest = await request.get('/prodavnica/manifest.webmanifest')
  expect(manifest.status()).toBe(200)
  expect((await manifest.json()).display).toBe('standalone')

  const tea = await findProduct(request, PRODUCTS.kom)
  await page.goto(`/prodavnica/proizvod/${tea.slug}`)
  await expect(page.getByRole('heading', { name: 'Dobro ide uz ovaj proizvod' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Povoljniji izbor' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Viši cenovni rang' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await addFromSearch(page, PRODUCTS.kom)
  await dock.getByRole('button', { name: /Korpa/ }).click()
  const drawer = page.getByTestId('cart-drawer')
  const addOns = drawer.getByTestId('cart-add-ons')
  await expect(addOns).toBeVisible()
  await addOns.getByRole('button').first().click()
  await expect(drawer.getByTestId('cart-line')).toHaveCount(2)
  await expect(drawer.getByTestId('cart-checkout-link')).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('Founder kontroliše akcijsku cenu i preporučenu kategoriju', async ({ page, request }) => {
  await staffLogin(page, 'admin', 'lazar')
  await expect(page.getByTestId('founder-shop-controls')).toBeVisible()
  const tea = await findProduct(request, PRODUCTS.kom)
  const endpoint = `/api/admin/proizvodi/${tea.id}`
  await page.goto(`/admin/proizvodi/${tea.id}`)
  await expect(page.locator('#p-promotion')).toBeVisible()
  await expect(page.locator('#p-recommendation')).toBeVisible()
  const category = await page.locator('#p-recommendation option').filter({ hasText: 'Ulja i sirće' }).getAttribute('value')
  expect(Number(category)).toBeGreaterThan(0)

  const save = await page.request.patch(endpoint, {
    headers: sameOriginHeaders(), data: { promotionPrice: 159, recommendationCategoryId: Number(category) },
  })
  expect(save.status()).toBe(200)
  try {
    await page.goto('/admin/proizvodi?akcije=1')
    await expect(page.locator(`[data-testid="admin-product-row"][data-product-id="${tea.id}"]`)).toBeVisible()
    await page.goto(`/prodavnica/proizvod/${tea.slug}`)
    await expect(page.getByTestId('shop-product-price')).toContainText('159')

    const pairings = await request.post('/api/prodavnica/preporuke', {
      headers: sameOriginHeaders(), data: { ids: [tea.id], courier: true },
    })
    expect(pairings.status()).toBe(200)
    const { data } = await pairings.json()
    expect(data.length).toBeGreaterThan(0)
    expect(data.every((item: { categorySlug: string }) => item.categorySlug === 'ulja-i-sirce')).toBe(true)

    const order = await postOrder(request, {
      method: 'preuzimanje', items: [{ productId: tea.id, quantity: 3 }],
      expectedSubtotal: 477, expectedTotal: 477, clientIp: '192.0.2.55',
    })
    expect(order.status).toBe(201)

    const change = await page.request.patch(endpoint, { headers: sameOriginHeaders(), data: { price: 149 } })
    expect(change.status()).toBe(200)
    expect((await findProduct(request, PRODUCTS.kom)).price).toBe(149)
  } finally {
    const reset = await page.request.patch(endpoint, {
      headers: sameOriginHeaders(), data: { price: tea.price, promotionPrice: null, recommendationCategoryId: null },
    })
    expect(reset.status()).toBe(200)
  }
})
