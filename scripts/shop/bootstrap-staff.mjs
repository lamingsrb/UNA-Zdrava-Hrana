#!/usr/bin/env node
// Početni nalozi osoblja prodavnice: "lazar" (Lazar, admin) i "radnice" (Radnice, worker).
// Lozinka je privremena i must_change_password = true — nova se postavlja pri prvoj prijavi.
// Privremena lozinka po nalogu: STAFF_TEMP_PASSWORD_LAZAR / STAFF_TEMP_PASSWORD_RADNICE, ili
// zajednička STAFF_TEMP_PASSWORD. Imena naloga su javna (repozitorijum), pa za bazu koja nije
// lokalna i za --emit-sql važi: najmanje 12 znakova i vlasnik ne deli privremenu lozinku sa
// radnicama (inače bi ko zna lozinku radnica mogao prvi da se prijavi kao vlasnik).
// Hash je isti format kao src/lib/shop/crypto.ts:
//   scrypt$16384$8$1$<so base64, 16 B>$<ključ base64, 64 B>, lozinka normalizovana NFKC.
// Opciono SHOP_APP_PASSWORD: rola shop_app dobija LOGIN i lozinku kao SCRAM-SHA-256 verifikator
// izračunat ovde (čista lozinka ne ide ni do servera ni u fajl).
// Nikad ne ispisuje lozinke ni hash-eve.
//
// Upotreba:
//   STAFF_TEMP_PASSWORD_LAZAR=… STAFF_TEMP_PASSWORD_RADNICE=… ADMIN_DATABASE_URL=… \
//     node scripts/shop/bootstrap-staff.mjs [--url <url>] [--reset] [--only <nalog>]
//   STAFF_TEMP_PASSWORD_LAZAR=… STAFF_TEMP_PASSWORD_RADNICE=… \
//     node scripts/shop/bootstrap-staff.mjs --emit-sql <fajl.sql> [--reset] [--only <nalog>]
//   node scripts/shop/bootstrap-staff.mjs --self-test

import { createHash, createHmac, pbkdf2Sync, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isLocalDatabase, makeRedactor, sslOption } from './migrate.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
// jedino mesto u repozitorijumu gde sme da se piše izlaz sa hash-evima (u .gitignore)
const REPO_OUT_DIR = resolve(ROOT, 'scripts', 'shop', 'out')

export const STAFF = [
  { username: 'lazar', displayName: 'Lazar', role: 'admin' },
  { username: 'radnice', displayName: 'Radnice', role: 'worker' },
]

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64
const SCRYPT_MAXMEM = 64 * 1024 * 1024
// lokalna probna baza (tests/e2e.sh) sme kratku zajedničku lozinku; sve ostalo traži jaku
const TEMP_MIN = 4
const TEMP_STRONG_MIN = 12
const PASSWORD_MAX = 200
const SCRAM_ITERATIONS = 4096

export const HASH_FORMAT_RE = /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{86}==$/
export const SCRAM_FORMAT_RE = /^SCRAM-SHA-256\$4096:[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=:[A-Za-z0-9+/]{43}=$/

const HELP = `Početni nalozi osoblja (lazar — admin, radnice — worker).

  node scripts/shop/bootstrap-staff.mjs [opcije]

Opcije:
  --url <url>         konekcija administratora (podrazumevano ADMIN_DATABASE_URL)
  --reset             postojećim nalozima postavi novu privremenu lozinku i poništi sesije
  --only <nalog>      samo jedan nalog (npr. --reset --only radnice)
  --emit-sql <fajl>   ne povezuj se na bazu — upiši SQL (samo hash-evi) u fajl van repozitorijuma
                      ili u scripts/shop/out/
  --self-test         provera formata hash-a i SCRAM izračunavanja (bez baze)
  --help              ova poruka

Okruženje: STAFF_TEMP_PASSWORD_LAZAR / STAFF_TEMP_PASSWORD_RADNICE (privremena lozinka po nalogu)
ili zajednička STAFF_TEMP_PASSWORD; za bazu koja nije lokalna i za --emit-sql najmanje
${TEMP_STRONG_MIN} znakova, a vlasnik (admin) ne sme deliti privremenu lozinku sa drugim nalogom.
SHOP_APP_PASSWORD (opciono, 16–200 ASCII znakova bez razmaka), ADMIN_DATABASE_URL,
DATABASE_SSL=disable (lokalna baza).`

function fail(message, code = 1) {
  process.stderr.write(`bootstrap-staff: ${message}\n`)
  process.exit(code)
}

function parseArgs(argv) {
  const opts = { url: null, reset: false, only: null, emitSql: null, selfTest: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) fail(`opcija ${arg} traži vrednost`)
      i += 1
      return v
    }
    if (arg === '--url') opts.url = value()
    else if (arg === '--reset') opts.reset = true
    else if (arg === '--only') opts.only = value().trim().toLowerCase()
    else if (arg === '--emit-sql') opts.emitSql = resolve(value())
    else if (arg === '--self-test') opts.selfTest = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else fail(`nepoznata opcija ${arg} (pogledajte --help)`)
  }
  return opts
}

