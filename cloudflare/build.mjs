// Statički build glavnog sajta (unazdravahrana.com) za Cloudflare Workers Free.
//
// Na glavnom sajtu prodavnica, Pult i Kontrolna tabla se samo preusmeravaju na server prodavnice,
// pa za početnu, blog i recepte nije potreban Next server. Build se radi u privremenoj kopiji bez
// tih ruta, sa `output: 'export'`; izvorni kod i buildovi za Vercel i server prodavnice ostaju isti.
//
//   node cloudflare/build.mjs        -> cloudflare/dist (statički fajlovi, _headers, _redirects, release.json)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WORK = path.join(ROOT, '.cloudflare-build')
const DIST = path.join(ROOT, 'cloudflare', 'dist')
const SITE = 'https://unazdravahrana.com'
// Rute koje na glavnom sajtu žive samo kao preusmerenja (src/lib/shop/hosting-redirects.js) ili traže bazu.
const SERVER_ONLY = ['src/app/prodavnica', 'src/app/pult', 'src/app/admin', 'src/app/api', 'src/middleware.ts']
const SOURCES = ['content', 'public', 'src', 'cloudflare/image-loader.js', 'next.config.js', 'package.json', 'postcss.config.js', 'tailwind.config.ts', 'tsconfig.json', '.env.production']
const WIDTHS = [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840] // podrazumevane u next/image
const MAX_FILES = 20000
const MAX_HEADER_RULES = 100
const MAX_FILE_BYTES = 25 * 1024 * 1024 // Workers Free, po verziji

export function releaseCommit(env = process.env) {
  const sha = env.WORKERS_CI_COMMIT_SHA || env.RELEASE_COMMIT_SHA
    || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('[cloudflare] potreban je pun Git SHA')
  return sha
}

export function exportConfigSource() {
  return `const base = require('./next.config.base.js')
// output: 'export' nema server, pa preusmerenja i zaglavlja daju cloudflare/worker.js i _headers.
const { headers, redirects, rewrites, ...rest } = base
module.exports = {
  ...rest,
  output: 'export',
  images: { ...base.images, loader: 'custom', loaderFile: './cloudflare/image-loader.js' },
}
`
}

export function headersFile(media = []) {
  // Kad više pravila odgovara istoj putanji, ista zaglavlja se spajaju zarezom: uže pravilo prvo skida ("!") staro.
  return [
    ['/*', 'Strict-Transport-Security: max-age=63072000', 'Access-Control-Allow-Origin: *'],
    ['/_next/static/*', '! Cache-Control', 'Cache-Control: public, max-age=31536000, immutable'],
    ['/_img/*', '! Cache-Control', 'Cache-Control: public, max-age=2592000'],
    ['/images/*', '! Cache-Control', 'Cache-Control: public, max-age=86400'],
    ['/blog/:slug/:file', '! Cache-Control', 'Cache-Control: public, max-age=86400'],
    ['/recepti/:slug/:file', '! Cache-Control', 'Cache-Control: public, max-age=86400'],
    ['/opengraph-image', '! Content-Type', 'Content-Type: image/png'],
    ['/twitter-image', '! Content-Type', 'Content-Type: image/png'],
    // bez oznake slova pregledač pogrešno prikazuje č, ć, š, ž u llms.txt i ai.txt
    ['/:name.txt', '! Content-Type', 'Content-Type: text/plain; charset=utf-8'],
    ['/rss.xml', '! Content-Type', 'Content-Type: application/rss+xml; charset=utf-8'],
    // podaci za prelaz između strana (Next Link); u pretrazi treba da bude samo HTML strana
    ...['/index.txt', '/blog.txt', '/recepti.txt', '/blog/:slug.txt', '/recepti/:slug.txt'].map((source) => [source, 'X-Robots-Tag: noindex']),
    ['/release.json', '! Cache-Control', 'Cache-Control: no-store', 'X-Robots-Tag: noindex'],
    ...media.map(({ url, size }) => [url, `X-Media-Size: ${size}`]), // za delimične odgovore, vidi media.js
    // probne adrese ne smeju u pretragu
    ['https://:worker.:account.workers.dev/*', 'X-Robots-Tag: noindex, nofollow'],
  ].map(([rule, ...lines]) => [rule, ...lines.map((line) => '  ' + line)].join('\n')).join('\n\n') + '\n'
}

export function redirectsFile() {
  // Vercel kosu crtu na kraju skida trajnim preusmerenjem (308); podrazumevano ovde bi bilo 307.
  return [1, 2, 3, 4].map((depth) => {
    const route = Array.from({ length: depth }, (_, i) => `/:p${i + 1}`).join('')
    return `${route}/ ${route} 308`
  }).join('\n') + '\n'
}

