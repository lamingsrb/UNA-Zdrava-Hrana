#!/usr/bin/env node
// Primena SQL migracija online prodavnice: db/migrations/*.sql redom po imenu fajla.
// Svaki fajl ide u sopstvenoj transakciji (sql.begin + tx.unsafe), a verzija (ime fajla bez .sql)
// se u istoj transakciji upisuje u shop.schema_migrations. Tu tabelu pravi 0001, pa se primenjene
// verzije čitaju tek kad to_regclass potvrdi da tabela postoji.
// Ispisuje samo imena fajlova i brojeve — nikad URL baze, lozinke ni sadržaj fajlova.
//
// Upotreba:
//   ADMIN_DATABASE_URL=postgres://… node scripts/shop/migrate.mjs
//   node scripts/shop/migrate.mjs --url <url> [--dir db/migrations] [--dry-run] [--wait 30]
// DATABASE_SSL=disable (ili sslmode=disable u URL-u) isključuje TLS — samo za lokalnu bazu.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const DEFAULT_DIR = join(ROOT, 'db', 'migrations')
const FILE_RE = /^(\d{4}_[a-z0-9_]+)\.sql$/
const LOCK_NAME = 'una_shop_schema_migrations'
// postavlja main(); koristi se i za greške koje stignu do najvišeg nivoa
let activeRedact = (message) => String(message || '')

const HELP = `Primena migracija prodavnice (db/migrations/*.sql).

  node scripts/shop/migrate.mjs [opcije]

Opcije:
  --url <url>      konekcija administratora (podrazumevano ADMIN_DATABASE_URL)
  --dir <putanja>  folder sa migracijama (podrazumevano db/migrations)
  --dry-run        samo prikaži koje migracije čekaju
  --wait <s>       čekaj do <s> sekundi da baza primi konekciju (npr. tek pokrenut kontejner)
  --help           ova poruka

Okruženje: ADMIN_DATABASE_URL, DATABASE_SSL=disable (lokalna baza bez TLS-a).`

