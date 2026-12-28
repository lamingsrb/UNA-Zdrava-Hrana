// Rad iza izloga: merena roba i novac od porudžbine do otkupnine, zaštita unutrašnje rute posrednika
// i obaveštenje na telefon (šifrovana poruka se ovde čita ključem izmišljenog uređaja).
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { BASE_URL, PRODUCTS, createOrder, findProduct, sameOriginHeaders, staffLogin } from './helpers'

async function send(request: APIRequestContext, path: string, data: unknown): Promise<any> {
  const res = await request.post(path, { headers: sameOriginHeaders(), data })
  const body = await res.json()
  expect(res.status(), `${path}: ${JSON.stringify(body.error || '')}`).toBeLessThan(300)
  return body.data
}

test.describe('od porudžbine do otkupnine', () => {
  test('merenje, pakovanje, predaja kuriru i uplata', async ({ page, request, browser }) => {
    const almonds = await findProduct(request, PRODUCTS.kg)
    const tea = await findProduct(request, PRODUCTS.kom)
    const placed = await createOrder(request, {
      method: 'kurir',
      items: [
        { productId: almonds.id, quantity: 0.5 },
        { productId: tea.id, quantity: 2 },
      ],
    })
    await staffLogin(page, 'pult', 'radnice')
    const path = `/api/pult/porudzbine/${placed.code}`
    const act = (data: unknown) => send(page.request, path, data)
    const read = async () => {
      const data = (await (await page.request.get(path)).json()).data
      return data.order || data
    }

    await act({ action: 'set_status', from: 'nova', to: 'u_pripremi', reason: null })
    const early = await page.request.post(path, { headers: sameOriginHeaders(), data: { action: 'set_status', from: 'u_pripremi', to: 'spakovana', reason: null } })
    expect(early.status(), 'pakovanje pre nego što je sve skupljeno').toBe(409)

    let order = await read()
    for (const item of order.items) {
      if (item.unit === 'kg') await act({ action: 'item_weight', itemId: item.id, packedQuantity: 0.52 })
      await act({ action: 'item_picked', itemId: item.id, picked: true })
    }
    await act({ action: 'set_status', from: 'u_pripremi', to: 'spakovana', reason: null })
    order = await read()
    // 0,52 kg × 1.890 = 982,8 → ceo dinar; 2 × 189 = 378; dostava 390
    expect(order.items.reduce((sum: number, item: any) => sum + item.lineTotal, 0)).toBe(order.subtotal)
    expect(order.subtotal).toBe(983 + 378)
    expect(order.total).toBe(order.subtotal + 390)

    await send(page.request, '/api/pult/posiljke', { orderId: order.id, weightG: 900, parcels: 1, note: null, trackingNumber: 'PE123456785RS' })
    const handover = await send(page.request, '/api/pult/predaja', { orderIds: [order.id], courierName: 'Probni kurir' })
    expect(typeof handover.id).toBe('number')
    await act({ action: 'set_status', from: 'poslata', to: 'isporucena', reason: null })

    // novac od kurira potvrđuje samo vlasnik
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade' }).format(new Date())
    const paid = { orderIds: [order.id], paidAt: today }
    const refused = await page.request.post('/api/admin/slanje/otkupnina', { headers: sameOriginHeaders(), data: paid })
    expect(refused.status()).toBe(403)
    const owner = await browser.newContext({ baseURL: BASE_URL })
    try {
      const ownerPage = await owner.newPage()
      await staffLogin(ownerPage, 'admin', 'lazar')
      await send(ownerPage.request, '/api/admin/slanje/otkupnina', paid)
      for (const part of ['', '?deo=putuje', '?deo=otkupnina', '?deo=podesavanja']) {
        await ownerPage.goto(`/admin/slanje${part}`)
        await expect(ownerPage.getByRole('heading', { level: 1 }), part).toBeVisible()
      }
    } finally {
      await owner.close()
    }
  })
})

const u = (value: Uint8Array) => Buffer.from(value).toString('base64url')

