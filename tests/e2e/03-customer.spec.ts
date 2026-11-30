// Nalog kupca: registracija → odjava → prijava → porudžbina iz naloga → lista porudžbina u nalogu.
import { expect, test } from '@playwright/test'
import { COURIER_CUSTOMER, PRODUCTS, addFromSearch, expectOrderPlaced, fillCheckout } from './helpers'

test.describe('nalog kupca', () => {
  test('registracija, prijava i porudžbine u nalogu', async ({ page }) => {
    const email = `kupac.${Date.now()}@example.com`
    const password = 'Kupac-probna-2026'

    await page.goto('/prodavnica/nalog/registracija')
    const register = page.getByTestId('register-form')
    await expect(register).toBeVisible()
    await page.locator('#register-first-name').fill('Probna')
    await page.locator('#register-last-name').fill('Kupčević')
    await page.locator('#register-email').fill(email)
    await page.locator('#register-phone').fill('063 222 3344')
    await page.locator('#register-password').fill(password)
    await page.locator('#register-terms').check()
    await register.getByRole('button', { name: 'Napravite nalog' }).click()
    await page.waitForURL('**/prodavnica/nalog')
    await expect(page.getByTestId('account-orders')).toBeVisible()

    await page.getByTestId('account-logout').click()
    await page.waitForURL((url) => url.pathname === '/prodavnica')

    await page.goto('/prodavnica/nalog/prijava')
    const login = page.getByTestId('login-form')
    await expect(login).toBeVisible()
    await page.locator('#login-email').fill(email)
    await page.locator('#login-password').fill(password)
    await login.getByRole('button', { name: 'Prijavite se' }).click()
    await page.waitForURL('**/prodavnica/nalog')
    const orders = page.getByTestId('account-orders')
    await expect(orders).toBeVisible()
    await expect(orders.locator('[data-order-code]')).toHaveCount(0)

    // porudžbina prijavljenog kupca se vezuje za nalog
    await addFromSearch(page, PRODUCTS.search)
    await page.goto('/prodavnica/porudzbina?nacin=kurir')
    await expect(page.getByTestId('checkout-form')).toBeVisible()
    await fillCheckout(page, 'kurir', { ...COURIER_CUSTOMER, firstName: 'Probna', lastName: 'Kupčević', email })
    await page.getByTestId('checkout-submit').click()
    const code = await expectOrderPlaced(page)
    // porudžbina iz naloga se otvara po sesiji: kolačić sa tokenom praćenja se ne pravi
    const cookies = await page.context().cookies()
    expect(cookies.some((cookie) => cookie.name === `una_pracenje_${code}`)).toBe(false)

    await page.goto('/prodavnica/nalog')
    const link = page.getByTestId('account-orders').locator(`[data-order-code="${code}"]`)
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', `/prodavnica/porudzbina/${code}`)
    await link.click()
    await page.waitForURL(new RegExp(`/prodavnica/porudzbina/${code}$`))
    await expect(page.getByTestId('order-status')).toBeVisible()
  })
})
