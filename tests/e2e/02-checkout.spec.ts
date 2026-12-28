// Kasa: poručivanje sa dostavom kurirom (prvo greške u formi, pa uspeh) i lično preuzimanje.
import { expect, test } from '@playwright/test'
import { PRODUCTS, addFromSearch, expectOrderPlaced, fillCheckout } from './helpers'

test.describe('kasa', () => {
  test('dostava kurirom: greške u formi, pa uspešna porudžbina bez tokena u adresi', async ({ page }) => {
    const card = await addFromSearch(page, PRODUCTS.kom)
    await card.getByTestId('shop-qty-plus').click()
    await expect(card.getByTestId('shop-qty-input')).toHaveValue('2')

    await page.getByTestId('shop-cart-button').click()
    const drawer = page.getByTestId('cart-drawer')
    await expect(drawer.getByTestId('cart-line')).toHaveCount(1)
    await drawer.getByTestId('cart-checkout-link').click()
    await page.waitForURL('**/prodavnica/porudzbina?nacin=kurir')

    const form = page.getByTestId('checkout-form')
    await expect(form).toBeVisible()
    await expect(page.getByTestId('checkout-submit')).toContainText('Poručite uz obavezu plaćanja')
    await expect(page.getByTestId('checkout-method-kurir')).toHaveAttribute('aria-checked', 'true')
    // 2 × 189 RSD + dostava 390 RSD (besplatna tek od 5.000 RSD)
    await expect(page.getByTestId('checkout-total')).toContainText('768')

    // prazna forma: poruka o greškama i označena polja, porudžbina se ne šalje
    await page.getByTestId('checkout-submit').click()
    await expect(page.getByTestId('checkout-error')).toBeVisible()
    await expect(page.locator('#checkout-first-name')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#checkout-postal-code')).toHaveAttribute('aria-invalid', 'true')

    // neispravan poštanski broj i telefon
    await fillCheckout(page, 'kurir', {
      firstName: 'Test',
      lastName: 'Kupac',
      phone: '123',
      street: 'Probna ulica',
      houseNumber: '12',
      city: 'Kragujevac',
      postalCode: '340',
    })
    await page.getByTestId('checkout-submit').click()
    await expect(page.getByTestId('checkout-error')).toBeVisible()
    await expect(page.locator('#checkout-phone')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('#checkout-postal-code')).toHaveAttribute('aria-invalid', 'true')
    expect(page.url()).toContain('/prodavnica/porudzbina?nacin=kurir')

    await fillCheckout(page, 'kurir')
    await page.getByTestId('checkout-submit').click()
    await expectOrderPlaced(page)
    await expect(page.getByTestId('order-status')).toBeVisible()
    await expect(page.getByTestId('order-timeline')).toBeVisible()

    // korpa je ispražnjena posle poručivanja
    await page.goto('/prodavnica/korpa')
    await expect(page.getByTestId('cart-line')).toHaveCount(0)
  })

  test('lično preuzimanje: artikal samo za radnju', async ({ page }) => {
    await addFromSearch(page, PRODUCTS.pickup)
    await page.goto('/prodavnica/porudzbina?nacin=preuzimanje')
    await expect(page.getByTestId('checkout-form')).toBeVisible()
    await expect(page.getByTestId('checkout-method-preuzimanje')).toHaveAttribute('aria-checked', 'true')
    // artikal "samo u radnji" ne može kurirom
    await expect(page.locator('#checkout-address')).toHaveCount(0)

    await fillCheckout(page, 'preuzimanje', { firstName: 'Probni', lastName: 'Preuzimač', phone: '+381 65 555 0101' })
    await page.getByTestId('checkout-submit').click()
    await expectOrderPlaced(page)
    await expect(page.getByTestId('order-status')).toBeVisible()
  })

  test('poštanski broj koji stigne dok je kupac u polju menja se kucanjem, ne nadovezuje se', async ({ page }) => {
    await page.route('**/api/prodavnica/mesta?*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600))
      await route.continue()
    })
    await addFromSearch(page, PRODUCTS.kom)
    await page.goto('/prodavnica/porudzbina?nacin=kurir')
    await expect(page.getByTestId('checkout-form')).toBeVisible()
    await page.locator('#checkout-city').fill('Kragujevac')
    const postal = page.locator('#checkout-postal-code')
    await postal.focus()
    await expect(postal).toHaveValue('34000')
    await page.keyboard.type('34000')
    await expect(postal).toHaveValue('34000')

    // predlozi su već stigli: broj se upisuje pri izlasku iz mesta, a dodir na polje ga označava
    await postal.fill('')
    await page.locator('#checkout-city').fill('')
    await page.locator('#checkout-city').fill('Kragujevac')
    await expect(page.getByRole('option').first()).toBeVisible()
    await postal.click()
    await expect(postal).toHaveValue('34000')
    await page.waitForTimeout(100)
    await page.keyboard.type('11000')
    await expect(postal).toHaveValue('11000')
  })
})
