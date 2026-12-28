// Kontrolna tabla: prijava vlasnika (obavezna nova lozinka) → Pregled sa KPI pločicama →
// izmena cene u listi proizvoda → nova cena u izlogu → zatvaranje prodavnice (kasa vraća
// STORE_CLOSED) → ponovno otvaranje. Ide poslednja: menja stanje koje drugi testovi koriste.
import { expect, test, type Page } from '@playwright/test'
import { PRODUCTS, createOrder, findProduct, postOrder, staffLogin } from './helpers'

async function setStoreOpen(page: Page, open: boolean) {
  await page.goto('/admin/podesavanja')
  await expect(page.getByTestId('admin-settings-form')).toBeVisible()
  const toggle = page.getByTestId('admin-settings-store-open')
  if ((await toggle.getAttribute('aria-checked')) !== String(open)) {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', String(open))
  }
  const saved = page.waitForResponse(
    (res) => res.url().indexOf('/api/admin/podesavanja') >= 0 && res.request().method() === 'PUT',
  )
  await page.getByTestId('admin-settings-save').click()
  expect((await saved).status()).toBe(200)
}

test.describe('Kontrolna tabla', () => {
  test('Pregled, cena proizvoda i zatvaranje prodavnice', async ({ page, request }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    await createOrder(request, { method: 'kurir', items: [{ productId: tea.id, quantity: 1 }] })
    await staffLogin(page, 'admin', 'lazar')

    // Pregled
    await page.goto('/admin')
    for (const key of ['revenue', 'orders', 'aov', 'items', 'customers']) {
      await expect(page.getByTestId(`admin-kpi-${key}`)).toBeVisible()
    }
    await expect(page.getByTestId('admin-chart-daily')).toBeVisible()
    await page.getByTestId('admin-period-7d').click()
    await expect(page.getByTestId('admin-period-7d')).toHaveAttribute('aria-pressed', 'true')
    await page.waitForURL((url) => url.searchParams.get('period') === '7d')
    // statistika broji porudžbinu sa početka testa (API deli sesiju sa stranicom)
    const statsRes = await page.request.get('/api/admin/statistika?period=7d')
    expect(statsRes.status()).toBe(200)
    const stats = await statsRes.json()
    expect(stats.data.kpis.orders.current).toBeGreaterThan(0)
    expect(stats.data.allTimeOrders).toBeGreaterThan(0)
    await expect(page.getByTestId('admin-readiness')).toBeVisible()

    // cena u listi proizvoda → izlog
    const honey = await findProduct(request, PRODUCTS.price)
    await page.goto(`/admin/proizvodi?q=${encodeURIComponent(PRODUCTS.price.query)}`)
    await expect(page.getByTestId('admin-products-table')).toBeVisible()
    const row = page.locator(`[data-testid="admin-product-row"][data-product-id="${honey.id}"]`)
    await expect(row).toBeVisible()
    const price = row.getByTestId('admin-product-price')
    const patched = page.waitForResponse(
      (res) => res.url().indexOf(`/api/admin/proizvodi/${honey.id}`) >= 0 && res.request().method() === 'PATCH',
    )
    await price.fill('975')
    await price.press('Enter')
    expect((await patched).status()).toBe(200)

    await page.goto(`/prodavnica/proizvod/${honey.slug}`)
    await expect(page.getByTestId('shop-product-price')).toContainText('975')

    // zatvaranje prodavnice: izlog prikazuje obaveštenje, a kasa odbija porudžbinu
    await setStoreOpen(page, false)
    try {
      await page.goto('/prodavnica')
      await expect(page.getByTestId('shop-store-closed')).toBeVisible()
      const closed = await postOrder(request, { method: 'kurir', items: [{ productId: tea.id, quantity: 1 }] })
      expect(closed.status).toBe(409)
      expect(closed.body && closed.body.error && closed.body.error.code).toBe('STORE_CLOSED')
    } finally {
      await setStoreOpen(page, true)
    }
    await page.goto('/prodavnica')
    await expect(page.getByTestId('shop-product-card').first()).toBeVisible()
    await expect(page.getByTestId('shop-store-closed')).toHaveCount(0)
  })

  test('ostale strane Kontrolne table se otvaraju', async ({ page }) => {
    await staffLogin(page, 'admin', 'lazar')
    const pages: Array<{ path: string; testId: string }> = [
      { path: '/admin/porudzbine?status=sve', testId: 'admin-orders-table' },
      { path: '/admin/kategorije', testId: 'admin-categories-list' },
      { path: '/admin/kupci', testId: 'admin-customers-table' },
      { path: '/admin/tim', testId: 'admin-team-table' },
      { path: '/admin/dnevnik', testId: 'admin-audit-table' },
      { path: '/admin/proizvodi/fotografisanje', testId: 'admin-quick-photo' },
    ]
    for (const p of pages) {
      await page.goto(p.path)
      await expect(page.getByTestId(p.testId), p.path).toBeVisible()
    }
    await page.goto('/admin/tim')
    await expect(page.getByTestId('admin-team-add')).toBeVisible()
  })
})
