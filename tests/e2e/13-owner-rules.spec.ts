// Pravila koja vlasnik zadaje, a kupac i radnica ih osete: korak prodaje na komad, privremena lozinka,
// papir uz paket i dnevnik koji pamti i porudžbine.
import { expect, test } from '@playwright/test'
import { BASE_URL, PRODUCTS, createOrder, findProduct, postOrder, sameOriginHeaders, staffLogin } from './helpers'

test.describe('pravila vlasnika', () => {
  test('roba koja ide po tri ne može da se poruči u četiri', async ({ page, request }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    await staffLogin(page, 'admin', 'lazar')
    const path = `/api/admin/proizvodi/${tea.id}`
    const before = (await (await page.request.get(path)).json()).data
    const old = before.product || before
    const patch = (data: unknown) => page.request.patch(path, { headers: sameOriginHeaders(), data })
    expect((await patch({ qtyStep: 3, minQty: 3 })).status()).toBe(200)
    try {
      const quote = async (quantity: number) =>
        (await (await request.post('/api/prodavnica/korpa', { headers: sameOriginHeaders(), data: { lines: [{ productId: tea.id, quantity }] } })).json()).data.lines[0]
      expect(await quote(4)).toMatchObject({ problem: 'quantity', suggestedQuantity: 3, min: 3 })
      expect((await quote(6)).problem).toBeNull()
      const refused = await postOrder(request, { method: 'preuzimanje', items: [{ productId: tea.id, quantity: 4 }] })
      expect(refused.status).toBe(400)
      expect(refused.body.error.message).toContain('po 3')
    } finally {
      expect((await patch({ qtyStep: old.qtyStep, minQty: old.minQty })).status()).toBe(200)
    }
  })

  test('kupac privremenu lozinku menja svojom pre nego što nastavi', async ({ page, browser }) => {
    const email = `zaboravio.${Date.now()}@example.com`
    const created = await page.request.post('/api/prodavnica/nalog/registracija', {
      headers: sameOriginHeaders(),
      data: { email, password: 'Prva-lozinka-2026', firstName: 'Zaboravni', lastName: 'Kupac', phone: '063 555 1212', termsAccepted: true },
    })
    expect(created.status(), await created.text()).toBeLessThan(300)

    const owner = await browser.newContext({ baseURL: BASE_URL })
    let temporary = ''
    try {
      const ownerPage = await owner.newPage()
      await staffLogin(ownerPage, 'admin', 'lazar')
      const found = (await (await ownerPage.request.get(`/api/admin/kupci?q=${encodeURIComponent(email)}`)).json()).data
      const customer = (found.items || found.customers)[0]
      const reset = await ownerPage.request.post(`/api/admin/kupci/${customer.id}`, { headers: sameOriginHeaders(), data: { action: 'reset_password' } })
      temporary = (await reset.json()).data.temporaryPassword
    } finally {
      await owner.close()
    }
    expect(temporary.length).toBeGreaterThan(7)

    await page.goto('/prodavnica/nalog/prijava')
    await page.locator('#login-email').fill(email)
    await page.locator('#login-password').fill(temporary)
    await page.getByTestId('login-form').getByRole('button', { name: 'Prijavite se' }).click()
    await page.waitForURL('**/prodavnica/nalog')
    await expect(page.getByRole('heading', { name: 'Izaberite svoju lozinku' })).toBeVisible()
    await expect(page.getByTestId('account-orders')).toHaveCount(0)
    await page.locator('#account-pw-current').fill(temporary)
    await page.locator('#account-pw-new').fill('Moja-nova-lozinka-2026')
    await page.locator('#account-pw-confirm').fill('Moja-nova-lozinka-2026')
    await page.getByRole('button', { name: 'Promeni lozinku' }).click()
    await expect(page.getByTestId('account-orders')).toBeVisible()
  })

  test('uz otpremnicu ide i list sa pravima kupca, a dnevnik pamti ko je preuzeo porudžbinu', async ({ page, request, browser }) => {
    const tea = await findProduct(request, PRODUCTS.kom)
    const placed = await createOrder(request, { method: 'kurir', items: [{ productId: tea.id, quantity: 1 }] })
    await staffLogin(page, 'pult', 'radnice')
    const moved = await page.request.post(`/api/pult/porudzbine/${placed.code}`, { headers: sameOriginHeaders(), data: { action: 'set_status', from: 'nova', to: 'u_pripremi', reason: null } })
    expect(moved.status()).toBe(200)
    await page.goto(`/pult/porudzbina/${placed.code}/otpremnica`)
    const sheet = page.getByTestId('pult-rights-sheet')
    await expect(sheet).toContainText('14 dana')
    await expect(sheet).toContainText('Obrazac za odustanak')
    await expect(sheet).toContainText(String(placed.code))

    const owner = await browser.newContext({ baseURL: BASE_URL })
    try {
      const ownerPage = await owner.newPage()
      await staffLogin(ownerPage, 'admin', 'lazar')
      await ownerPage.goto('/admin/dnevnik?entity=order')
      const row = ownerPage.getByTestId('admin-audit-row').filter({ hasText: 'Promena statusa' }).first()
      await expect(row).toContainText('Nova → U pripremi')
      await expect(ownerPage.getByTestId('admin-audit-row').filter({ hasText: 'Porudžbina primljena' }).first()).toBeVisible()
    } finally {
      await owner.close()
    }
  })
})
