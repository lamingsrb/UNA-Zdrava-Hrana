// Katalog dobavljača: čitanje tabele (Excel i CSV), barkod i neto količina, pa ceo put vlasnika od
// preuzetog spiska do dopunjenog artikla sa fotografijom.
import { expect, test } from '@playwright/test'
import sharp from 'sharp'
import { buildXlsx, parseCsv, parseXlsx, readSpreadsheet } from '../../src/lib/shop/spreadsheet'
import { cleanEan, eanFromFileName, parseNet, readCatalog } from '../../src/lib/shop/supplier-catalog'
import { sameOriginHeaders, staffLogin } from './helpers'

const blob = (bytes: Uint8Array) => new Blob([bytes as unknown as BlobPart])

test.describe('tabela dobavljača', () => {
  test('CSV: razdelnik, navodnici, prelom u ćeliji i stara srpska slova', async () => {
    expect(parseCsv('Barkod;Naziv;Opis\r\n8600;"Čaj; nana";"red 1\nred 2"\n;;\n')).toEqual([
      ['Barkod', 'Naziv', 'Opis'],
      ['8600', 'Čaj; nana', 'red 1\nred 2'],
    ])
    // windows-1250: è = č, ž = ž
    const old = Uint8Array.from([0x42, 0x61, 0x72, 0x6b, 0x6f, 0x64, 0x2c, 0x4e, 0x61, 0x7a, 0x69, 0x76, 0x0a, 0x31, 0x2c, 0xe8, 0x61, 0x6a])
    expect(await readSpreadsheet(blob(old))).toEqual([
      ['Barkod', 'Naziv'],
      ['1', 'čaj'],
    ])
  })

  test('Excel koji napravimo čitamo nazad isto, a barkod ostaje ceo', async () => {
    const rows = [
      ['Barkod (EAN)', 'Naziv', 'Opis'],
      ['2000000001012', 'Test <čaj> & "nana"', 'prvi red\ndrugi red'],
      ['2000000001029', '', 'šđčćž ŠĐČĆŽ'],
    ]
    expect(await parseXlsx(buildXlsx('Artikli', rows, [16, 30, 40]))).toEqual(rows)
  })

  test('stari Excel i PDF dobijaju jasno uputstvo', async () => {
    await expect(readSpreadsheet(blob(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow(/sačuvajte kao \.xlsx/)
    await expect(readSpreadsheet(blob(Uint8Array.from([0x25, 0x50, 0x44, 0x46])))).rejects.toThrow(/Excel ili CSV/)
  })

  test('barkod mora da ima ispravnu kontrolnu cifru', () => {
    expect(cleanEan('2000 0000-01012')).toBe('2000000001012')
    expect(cleanEan('0036000291452')).toBe('36000291452')
    expect(cleanEan('2000000001013')).toBeNull()
    expect(cleanEan('8.6E+12')).toBeNull()
    expect(eanFromFileName('slika_2000000001012_1.JPG')).toBe('2000000001012')
    expect(eanFromFileName('naslovna.jpg')).toBeNull()
  })

  test('neto količina se svodi na g, ml ili kom', () => {
    expect(parseNet('0,75 l')).toEqual({ amount: 750, unit: 'ml' })
    expect(parseNet('1kg')).toEqual({ amount: 1000, unit: 'g' })
    expect(parseNet('60 kapsula')).toEqual({ amount: 60, unit: 'kom' })
    expect(parseNet('250', 'Neto (g)')).toEqual({ amount: 250, unit: 'g' })
    expect(parseNet('250')).toBeNull()
  })

  test('zaglavlje ne mora da bude u prvom redu, a cena se ne čita', () => {
    const table = readCatalog([
      ['Katalog 2026'],
      ['EAN kod', 'Naziv artikla', 'Naziv proizvođača', 'Sastav', 'VP cena', 'Neto (g)'],
      ['2000000001012', 'Test čaj', 'Probni proizvođač', 'nana 100%', '199,00', '50'],
      ['2000000001013', 'Pogrešan barkod', '', '', '', ''],
      ['2000000001029', 'Test keks', '-', 'n/a', '', ''],
    ])
    expect(table).not.toBeNull()
    expect(Object.keys(table!.columns).sort()).toEqual(['ean', 'ingredients', 'name', 'net', 'producer'])
    expect(table!.badEan).toBe(1)
    expect(table!.rows.map((r) => r.values)).toEqual([{ producer: 'Probni proizvođač', ingredients: 'nana 100%', net: '50' }, {}, {}])
    expect(readCatalog([['Šifra', 'Naziv'], ['1', 'Bez barkoda']])).toBeNull()
  })
})

test('vlasnik dopunjuje artikal iz kataloga dobavljača', async ({ page }) => {
  await staffLogin(page, 'admin', 'lazar')
  const api = page.request
  const find = async (query: string) => {
    const res = await api.get(`/api/admin/proizvodi?q=${encodeURIComponent(query)}&velicina=20`)
    return (await res.json()).data.items[0] as { id: number; name: string }
  }
  const read = async (id: number) => (await (await api.get(`/api/admin/proizvodi/${id}`)).json()).data
  const EANS = ['2000000001012', '2000000001029']
  const tahini = await find('E2E-021')
  const cocoa = await find('E2E-049')
  const products = [tahini, cocoa]
  for (let i = 0; i < products.length; i++) {
    const res = await api.patch(`/api/admin/proizvodi/${products[i].id}`, { headers: sameOriginHeaders(), data: { barcode: EANS[i] } })
    expect(res.status(), products[i].name).toBe(200)
  }
  const before = await read(cocoa.id)

  // spisak za dobavljača nosi baš te artikle, sa barkodom kao tekstom
  await page.goto('/admin/proizvodi')
  await page.getByTestId('admin-catalog-link').click()
  await expect(page.getByTestId('admin-catalog-import')).toBeVisible()
  const list = await parseXlsx(new Uint8Array(await (await api.get('/api/admin/proizvodi/uvoz')).body()))
  const row = list.filter((r) => r[0] === EANS[0])[0]
  expect(row && row[1]).toBe(tahini.name)

  const reply = [
    list[0],
    [EANS[0], tahini.name, 'Probni brend', '', 'susam 100%', 'susam', '300 g', 'Probni proizvođač', 'Srbija', 'na suvom mestu', ''],
    [EANS[1], cocoa.name, '', 'Novi opis koji ne sme da zameni postojeći.', '', '', '0,2 kg', '', '', '', 'kakao-prednja.jpg'],
    ['2000000001036', 'Artikal kog nemamo', '', 'opis', '', '', '', '', '', '', ''],
  ]
  await page.getByTestId('catalog-file').setInputFiles({
    name: 'probni-dobavljac.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(buildXlsx('Artikli', reply, [])),
  })
  await expect(page.getByTestId('catalog-summary')).toContainText('Za upis: 2')
  await expect(page.getByText('1 nema u prodavnici')).toBeVisible()
  const photo = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#8a5a33' } }).jpeg().toBuffer()
  await page.getByTestId('catalog-photos').setInputFiles([
    { name: `${EANS[0]}.jpg`, mimeType: 'image/jpeg', buffer: photo },
    { name: 'kakao-prednja.jpg', mimeType: 'image/jpeg', buffer: photo },
    { name: 'naslovna.jpg', mimeType: 'image/jpeg', buffer: photo },
  ])
  await expect(page.getByText('1 fotografija bez para')).toBeVisible()
  await page.getByTestId('catalog-apply').click()
  await expect(page.getByText('Dopunjeno 2 artikla, dodato 2 fotografije.')).toBeVisible()

  const first = await read(tahini.id)
  expect(first).toMatchObject({ ingredients: 'susam 100%', allergens: 'susam', netAmount: 300, netUnit: 'g', producer: 'Probni proizvođač', declarationChecked: false })
  expect(first.imageId).toBeTruthy()
  const second = await read(cocoa.id)
  expect(second.netAmount).toBe(200)
  expect(second.description, 'postojeći opis ostaje').toBe(before.description)
  expect(second.price, 'cena se ne dira').toBe(before.price)
  expect(second.imageId).toBeTruthy()
})