test.describe('posrednik i obaveštenja', () => {
  const secret = process.env.BRIDGE_SECRET || ''
  test.skip(secret.length < 32, 'BRIDGE_SECRET nije podešen')

  async function bridge(request: APIRequestContext, data: unknown, headers: Record<string, string> = {}) {
    return request.post('/api/interno/posrednik', { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}`, ...headers }, data })
  }

  async function subscribe(page: Page, endpoint: string, publicKey: Buffer, auth: Buffer) {
    return page.request.post('/api/osoblje/obavestenja', {
      headers: sameOriginHeaders(),
      data: { action: 'ukljuci', endpoint, p256dh: u(publicKey), auth: u(auth), device: 'Probni telefon' },
    })
  }

  test('unutrašnja ruta se ne vidi bez tajne ni kroz tunel', async ({ request }) => {
    const work = { action: 'work', post: false, telegram: false }
    expect((await bridge(request, work, { Authorization: 'Bearer pogresna-tajna-pogresna-tajna-1234' })).status()).toBe(404)
    expect((await bridge(request, work, { 'cf-ray': 'proba' })).status()).toBe(404)
    expect((await bridge(request, work, { 'cf-connecting-ip': '198.51.100.9' })).status()).toBe(404)
    expect((await bridge(request, work)).status()).toBe(200)
  })

  test('nova porudžbina stiže kao šifrovana poruka na prijavljen telefon', async ({ page, request }) => {
    await staffLogin(page, 'pult', 'radnice')
    const device = createECDH('prime256v1')
    device.generateKeys()
    const auth = randomBytes(16)
    const endpoint = `https://fcm.googleapis.com/fcm/send/proba-${Date.now()}`
    expect((await subscribe(page, 'https://zlo.example/x', device.getPublicKey(), auth)).status(), 'nepoznat servis').toBe(400)
    expect((await subscribe(page, endpoint, device.getPublicKey(), auth)).status()).toBe(200)
    // potvrda prijave ide prva; poruke koje su ostale iza ranijih testova se zatvaraju
    const next = async () => (await (await bridge(request, { action: 'work', post: false, telegram: false })).json()).data.notices as any[]
    let waiting = await next()
    expect(waiting[0].kind).toBe('proba')
    for (let round = 0; round < 10 && waiting.length; round += 1) {
      for (const n of waiting) await bridge(request, { action: 'notice', id: n.id, sent: true, error: null, delivered: [], gone: [], failed: [] })
      waiting = await next()
    }
    expect(waiting.length).toBe(0)

    const tea = await findProduct(request, PRODUCTS.kom)
    const placed = await createOrder(request, { method: 'kurir', items: [{ productId: tea.id, quantity: 1 }] })
    waiting = await next()
    const notice = waiting.filter((n) => n.kind === 'nova_porudzbina' && n.title.indexOf(String(placed.code)) >= 0)[0]
    expect(notice, JSON.stringify(waiting.map((n) => [n.kind, n.title]))).toBeTruthy()
    const push = notice.pushes.filter((p: any) => p.endpoint === endpoint)[0]
    expect(push).toBeTruthy()

    // čitanje poruke po RFC 8291, kao što to radi telefon
    const raw = Buffer.from(push.body, 'base64')
    const salt = raw.subarray(0, 16)
    const sender = raw.subarray(21, 21 + raw[20])
    const sealed = raw.subarray(21 + raw[20])
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), device.getPublicKey(), sender])
    const ikm = Buffer.from(hkdfSync('sha256', device.computeSecret(sender), auth, info, 32))
    const key = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
    const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
    const decipher = createDecipheriv('aes-128-gcm', key, nonce)
    decipher.setAuthTag(sealed.subarray(sealed.length - 16))
    const plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()])
    const message = JSON.parse(plain.subarray(0, plain.length - 1).toString())
    expect(message.title).toContain(String(placed.code))
    expect(message.url).toContain(String(placed.code))
    // bez podataka kupca: poruka ide preko tuđih servera i vidi se na zaključanom ekranu
    expect(JSON.stringify(message)).not.toContain('123 4567')

    const [, token, point] = /^vapid t=([^,]+), k=(.+)$/.exec(push.headers.Authorization) as RegExpExecArray
    const [head, claims, signature] = token.split('.')
    const bytes = Buffer.from(point, 'base64url')
    const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: u(bytes.subarray(1, 33)), y: u(bytes.subarray(33, 65)) } })
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString()).aud).toBe('https://fcm.googleapis.com')

    // telefon koji je ugasio obaveštenja (410) više se ne zove
    const done = await bridge(request, { action: 'notice', id: notice.id, sent: false, error: 'proba', delivered: [], gone: [push.subscription], failed: [] })
    expect(done.status()).toBe(200)
    const state = await page.request.post('/api/osoblje/obavestenja', { headers: sameOriginHeaders(), data: { action: 'stanje', endpoint } })
    expect((await state.json()).data.subscribed).toBe(false)
  })
})