function fail(message, code = 1) {
  process.stderr.write(`migrate: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const opts = { url: null, dir: DEFAULT_DIR, dryRun: false, wait: 0, help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) fail(`opcija ${arg} traži vrednost`)
      i += 1
      return v
    }
    if (arg === '--url') opts.url = value()
    else if (arg === '--dir') opts.dir = resolve(value())
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--wait') {
      const n = Number(value())
      if (!Number.isFinite(n) || n < 0 || n > 600) fail('--wait mora biti broj sekundi od 0 do 600')
      opts.wait = n
    } else if (arg === '--help' || arg === '-h') opts.help = true
    else fail(`nepoznata opcija ${arg} (pogledajte --help)`)
  }
  return opts
}

/** Uklanja komentare, stringove i dollar-quoted tela da bi se proverile samo prave SQL naredbe. */
export function stripSqlNoise(text) {
  let out = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if (ch === '-' && next === '-') {
      const nl = text.indexOf('\n', i)
      i = nl < 0 ? text.length : nl
      continue
    }
    if (ch === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
      out += ' '
      continue
    }
    if (ch === "'") {
      let j = i + 1
      while (j < text.length) {
        if (text[j] === "'") {
          if (text[j + 1] === "'") {
            j += 2
            continue
          }
          break
        }
        j += 1
      }
      i = j + 1
      out += "''"
      continue
    }
    if (ch === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i, i + 66))
      if (m) {
        const end = text.indexOf(m[0], i + m[0].length)
        i = end < 0 ? text.length : end + m[0].length
        out += ' '
        continue
      }
    }
    out += ch
    i += 1
  }
  return out
}

/** Migracija ne sme sama da otvara/zatvara transakciju — to radi runner. */
export function findTransactionControl(text) {
  const statements = stripSqlNoise(text)
    .split(';')
    .map((s) => s.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean)
  return statements.find((s) => /^(begin|start transaction|commit|end|rollback|abort)\b/.test(s)) || null
}

export function listMigrationFiles(dir) {
  let names
  try {
    names = readdirSync(dir)
  } catch {
    fail(`folder sa migracijama ne postoji: ${dir}`)
  }
  const ignored = names.filter((n) => n.endsWith('.sql') && !FILE_RE.test(n))
  if (ignored.length) {
    fail(`neispravno ime migracije (očekuje se 0000_ime.sql, mala slova): ${ignored.join(', ')}`)
  }
  return names
    .filter((n) => FILE_RE.test(n) && statSync(join(dir, n)).isFile())
    .sort()
    .map((name) => ({ name, version: FILE_RE.exec(name)[1], path: join(dir, name) }))
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

/** Lokalna baza: postgres(ql):// URL čiji je host localhost, 127.0.0.1 ili ::1. */
export function isLocalDatabase(url) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') return false
    return LOCAL_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

export function sslOption(url) {
  if (process.env.DATABASE_SSL === 'disable') return false
  if (/[?&]sslmode=disable(&|$)/.test(url)) return false
  // 'require' šifruje vezu bez provere sertifikata; verify-full proverava i sertifikat (vidi db/README)
  if (process.env.DATABASE_SSL === 'verify-full') return 'verify-full'
  return 'require'
}

/** Iz poruke greške uklanja URL i lozinku, ako bi se igde pojavili. */
export function makeRedactor(url) {
  const secrets = [url]
  try {
    const parsed = new URL(url)
    if (parsed.password) {
      secrets.push(parsed.password, decodeURIComponent(parsed.password))
    }
  } catch {
    // neispravan URL — postgres će sam prijaviti grešku
  }
  return (message) => {
    let out = String(message || '')
    for (const s of secrets) {
      if (s && s.length >= 3) out = out.split(s).join('***')
    }
    return out
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

export async function loadPostgres() {
  try {
    const mod = await import('postgres')
    return mod.default || mod
  } catch {
    fail('paket "postgres" nije instaliran — pokrenite npm ci u korenu projekta')
  }
}

export async function waitForDatabase(sql, seconds, redact) {
  const deadline = Date.now() + seconds * 1000
  let attempt = 0
  for (;;) {
    attempt += 1
    try {
      await sql`select 1`
      return
    } catch (err) {
      if (Date.now() >= deadline) {
        throw new Error(`baza nije dostupna (${attempt} pokušaja): ${redact(err && err.message)}`)
      }
      await sleep(1000)
    }
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write(`${HELP}\n`)
    return
  }
  const url = opts.url || process.env.ADMIN_DATABASE_URL
  if (!url) fail('nedostaje ADMIN_DATABASE_URL (ili --url)')
  const redact = makeRedactor(url)
  activeRedact = redact

  const files = listMigrationFiles(opts.dir)
  if (!files.length) fail(`u ${opts.dir} nema migracija`)
  for (const f of files) {
    const control = findTransactionControl(readFileSync(f.path, 'utf8'))
    if (control) {
      fail(`${f.name}: sadrži naredbu "${control.split(' ').slice(0, 2).join(' ')}" — runner sam otvara transakciju`)
    }
  }

  const postgres = await loadPostgres()
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: sslOption(url),
    onnotice: () => {},
    connect_timeout: 10,
    idle_timeout: 0,
    connection: { application_name: 'una-shop-migrate' },
  })

  let locked = false
  try {
    if (opts.wait > 0) await waitForDatabase(sql, opts.wait, redact)

    const [lock] = await sql`select pg_try_advisory_lock(hashtext(${LOCK_NAME})) as ok`
    if (!lock.ok) throw new Error('druga primena migracija je upravo u toku — pokušajte ponovo kasnije')
    locked = true

    const [reg] = await sql`select to_regclass('shop.schema_migrations') is not null as present`
    const applied = new Set()
    if (reg.present) {
      const rows = await sql`select version from shop.schema_migrations`
      for (const row of rows) applied.add(row.version)
    }

    const pending = files.filter((f) => !applied.has(f.version))
    const known = new Set(files.map((f) => f.version))
    const unknown = Array.from(applied).filter((v) => !known.has(v))

    process.stdout.write(`Migracije: ${files.length} fajlova, primenjeno ranije ${files.length - pending.length}, čeka ${pending.length}\n`)
    if (unknown.length) {
      process.stdout.write(`Napomena: u bazi postoje verzije bez fajla: ${unknown.sort().join(', ')}\n`)
    }

    if (opts.dryRun) {
      for (const f of pending) process.stdout.write(`  čeka  ${f.name}\n`)
      process.stdout.write('Dry run — ništa nije primenjeno.\n')
      return
    }

    let done = 0
    for (const f of pending) {
      const text = readFileSync(f.path, 'utf8')
      const started = Date.now()
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe(text, [], { simple: true })
          const [check] = await tx`select to_regclass('shop.schema_migrations') is not null as present`
          if (!check.present) {
            throw new Error('posle ovog fajla ne postoji shop.schema_migrations (prva migracija mora da je napravi)')
          }
          await tx`insert into shop.schema_migrations (version) values (${f.version})`
        })
      } catch (err) {
        const code = err && err.code ? ` [${err.code}]` : ''
        throw new Error(`${f.name} nije primenjen${code}: ${redact(err && err.message)} — transakcija je poništena`)
      }
      done += 1
      process.stdout.write(`  primenjeno  ${f.name}  (${Date.now() - started} ms)\n`)
    }
    process.stdout.write(`Gotovo: primenjeno ${done}, preskočeno ${files.length - pending.length}.\n`)
  } finally {
    if (locked) {
      try {
        await sql`select pg_advisory_unlock(hashtext(${LOCK_NAME}))`
      } catch {
        // konekcija se ionako zatvara
      }
    }
    await sql.end({ timeout: 5 })
  }
}

const invokedDirectly = (() => {
  try {
    const self = fileURLToPath(import.meta.url)
    const argv1 = process.argv[1] ? resolve(process.argv[1]) : ''
    return process.platform === 'win32' ? self.toLowerCase() === argv1.toLowerCase() : self === argv1
  } catch {
    return false
  }
})()

if (invokedDirectly) {
  main().catch((err) => {
    fail(activeRedact(err && err.message ? err.message : String(err)))
  })
}
