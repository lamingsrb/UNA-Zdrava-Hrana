// node --test tests/cloudflare/worker.test.mjs   (bez mreže i bez build-a)
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const calls = []
globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return new Response('ok') }
const { default: worker } = await import('../../cloudflare/worker.js')
const { exportConfigSource, headersFile, redirectsFile, releaseCommit } = await import('../../cloudflare/build.mjs')
const { SHOP_PATHS } = createRequire(import.meta.url)('../../src/lib/shop/hosting-redirects.js')

const SITE = 'https://unazdravahrana.com'
const SHOP = 'https://prodavnica.unazdravahrana.com'
const env = { ASSETS: { fetch: async () => new Response('<h1>404</h1>', { headers: { 'content-type': 'text/html', etag: '"x"' } }) } }
const send = (path, init = {}, host = SITE) => { calls.length = 0; return worker.fetch(new Request(host + path, { redirect: 'manual', ...init }), env) }

test('sve putanje prodavnice vode na domen prodavnice, sa parametrima', async () => {
  for (const source of SHOP_PATHS) {
    const path = source.replace(':path*', 'a/b') + '?t=abc&x=1'
    const response = await send(path)
    assert.equal(response.status, 307, path)
    assert.equal(response.headers.get('location'), SHOP + path)
  }
})
test('POST zadržava metod (307) i ne prosleđuje se ka drugom serveru', async () => {
  const response = await send('/api/prodavnica/korpa', { method: 'POST', body: '{}' })
  assert.equal(response.status, 307)
  assert.equal(calls.length, 0)
})
test('slična imena nisu prodavnica; nepoznata strana je pravi 404', async () => {
  for (const path of ['/prodavnicaX', '/administracija', '/blog/nema', '/nema']) {
    const response = await send(path)
    assert.equal(response.status, 404, path)
    assert.equal(response.headers.get('etag'), null)
    assert.equal(response.headers.get('x-robots-tag'), null)
  }
  assert.equal((await send('/', { method: 'POST' })).status, 405)
})
test('višestruke kose crte se spajaju i ne vode na drugi sajt', async () => {
  for (const [from, to] of [['//blog?x=1', '/blog?x=1'], ['//evil.test/a', '/evil.test/a'], ['//prodavnica//korpa', '/prodavnica/korpa']]) {
    const response = await send(from)
    assert.equal(response.status, 308, from)
    assert.equal(response.headers.get('location'), to)
  }
})
test('probna adresa ne ide u pretragu', async () => {
  assert.equal((await send('/nema', {}, 'https://una-zdrava-hrana.x.workers.dev')).headers.get('x-robots-tag'), 'noindex, nofollow')
})
test('statistika dobija adresu posetioca, bez kolačića i lažnih zaglavlja', async () => {
  await send('/_stats/api/send', { method: 'POST', body: '{}', headers: { 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '6.6.6.6', 'true-client-ip': '6.6.6.6', cookie: 'a=b' } })
  assert.equal(calls[0].url, 'https://pc-pc-1.tail18db6d.ts.net:8443/api/send')
  for (const name of ['true-client-ip', 'cf-connecting-ip', 'x-forwarded-for']) assert.equal(calls[0].init.headers.get(name), '203.0.113.9', name)
  assert.equal(calls[0].init.headers.get('cookie'), null)
})
test('podešavanja izvoza i zaglavlja', () => {
  assert.match(exportConfigSource(), /output: 'export'/)
  assert.match(headersFile(), /\/:name\.txt\n {2}! Content-Type\n {2}Content-Type: text\/plain; charset=utf-8/)
  assert.match(headersFile(), /workers\.dev\/\*\n {2}X-Robots-Tag: noindex, nofollow/)
  assert.match(headersFile(), /\/_next\/static\/\*\n {2}! Cache-Control\n {2}Cache-Control: public, max-age=31536000, immutable/)
  assert.match(redirectsFile(), /^\/:p1\/ \/:p1 308$/m)
  assert.equal(releaseCommit({ WORKERS_CI_COMMIT_SHA: 'a'.repeat(40) }), 'a'.repeat(40))
  assert.throws(() => releaseCommit({ WORKERS_CI_COMMIT_SHA: 'main' }))
})
test('video daje delimične odgovore, bez kojih ga Safari ne pušta', async () => {
  const film = Uint8Array.from({ length: 2 * 1024 * 1024 + 7 }, (_, i) => i % 251)
  globalThis.FixedLengthStream ??= class extends TransformStream { constructor() { super() } }
  const assets = { ASSETS: { fetch: async () => new Response(film, { headers: { 'content-type': 'video/mp4', etag: '"v1"', 'x-media-size': String(film.length) } }) } }
  const waits = [], context = { waitUntil: (promise) => waits.push(promise) }
  const get = (range) => worker.fetch(new Request(SITE + '/images/store/store-walkthrough.mp4', { headers: range ? { range } : {} }), assets, context)
  for (const [range, start, end] of [['bytes=0-1', 0, 1], ['bytes=0-', 0, film.length - 1], ['bytes=1500000-1600000', 1500000, 1600000]]) {
    const part = await get(range)
    assert.equal(part.status, 206, range)
    assert.equal(part.headers.get('content-range'), `bytes ${start}-${end}/${film.length}`)
    assert.equal(Buffer.compare(new Uint8Array(await part.arrayBuffer()), film.subarray(start, end + 1)), 0)
  }
  assert.equal((await get()).status, 200)
  assert.equal((await get('bytes=99999999-')).status, 416)
  await Promise.all(waits)
  assert.match(headersFile([{ url: '/a.mp4', size: 5 }]), /\/a\.mp4\n {2}X-Media-Size: 5\n/)
})