// ---------------------------------------------------------------- lozinke osoblja

export function normalizePassword(password) {
  return password.normalize('NFKC')
}

/** Isti format i parametri kao hashPassword() u src/lib/shop/crypto.ts. */
export function hashPassword(password) {
  const salt = randomBytes(16)
  const key = scryptSync(normalizePassword(password), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  })
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`
}

/** Ista pravila kao verifyPassword() u crypto.ts (sinhrono — samo za proveru u ovoj skripti). */
export function verifyPassword(password, stored) {
  if (!stored) return false
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  if (!Number.isInteger(N) || N < 1024 || N > 1048576 || (N & (N - 1)) !== 0) return false
  if (!Number.isInteger(r) || r < 1 || r > 32) return false
  if (!Number.isInteger(p) || p < 1 || p > 16) return false
  try {
    const salt = Buffer.from(parts[4], 'base64')
    const expected = Buffer.from(parts[5], 'base64')
    if (salt.length < 8 || expected.length < 16) return false
    const actual = scryptSync(normalizePassword(password), salt, expected.length, { N, r, p, maxmem: SCRYPT_MAXMEM })
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

// ---------------------------------------------------------------- lozinka role shop_app

function hmac(key, text) {
  return createHmac('sha256', key).update(text, 'utf8').digest()
}

/**
 * SCRAM-SHA-256 verifikator u formatu koji Postgres čuva u pg_authid (RFC 5802/7677):
 * SCRAM-SHA-256$<iteracije>:<so>$<StoredKey>:<ServerKey>. Za ASCII lozinke SASLprep ne menja ništa.
 */
export function scramVerifier(password, salt = randomBytes(16), iterations = SCRAM_ITERATIONS) {
  const salted = pbkdf2Sync(Buffer.from(password, 'utf8'), salt, iterations, 32, 'sha256')
  const clientKey = hmac(salted, 'Client Key')
  const storedKey = createHash('sha256').update(clientKey).digest()
  const serverKey = hmac(salted, 'Server Key')
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${storedKey.toString('base64')}:${serverKey.toString('base64')}`
}