function copySources() {
  fs.rmSync(WORK, { recursive: true, force: true })
  fs.mkdirSync(WORK, { recursive: true })
  for (const name of SOURCES) {
    const from = path.join(ROOT, name)
    if (fs.existsSync(from)) fs.cpSync(from, path.join(WORK, name), { recursive: true })
  }
  for (const name of SERVER_ONLY) {
    const target = path.join(WORK, name)
    if (!fs.existsSync(target)) throw new Error('[cloudflare] očekivana putanja ne postoji: ' + name)
    fs.rmSync(target, { recursive: true })
  }
  fs.renameSync(path.join(WORK, 'next.config.js'), path.join(WORK, 'next.config.base.js'))
  fs.writeFileSync(path.join(WORK, 'next.config.js'), exportConfigSource())
  // Edge ruta ne može u statički izvoz; ista slika se pravi jednom, pri build-u.
  for (const name of ['opengraph-image.tsx', 'twitter-image.tsx']) {
    const file = path.join(WORK, 'src/app', name)
    const before = fs.readFileSync(file, 'utf8')
    const after = before.replace(/^export const runtime = 'edge'\s*$/m, "export const dynamic = 'force-static'")
    if (after === before) throw new Error('[cloudflare] ' + name + ': nema očekivanog runtime = edge')
    fs.writeFileSync(file, after)
  }
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(WORK, 'node_modules'), 'junction')
}

function walk(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath ?? entry.path, entry.name))
}

async function writeImageVariants(out) {
  const sharp = require('sharp')
  const source = path.join(ROOT, 'public/images')
  let count = 0
  for (const file of walk(source).filter((name) => /\.(jpe?g|png|webp)$/i.test(name))) {
    const relative = path.relative(path.join(ROOT, 'public'), file).split(path.sep).join('/').replace(/\.[^./]+$/, '')
    const original = await sharp(file).metadata()
    for (const width of WIDTHS) {
      const target = path.join(out, '_img', `${relative}-${width}.webp`)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      // isti kvalitet kao podrazumevani next/image (75); mala slika se ne uvećava
      await sharp(file).rotate().resize({ width: Math.min(width, original.width), withoutEnlargement: true }).webp({ quality: 75 }).toFile(target)
      count += 1
    }
  }
  return count
}

export function checkImageReferences(out, files) {
  const missing = new Set()
  for (const file of files.filter((name) => name.endsWith('.html'))) {
    for (const [ref] of fs.readFileSync(file, 'utf8').matchAll(/\/_img\/[^"'\s,\\&]+\.webp/g)) {
      if (!fs.existsSync(path.join(out, ref))) missing.add(ref)
    }
  }
  if (missing.size) throw new Error('[cloudflare] nedostaju pripremljene slike: ' + [...missing].slice(0, 5).join(', '))
}

export async function build(env = process.env) {
  const commit = releaseCommit(env)
  copySources()
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'build'], {
    cwd: WORK, stdio: 'inherit',
    env: { ...env, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SITE_URL: SITE, NODE_ENV: 'production' },
  })
  const out = path.join(WORK, 'out')
  const images = await writeImageVariants(out)
  const media = walk(out).filter((file) => file.endsWith('.mp4')).map((file) => ({ url: encodeURI('/' + path.relative(out, file).split(path.sep).join('/')), size: fs.statSync(file).size }))
  const headers = headersFile(media)
  if (headers.trim().split('\n\n').length > MAX_HEADER_RULES) throw new Error('[cloudflare] previše pravila u _headers')
  fs.writeFileSync(path.join(out, '_headers'), headers)
  fs.writeFileSync(path.join(out, '_redirects'), redirectsFile())
  fs.writeFileSync(path.join(out, 'release.json'), JSON.stringify({ site: 'unazdravahrana.com', commit }) + '\n')

  const files = walk(out)
  checkImageReferences(out, files)
  for (const required of ['index.html', '404.html', 'blog.html', 'recepti.html', 'sitemap.xml', 'robots.txt', 'rss.xml', 'opengraph-image', 'twitter-image', 'llms.txt']) {
    if (!fs.existsSync(path.join(out, required))) throw new Error('[cloudflare] build nije napravio ' + required)
  }
  const large = files.find((file) => fs.statSync(file).size > MAX_FILE_BYTES)
  if (large) throw new Error('[cloudflare] fajl veći od 25 MiB: ' + path.relative(out, large))
  if (files.length > MAX_FILES) throw new Error(`[cloudflare] ${files.length} fajlova prelazi Workers Free limit ${MAX_FILES}`)
  if (files.length > MAX_FILES * 0.8) console.warn(`[cloudflare] UPOZORENJE: ${files.length} od ${MAX_FILES} fajlova`)
  fs.rmSync(DIST, { recursive: true, force: true })
  fs.renameSync(out, DIST)
  fs.rmSync(WORK, { recursive: true, force: true })
  console.log(`[cloudflare] ${files.length} fajlova (${images} slika) spremno za ${commit}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build()