export function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`
}

// ---------------------------------------------------------------- SQL za --emit-sql

export function buildStaffSql(entries, { reset = false, appVerifier = null } = {}) {
  const values = entries
    .map((e) => `  (${sqlLiteral(e.username)}, ${sqlLiteral(e.displayName)}, ${sqlLiteral(e.role)}, ${sqlLiteral(e.hash)}, true)`)
    .join(',\n')
  const usernames = entries.map((e) => sqlLiteral(e.username)).join(', ')
  const lines = [
    '-- UNA prodavnica: početni nalozi osoblja (generisao scripts/shop/bootstrap-staff.mjs).',
    '-- Sadrži samo scrypt hash-eve, bez lozinki u čistom tekstu. Ne čuvati u repozitorijumu;',
    '-- obrisati posle primene. Lozinka je privremena — menja se pri prvoj prijavi.',
    'begin;',
    'insert into shop.staff (username, display_name, role, password_hash, must_change_password)',
    'values',
    values,
  ]
  if (reset) {
    lines.push(
      'on conflict (username) do update set',
      '  display_name = excluded.display_name,',
      '  role = excluded.role,',
      '  password_hash = excluded.password_hash,',
      '  must_change_password = true,',
      '  active = true,',
      '  session_valid_after = now();',
      `delete from shop.sessions where staff_id in (select id from shop.staff where username in (${usernames}));`,
    )
  } else {
    lines.push('on conflict (username) do nothing;')
  }
  if (appVerifier) {
    if (!SCRAM_FORMAT_RE.test(appVerifier)) throw new Error('neispravan SCRAM verifikator')
    lines.push(`alter role shop_app with login password ${sqlLiteral(appVerifier)};`)
  }
  lines.push('commit;', '')
  return lines.join('\n')
}

// ---------------------------------------------------------------- pomoćno

function isInside(child, parent) {
  const rel = relative(parent, child)
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[A-Za-z]:/.test(rel))
}

/** Privremena lozinka naloga: STAFF_TEMP_PASSWORD_<IME> ima prednost nad zajedničkom STAFF_TEMP_PASSWORD. */
export function tempPasswordFor(username, env = process.env) {
  return env[`STAFF_TEMP_PASSWORD_${username.toUpperCase()}`] || env.STAFF_TEMP_PASSWORD || ''
}

/**
 * Problemi sa privremenim lozinkama (prazan niz = u redu). strict = baza nije lokalna ili --emit-sql:
 * najmanje TEMP_STRONG_MIN znakova i admin ne deli privremenu lozinku ni sa jednim drugim nalogom.
 */
export function tempPasswordProblems(accounts, { strict }) {
  const min = strict ? TEMP_STRONG_MIN : TEMP_MIN
  const problems = []
  for (const a of accounts) {
    if (!a.temp) {
      problems.push(
        `nedostaje privremena lozinka za "${a.username}" (STAFF_TEMP_PASSWORD_${a.username.toUpperCase()} ili STAFF_TEMP_PASSWORD)`,
      )
    } else if (a.temp.length < min || a.temp.length > PASSWORD_MAX) {
      problems.push(`privremena lozinka za "${a.username}" mora imati ${min}–${PASSWORD_MAX} znakova`)
    }
  }
  if (strict) {
    for (const admin of accounts.filter((a) => a.role === 'admin' && a.temp)) {
      for (const other of accounts.filter((a) => a !== admin && a.temp === admin.temp)) {
        problems.push(`"${admin.username}" (admin) i "${other.username}" ne smeju imati istu privremenu lozinku`)
      }
    }
  }
  return problems
}

function selectAccounts(only) {
  if (!only) return STAFF
  const found = STAFF.filter((u) => u.username === only)
  if (!found.length) fail(`nepoznat nalog "${only}" (postoje: ${STAFF.map((u) => u.username).join(', ')})`)
  return found
}

function readAppPassword() {
  const value = process.env.SHOP_APP_PASSWORD
  if (!value) return null
  if (!/^[\x21-\x7e]{16,200}$/.test(value)) {
    fail('SHOP_APP_PASSWORD mora imati 16–200 ASCII znakova, bez razmaka')
  }
  return value
}

async function loadPostgres() {
  try {
    const mod = await import('postgres')
    return mod.default || mod
  } catch {
    fail('paket "postgres" nije instaliran — pokrenite npm ci (ili koristite --emit-sql)')
  }
}

// ---------------------------------------------------------------- samoprovera

function selfTest() {
  let checks = 0
  const assert = (cond, label) => {
    checks += 1
    if (!cond) throw new Error(`self-test nije prošao: ${label}`)
  }

  const pair = (l, r) => [
    { username: 'lazar', role: 'admin', temp: l },
    { username: 'radnice', role: 'worker', temp: r },
  ]
  assert(tempPasswordProblems(pair('1234', '1234'), { strict: false }).length === 0, 'lokalna baza: kratka zajednička lozinka')
  assert(tempPasswordProblems(pair('Duga-proba-01', 'Duga-proba-01'), { strict: true }).length === 1, 'admin ne deli privremenu lozinku')
  assert(tempPasswordProblems(pair('1234', 'Duga-proba-02'), { strict: true }).length === 1, 'van lokalne baze najmanje 12 znakova')
  assert(tempPasswordProblems(pair('Duga-proba-01', 'Duga-proba-02'), { strict: true }).length === 0, 'različite jake lozinke prolaze')
  assert(tempPasswordFor('lazar', { STAFF_TEMP_PASSWORD: 'a', STAFF_TEMP_PASSWORD_LAZAR: 'b' }) === 'b', 'lozinka po nalogu ima prednost')
  assert(tempPasswordFor('radnice', { STAFF_TEMP_PASSWORD: 'a', STAFF_TEMP_PASSWORD_LAZAR: 'b' }) === 'a', 'zajednička lozinka kao rezerva')

  const sample = 'Probna-lozinka-42'
  const hash = hashPassword(sample)
  assert(HASH_FORMAT_RE.test(hash), 'format scrypt hash-a')
  assert(hash.split('$').length === 6, 'šest delova hash-a')
  assert(verifyPassword(sample, hash), 'tačna lozinka prolazi')
  assert(!verifyPassword('pogresna-lozinka', hash), 'pogrešna lozinka ne prolazi')
  assert(hashPassword(sample) !== hash, 'svaki hash ima svoju so')
  // NFKC: ligatura "ﬁ" (U+FB01) se normalizuje u "fi", kao u crypto.ts
  assert(verifyPassword('profil-2026', hashPassword('proﬁl-2026')), 'NFKC normalizacija')
  assert(!verifyPassword(sample, 'scrypt$1000$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA'), 'odbija neispravne parametre')

  // RFC 7677, odeljak 3: korisnik "user", lozinka "pencil"
  const salt = Buffer.from('W22ZaJ0SNY7soEsUEjb6gQ==', 'base64')
  const verifier = scramVerifier('pencil', salt, 4096)
  assert(SCRAM_FORMAT_RE.test(verifier), 'format SCRAM verifikatora')
  const [, keys] = verifier.split('$4096:')[1].split('$')
  const storedKey = Buffer.from(keys.split(':')[0], 'base64')
  const serverKey = Buffer.from(keys.split(':')[1], 'base64')
  const nonce = 'rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0'
  const authMessage = `n=user,r=rOprNGfwEbeRWgbNEkqO,r=${nonce},s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096,c=biws,r=${nonce}`
  const salted = pbkdf2Sync(Buffer.from('pencil', 'utf8'), salt, 4096, 32, 'sha256')
  const clientKey = hmac(salted, 'Client Key')
  assert(createHash('sha256').update(clientKey).digest().equals(storedKey), 'StoredKey = H(ClientKey)')
  const signature = hmac(storedKey, authMessage)
  const proof = Buffer.alloc(32)
  for (let i = 0; i < 32; i++) proof[i] = clientKey[i] ^ signature[i]
  assert(proof.toString('base64') === 'dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=', 'RFC 7677 ClientProof')
  assert(hmac(serverKey, authMessage).toString('base64') === '6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=', 'RFC 7677 ServerSignature')

  const entries = STAFF.map((u) => ({ ...u, hash: hashPassword(sample) }))
  const plain = buildStaffSql(entries)
  assert(!plain.includes(sample), 'SQL ne sadrži lozinku')
  assert(plain.includes('on conflict (username) do nothing;'), 'podrazumevano bez izmene postojećih')
  assert((plain.match(/'scrypt\$16384\$8\$1\$/g) || []).length === STAFF.length, 'po jedan hash za svaki nalog')
  const withReset = buildStaffSql(entries, { reset: true, appVerifier: scramVerifier('probna-lozinka-aplikacije') })
  assert(withReset.includes('delete from shop.sessions'), '--reset poništava sesije')
  assert(withReset.includes("alter role shop_app with login password 'SCRAM-SHA-256$4096:"), 'alter role sa verifikatorom')
  assert(!withReset.includes('probna-lozinka-aplikacije'), 'SQL ne sadrži lozinku aplikacije')
  assert(sqlLiteral("O'Brien") === "'O''Brien'", 'escapovanje navodnika')

  process.stdout.write(`self-test: OK (${checks} provera)\n`)
}

// ---------------------------------------------------------------- glavni tok

async function applyToDatabase(url, entries, { reset, appVerifier }) {
  const redact = makeRedactor(url)
  const postgres = await loadPostgres()
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ssl: sslOption(url),
    onnotice: () => {},
    connect_timeout: 10,
    connection: { application_name: 'una-shop-bootstrap' },
  })
  const report = []
  try {
    await sql.begin(async (tx) => {
      const [reg] = await tx`select to_regclass('shop.staff') is not null as present`
      if (!reg.present) throw new Error('tabela shop.staff ne postoji — prvo pokrenite scripts/shop/migrate.mjs')
      for (const e of entries) {
        const existing = await tx`select id from shop.staff where username = ${e.username} for update`
        if (!existing.length) {
          const created = await tx`
            insert into shop.staff (username, display_name, role, password_hash, must_change_password)
            values (${e.username}, ${e.displayName}, ${e.role}, ${e.hash}, true)
            on conflict (username) do nothing
            returning id`
          report.push({ e, status: created.length ? 'napravljen' : 'već postoji — nije menjan' })
        } else if (reset) {
          await tx`
            update shop.staff set
              display_name = ${e.displayName},
              role = ${e.role},
              password_hash = ${e.hash},
              must_change_password = true,
              active = true,
              session_valid_after = now()
            where id = ${existing[0].id}`
          await tx`delete from shop.sessions where staff_id = ${existing[0].id}`
          report.push({ e, status: 'resetovan (privremena lozinka, sesije poništene)' })
        } else {
          report.push({ e, status: 'već postoji — nije menjan (za novu lozinku: --reset)' })
        }
      }
      if (appVerifier) {
        if (!SCRAM_FORMAT_RE.test(appVerifier)) throw new Error('neispravan SCRAM verifikator')
        const [role] = await tx`select 1 from pg_roles where rolname = 'shop_app'`
        if (!role) throw new Error('rola shop_app ne postoji — prvo pokrenite migracije')
        await tx.unsafe(`alter role shop_app with login password ${sqlLiteral(appVerifier)}`)
      }
    })
  } catch (err) {
    const code = err && err.code ? ` [${err.code}]` : ''
    throw new Error(`nalozi nisu upisani${code}: ${redact(err && err.message)} — ništa nije promenjeno`)
  } finally {
    await sql.end({ timeout: 5 })
  }
  for (const r of report) process.stdout.write(`  ${r.e.username} (${r.e.role}): ${r.status}\n`)
  if (appVerifier) process.stdout.write('  rola shop_app: LOGIN i lozinka postavljeni (SCRAM-SHA-256)\n')
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write(`${HELP}\n`)
    return
  }
  if (opts.selfTest) {
    selfTest()
    return
  }

  const accounts = selectAccounts(opts.only)
  const url = opts.emitSql ? null : opts.url || process.env.ADMIN_DATABASE_URL
  if (!opts.emitSql && !url) fail('nedostaje ADMIN_DATABASE_URL (ili --url); za rad bez baze koristite --emit-sql')
  const strict = !(url && isLocalDatabase(url))
  const withTemp = accounts.map((u) => ({ ...u, temp: tempPasswordFor(u.username) }))
  const problems = tempPasswordProblems(withTemp, { strict })
  if (problems.length) fail(`${problems.join('; ')}${strict ? ' (baza nije lokalna ili je --emit-sql)' : ''}`)
  const appPassword = readAppPassword()
  const entries = withTemp.map(({ temp, ...u }) => ({ ...u, hash: hashPassword(temp) }))
  const appVerifier = appPassword ? scramVerifier(appPassword) : null

  if (opts.emitSql) {
    if (isInside(opts.emitSql, ROOT) && !isInside(opts.emitSql, REPO_OUT_DIR)) {
      fail('--emit-sql fajl sadrži hash-eve: upišite ga van repozitorijuma ili u scripts/shop/out/')
    }
    mkdirSync(dirname(opts.emitSql), { recursive: true })
    writeFileSync(opts.emitSql, buildStaffSql(entries, { reset: opts.reset, appVerifier }), { encoding: 'utf8', mode: 0o600 })
    process.stdout.write(
      `Upisan SQL: ${opts.emitSql} (${entries.length === 1 ? '1 nalog' : `${entries.length} naloga`}` +
        `${opts.reset ? ', --reset' : ''}${appVerifier ? ', rola shop_app' : ''}).\n` +
        'Primenite ga jednom (psql ili SQL editor), pa obrišite fajl.\n',
    )
    return
  }

  process.stdout.write(`Nalozi osoblja (${opts.reset ? 'sa --reset' : 'bez izmene postojećih'}):\n`)
  await applyToDatabase(url, entries, { reset: opts.reset, appVerifier })
  process.stdout.write('Gotovo. Privremena lozinka važi do prve prijave — tada se traži nova.\n')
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
  main().catch((err) => fail(err && err.message ? err.message : String(err)))
}
