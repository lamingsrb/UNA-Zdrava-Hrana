#!/usr/bin/env bash
# E2E testovi online prodavnice — pokreće se na hp-dev, u privatnom snapshot-u radnog stabla:
#   python hp-dev-run.py --source <repo> --shell bash -- 'npm ci --no-audit --no-fund --loglevel=error && bash tests/e2e.sh'
#
# Tok: Postgres 16 u Docker kontejneru (una-e2e-<nasumično>, nasumičan localhost port) →
# migracije → nalozi osoblja (privremena lozinka 1234) i lozinka role shop_app → probni katalog →
# SQL provere → next build → next start (aplikacija se vezuje kao shop_app) → Playwright.
# Kontejner, server i privremeni fajlovi se uvek uklanjaju (trap), i kad nešto padne.
# Pretpostavlja da je npm ci već pokrenut. Sve lozinke su nasumične i važe samo za ovo pokretanje.
#
# Režimi (promenljive okruženja):
#   E2E_DB_ONLY=1     samo baza i skripte: migracije, nalozi, katalog, SQL i provere skripti (bez builda)
#   E2E_SKIP_BUILD=1  bez npm run build (koristi postojeći .next istog stabla)
#   E2E_APP_PORT=<n>  stalan port aplikacije (uz E2E_SKIP_BUILD: port za koji je .next izgrađen)
#   E2E_SPECS="<f…>"  samo ti fajlovi iz tests/e2e, npr. "01-storefront 04-pult" (delovi mogu
#                     uporedo, svaki u svojoj kopiji stabla)
#   E2E_GREP=<regex>  samo testovi čiji naziv odgovara (playwright --grep)
#   E2E_TIMEOUT_S=<n> rok jednog testa u sekundama (podrazumevano 90)
#   E2E_AFTER=<cmd>   komanda posle testova, dok server još radi (npr. snimci za vizuelnu proveru);
#                     dobija E2E_BASE_URL i CHROMIUM_PATH
#   CHROMIUM_PATH     putanja do Chromium-a (podrazumevano: chromium ili chromium-browser iz PATH-a)
set -Eeuo pipefail

cd "$(dirname "$0")/.."
ROOT=$(pwd)
STARTED=$(date +%s)
STEPS=()

log() { printf '\n== %s\n' "$*"; }
step_done() { STEPS+=("$1: OK ($(($(date +%s) - $2)) s)"); }
die() {
  printf '\nGREŠKA: %s\n' "$*" >&2
  exit 1
}

for tool in node docker; do
  command -v "$tool" >/dev/null 2>&1 || die "nedostaje $tool"
done
[ -d node_modules/postgres ] || die 'nedostaje node_modules — prvo pokrenite npm ci'

node_eval() { node -e "$1" "${@:2}"; }
random_hex() { node_eval "process.stdout.write(require('crypto').randomBytes(Number(process.argv[1])).toString('hex'))" "$1"; }
free_port() {
  node_eval "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})"
}

SUFFIX=$(random_hex 4)
CONTAINER="una-e2e-${SUFFIX}"
DB_PORT=$(free_port)
APP_PORT=${E2E_APP_PORT:-$(free_port)}
while [ "$APP_PORT" = "$DB_PORT" ]; do DB_PORT=$(free_port); done
PG_PASSWORD=$(random_hex 18)
SHOP_APP_PASSWORD=$(random_hex 18)
SHOP_SECRET_VALUE=$(random_hex 32)
WORK=$(mktemp -d)
LOGS="$WORK/logs"
mkdir -p "$LOGS"
SERVER_PID=''
CONTAINER_STARTED=0
# Chromium pravi Unix socket u TMPDIR-u; dugačak TMPDIR posla na hp-dev prelazi granicu putanje
# socketa (~108 bajtova), pa pregledač dobija kratak privatni folder u /tmp
PW_TMP=''

ADMIN_URL="postgres://postgres:${PG_PASSWORD}@127.0.0.1:${DB_PORT}/una"
APP_URL="postgres://shop_app:${SHOP_APP_PASSWORD}@127.0.0.1:${DB_PORT}/una"
# Pregledač ide na "localhost", a ne na 127.0.0.1: Next (NextURL) u middleware-u 127.x.x.x i [::1]
# prepisuje u "localhost", pa bi preusmerenje middleware-a (praćenje porudžbine, prijava osoblja)
# odvelo na drugi host i kolačići vezani za 127.0.0.1 se ne bi slali. Server sluša samo na IPv4
# petlji, zato Node klijenti (provera zdravlja, Playwright) dobijaju --dns-result-order=ipv4first.
BASE_URL="http://localhost:${APP_PORT}"

cleanup() {
  local code=$?
  set +e
  if [ -n "$SERVER_PID" ]; then
    kill -TERM -- "-$SERVER_PID" 2>/dev/null || kill -TERM "$SERVER_PID" 2>/dev/null
    wait "$SERVER_PID" 2>/dev/null
  fi
  if [ "$CONTAINER_STARTED" = 1 ]; then docker rm -fv "$CONTAINER" >/dev/null 2>&1; fi
  rm -rf "$WORK"
  if [ -n "$PW_TMP" ]; then rm -rf "$PW_TMP"; fi
  printf '\n== Rezime (%s s ukupno)\n' "$(($(date +%s) - STARTED))"
  local s
  for s in "${STEPS[@]+"${STEPS[@]}"}"; do printf '  %s\n' "$s"; done
  if [ "$code" = 0 ]; then printf 'REZULTAT: USPEH\n'; else printf 'REZULTAT: NEUSPEH (izlazni kod %s)\n' "$code"; fi
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

printf 'node %s · %s\n' "$(node --version)" "$(docker --version 2>/dev/null | head -n 1)"

# ---------------------------------------------------------------- baza

log "Postgres 16 u kontejneru $CONTAINER (port $DB_PORT)"
t0=$(date +%s)
printf 'POSTGRES_PASSWORD=%s\nPOSTGRES_DB=una\n' "$PG_PASSWORD" > "$WORK/pg.env"
chmod 600 "$WORK/pg.env"
docker run -d --name "$CONTAINER" --env-file "$WORK/pg.env" -p "127.0.0.1:${DB_PORT}:5432" postgres:16 >/dev/null
CONTAINER_STARTED=1
ready=0
for _ in $(seq 1 120); do
  if docker exec "$CONTAINER" pg_isready -q -h 127.0.0.1 -U postgres -d una >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = 1 ] || { docker logs --tail 40 "$CONTAINER" >&2 || true; die 'Postgres nije spreman ni posle 120 s'; }
step_done 'baza (kontejner)' "$t0"

psql_admin() { docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d una -tA -c "$1"; }
psql_app() {
  docker exec -i -e PGPASSWORD="$SHOP_APP_PASSWORD" "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U shop_app -d una -tA -c "$1"
}
check() {
  local label=$1 expected=$2 actual
  actual=$(psql_admin "$3" | tr -d '[:space:]')
  [ "$actual" = "$expected" ] || die "$label: očekivano '$expected', dobijeno '$actual'"
  printf '  ok  %s\n' "$label"
}

export DATABASE_SSL=disable
# oznaka probne baze — seed-fake.mjs bez nje odbija rad (zaštita prave, još prazne baze)
psql_admin "comment on database una is 'una-e2e'" >/dev/null

log 'Migracije'
t0=$(date +%s)
ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/migrate.mjs --wait 60
step_done 'migracije' "$t0"

log 'Nalozi osoblja (privremena lozinka) i lozinka role shop_app'
t0=$(date +%s)
STAFF_TEMP_PASSWORD=1234 SHOP_APP_PASSWORD="$SHOP_APP_PASSWORD" ADMIN_DATABASE_URL="$ADMIN_URL" \
  node scripts/shop/bootstrap-staff.mjs
step_done 'nalozi osoblja' "$t0"

log 'Probni katalog'
t0=$(date +%s)
E2E_ALLOW_SEED=1 ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/seed-fake.mjs
step_done 'probni katalog' "$t0"

log 'SQL provere'
t0=$(date +%s)
MIGRATIONS=$(find db/migrations -maxdepth 1 -name '*.sql' | wc -l | tr -d ' ')
FIXTURE_COUNT=$(node_eval "process.stdout.write(String(JSON.parse(require('fs').readFileSync('scripts/shop/fixtures/e2e-products.json','utf8').replace(/^﻿/,'')).products.length))")
check 'primenjene sve migracije' "$MIGRATIONS" 'select count(*) from shop.schema_migrations'
check 'nalozi osoblja (uloga, obavezna promena lozinke)' 'lazar:admin:true,radnice:worker:true' \
  "select string_agg(username || ':' || role || ':' || must_change_password, ',' order by username) from shop.staff"
check 'format hash-a lozinke (scrypt, kao crypto.ts)' '2' \
  "select count(*) from shop.staff where password_hash ~ '^scrypt\\\$16384\\\$8\\\$1\\\$[A-Za-z0-9+/]{22}==\\\$[A-Za-z0-9+/]{86}==\$'"
check 'probni artikli' "$FIXTURE_COUNT" "select count(*) from shop.products where sku like 'E2E-%'"
check 'kategorije iz 0002' 'true' 'select (count(*) > 0)::text from shop.categories'
check 'podešavanja (otvoreno, dostava 390, besplatno od 5000)' 'true|390.00|5000.00' \
  "select store_open::text || '|' || delivery_fee || '|' || free_delivery_over from shop.settings"
check '0003: javni podaci prodavca, bez PIB/MB i roka' 'UNAZdravaHrana|true' \
  "select seller_name || '|' || (seller_pib is null and seller_mb is null and order_cutoff_text is null)::text from shop.settings"
check '0005: rok isporuke prazan dok ga vlasnik ne upiše' 'true' \
  "select (delivery_time_text is null)::text from shop.settings"
check 'shop_app sme da se prijavi (SCRAM)' 'true' "select rolcanlogin::text from pg_roles where rolname = 'shop_app'"
[ "$(psql_app 'select count(*) from shop.products' | tr -d '[:space:]')" = "$FIXTURE_COUNT" ] ||
  die 'shop_app ne vidi artikle (lozinka ili prava)'
printf '  ok  %s\n' 'shop_app čita artikle'
if psql_app "insert into shop.schema_migrations (version) values ('9999_proba')" >/dev/null 2>&1; then
  die 'shop_app ne sme da menja shop.schema_migrations'
fi
printf '  ok  %s\n' 'shop_app ne menja shop.schema_migrations'
for t in audit_log order_events; do
  if psql_app "delete from shop.$t" >/dev/null 2>&1 || psql_app "update shop.$t set created_at = created_at" >/dev/null 2>&1; then
    die "shop_app ne sme da menja ni briše shop.$t (0004)"
  fi
done
printf '  ok  %s\n' 'shop_app samo dopisuje audit_log i order_events'
step_done 'SQL provere' "$t0"

log 'Ponovno pokretanje skripti (idempotentnost) i odbijanja'
t0=$(date +%s)
out=$(ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/migrate.mjs)
printf '%s\n' "$out"
grep -q 'čeka 0' <<<"$out" || die 'migrate: druga primena nije prazna'
out=$(STAFF_TEMP_PASSWORD=drugaprivremena ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/bootstrap-staff.mjs)
printf '%s\n' "$out"
[ "$(grep -c 'već postoji' <<<"$out")" = 2 ] || die 'bootstrap-staff: postojeći nalozi ne smeju da se menjaju bez --reset'
out=$(E2E_ALLOW_SEED=1 ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/seed-fake.mjs)
printf '%s\n' "$out"
grep -q 'novih 0' <<<"$out" || die 'seed-fake: ponovno pokretanje ne sme da dodaje artikle'
check 'i dalje isti broj probnih artikala' "$FIXTURE_COUNT" "select count(*) from shop.products where sku like 'E2E-%'"

out=$(STAFF_TEMP_PASSWORD=1234 ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/bootstrap-staff.mjs --reset --only radnice)
printf '%s\n' "$out"
{ [ "$(grep -c 'resetovan' <<<"$out")" = 1 ] && ! grep -q 'lazar' <<<"$out"; } ||
  die 'bootstrap-staff --reset --only radnice mora da promeni tačno jedan nalog'

STRONG_ENV=(STAFF_TEMP_PASSWORD_LAZAR='Emit-Vlasnik-Proba-73' STAFF_TEMP_PASSWORD_RADNICE='Emit-Radnice-Proba-73')
set +e
E2E_ALLOW_SEED=0 ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/seed-fake.mjs >/dev/null 2>&1
refused_flag=$?
E2E_ALLOW_SEED=1 ADMIN_DATABASE_URL='postgres://korisnik:lozinka@baza.example.com:5432/una' node scripts/shop/seed-fake.mjs >/dev/null 2>&1
refused_remote=$?
psql_admin "comment on database una is null" >/dev/null
E2E_ALLOW_SEED=1 ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/seed-fake.mjs >/dev/null 2>&1
refused_unmarked=$?
psql_admin "comment on database una is 'una-e2e'" >/dev/null
env "${STRONG_ENV[@]}" node scripts/shop/bootstrap-staff.mjs --emit-sql "$ROOT/staff-u-repou.sql" >/dev/null 2>&1
refused_repo=$?
STAFF_TEMP_PASSWORD='Ista-Za-Sve-Naloge-73' node scripts/shop/bootstrap-staff.mjs --emit-sql "$WORK/deljena.sql" >/dev/null 2>&1
refused_shared=$?
STAFF_TEMP_PASSWORD_LAZAR=1234 STAFF_TEMP_PASSWORD_RADNICE=5678 node scripts/shop/bootstrap-staff.mjs --emit-sql "$WORK/slaba.sql" >/dev/null 2>&1
refused_weak=$?
set -e
[ "$refused_flag" = 2 ] || die "seed-fake bez E2E_ALLOW_SEED=1 mora da odbije (kod $refused_flag)"
[ "$refused_remote" = 2 ] || die "seed-fake na bazi koja nije lokalna mora da odbije (kod $refused_remote)"
[ "$refused_unmarked" = 2 ] || die "seed-fake na bazi bez oznake una-e2e mora da odbije (kod $refused_unmarked)"
[ "$refused_repo" != 0 ] || die 'bootstrap-staff --emit-sql ne sme da piše hash-eve u repozitorijum'
[ ! -e "$ROOT/staff-u-repou.sql" ] || die 'bootstrap-staff je ipak upisao fajl u repozitorijum'
{ [ "$refused_shared" != 0 ] && [ ! -e "$WORK/deljena.sql" ]; } ||
  die 'bootstrap-staff: vlasnik i radnice ne smeju dobiti istu privremenu lozinku van lokalne baze'
{ [ "$refused_weak" != 0 ] && [ ! -e "$WORK/slaba.sql" ]; } ||
  die 'bootstrap-staff: kratka privremena lozinka van lokalne baze mora biti odbijena'
printf '  ok  %s\n' 'seed-fake odbija bez dozvole, van localhost-a i bez oznake probne baze'
printf '  ok  %s\n' 'bootstrap-staff: ne piše u repozitorijum, van lokalne baze traži jake i različite lozinke'

env "${STRONG_ENV[@]}" node scripts/shop/bootstrap-staff.mjs --emit-sql "$WORK/staff.sql" >/dev/null
[ "$(grep -cF "'scrypt\$16384\$8\$1\$" "$WORK/staff.sql")" = 2 ] || die '--emit-sql: očekivana dva scrypt hash-a'
! grep -q -e 'Emit-Vlasnik-Proba-73' -e 'Emit-Radnice-Proba-73' "$WORK/staff.sql" || die '--emit-sql: fajl sadrži lozinku'
node scripts/shop/bootstrap-staff.mjs --self-test
node scripts/shop/seed-fake.mjs --dry-run >/dev/null
ADMIN_DATABASE_URL="$ADMIN_URL" node scripts/shop/migrate.mjs --dry-run >/dev/null
printf '  ok  %s\n' '--emit-sql, --self-test i --dry-run režimi'

# catalog-import nad sintetičkim izvozom (fixtures/): SQL se primenjuje dva puta (drugi put ide kroz
# ON CONFLICT), a pre drugog puta artikal dobija akciju čija je stara cena ispod cene iz kase — paket
# ne sme da padne na proveri compare_at_price > price. Artikli se posle brišu (testovi ih ne vide).
node scripts/shop/catalog-import.mjs --csv scripts/shop/fixtures/catalog-sample.csv \
  --clean scripts/shop/fixtures/clean --out "$WORK/katalog" >/dev/null
apply_catalog() {
  local f
  for f in "$WORK"/katalog/catalog_*.sql; do
    docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d una <"$f" >/dev/null
  done
}
apply_catalog
CATALOG_COUNT=$(psql_admin "select count(*) from shop.products where sku not like 'E2E-%'" | tr -d '[:space:]')
[ "$CATALOG_COUNT" -gt 0 ] || die 'catalog-import: SQL nije upisao nijedan artikal'
psql_admin "update shop.products set price = 100, compare_at_price = 150 where sku = '000101'" >/dev/null
apply_catalog
check 'catalog-import: ponovni uvoz ne duplira artikle' "$CATALOG_COUNT" \
  "select count(*) from shop.products where sku not like 'E2E-%'"
check 'catalog-import: stara cena ispod nove cene iz kase se briše' '189.00|-' \
  "select price::text || '|' || coalesce(compare_at_price::text, '-') from shop.products where sku = '000101'"
psql_admin "delete from shop.products where sku not like 'E2E-%'" >/dev/null
printf '  ok  %s\n' "catalog-import: $CATALOG_COUNT artikala, dva puta, pa obrisani"
step_done 'skripte (ponovo, odbijanja, režimi)' "$t0"

if [ "${E2E_DB_ONLY:-0}" = 1 ]; then
  log 'E2E_DB_ONLY=1 — build i Playwright se preskaču'
  exit 0
fi

# ---------------------------------------------------------------- aplikacija

export DATABASE_URL="$APP_URL"
export SHOP_SECRET="$SHOP_SECRET_VALUE"
export SHOP_COOKIE_SECURE=0
# posrednik (unutrašnja ruta) i obaveštenja na telefon: tajne važe samo za ovo pokretanje
BRIDGE_SECRET=$(random_hex 32)
PUSH_PRIVATE_KEY=$(node_eval "process.stdout.write(require('crypto').generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'jwk'}).d)")
export BRIDGE_SECRET PUSH_PRIVATE_KEY
# kao u produkciji iza Cloudflare tunela: IP klijenta samo iz CF-Connecting-IP
export SHOP_CLIENT_IP_HEADER=cf-connecting-ip
export NEXT_PUBLIC_SITE_URL="$BASE_URL"
# kao na serveru prodavnice: ova instanca je prodavnica, a strane sajta vode na sajt
export NEXT_PUBLIC_SHOP_ORIGIN="$BASE_URL"
export NEXT_PUBLIC_MAIN_SITE_ORIGIN=https://unazdravahrana.com
export NEXT_TELEMETRY_DISABLED=1

if [ "${E2E_SKIP_BUILD:-0}" = 1 ]; then
  [ -f .next/BUILD_ID ] || die 'E2E_SKIP_BUILD=1, a .next/BUILD_ID ne postoji'
  log 'E2E_SKIP_BUILD=1 — koristi se postojeći .next'
else
  log 'next build'
  t0=$(date +%s)
  if ! npm run build >"$LOGS/build.log" 2>&1; then
    tail -n 150 "$LOGS/build.log" >&2
    die 'npm run build nije uspeo'
  fi
  tail -n 40 "$LOGS/build.log"
  step_done 'next build' "$t0"
fi

log "next start na $BASE_URL"
t0=$(date +%s)
if command -v setsid >/dev/null 2>&1; then
  # sopstvena grupa procesa, da gašenje stigne i do procesa koje next pokrene
  setsid node_modules/.bin/next start -H 127.0.0.1 -p "$APP_PORT" >"$LOGS/server.log" 2>&1 &
else
  node_modules/.bin/next start -H 127.0.0.1 -p "$APP_PORT" >"$LOGS/server.log" 2>&1 &
fi
SERVER_PID=$!
export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--dns-result-order=ipv4first"
healthy=0
for _ in $(seq 1 120); do
  if node_eval "fetch(process.argv[1]).then((r)=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))" \
    "$BASE_URL/api/prodavnica/zdravlje"; then
    healthy=1
    break
  fi
  kill -0 "$SERVER_PID" 2>/dev/null || { tail -n 60 "$LOGS/server.log" >&2; die 'server se ugasio pri pokretanju'; }
  sleep 1
done
[ "$healthy" = 1 ] || { tail -n 60 "$LOGS/server.log" >&2; die 'zdravlje prodavnice nije 200 ni posle 120 s'; }
step_done 'next start (zdravlje 200)' "$t0"

log 'domen prodavnice: preusmerenja, sitemap, robots'
t0=$(date +%s)
redirect_of() {
  node_eval "fetch(process.argv[1],{redirect:'manual'}).then((r)=>process.stdout.write(r.status+' '+(r.headers.get('location')||''))).catch(()=>process.exit(1))" "$1"
}
expect_redirect() {
  local got
  got=$(redirect_of "$BASE_URL$1") || die "zahtev $1 nije uspeo"
  case "$got" in
    "307 $2" | "307 $BASE_URL$2") printf '  %s -> %s\n' "$1" "${got#307 }" ;;
    *) die "preusmerenje $1: očekivano 307 na $2, dobijeno '$got'" ;;
  esac
}
body_of() {
  node_eval "fetch(process.argv[1]).then(async(r)=>{if(r.status!==200)process.exit(2);process.stdout.write(await r.text())}).catch(()=>process.exit(1))" "$1"
}
expect_redirect / /prodavnica
expect_redirect '/blog?strana=2' 'https://unazdravahrana.com/blog?strana=2'
expect_redirect /recepti/proba https://unazdravahrana.com/recepti/proba
expect_redirect /rss.xml https://unazdravahrana.com/rss.xml
sitemap=$(body_of "$BASE_URL/sitemap.xml") || die 'sitemap.xml nije 200'
case "$sitemap" in *"<loc>$BASE_URL/prodavnica</loc>"*) ;; *) die 'sitemap prodavnice nema /prodavnica' ;; esac
case "$sitemap" in *"<loc>$BASE_URL/prodavnica/proizvod/"*) ;; *) die 'sitemap prodavnice nema artikle iz baze' ;; esac
case "$sitemap" in *"/blog"* | *"/recepti"*) die 'sitemap prodavnice navodi strane sajta' ;; esac
robots=$(body_of "$BASE_URL/robots.txt") || die 'robots.txt nije 200'
case "$robots" in *"Sitemap: $BASE_URL/sitemap.xml"*) ;; *) die 'robots.txt ne pokazuje na sitemap prodavnice' ;; esac
step_done 'domen prodavnice (preusmerenja, sitemap, robots)' "$t0"

log 'Playwright'
t0=$(date +%s)
if [ -z "${CHROMIUM_PATH:-}" ]; then
  CHROMIUM_PATH=$(command -v chromium || command -v chromium-browser || true)
fi
export CHROMIUM_PATH
[ -n "$CHROMIUM_PATH" ] && printf 'Chromium: %s\n' "$("$CHROMIUM_PATH" --version 2>/dev/null || printf '%s' "$CHROMIUM_PATH")"
PW_TMP=$(mktemp -d /tmp/una-pw.XXXXXX)
PW_ARGS=()
for spec in ${E2E_SPECS:-}; do PW_ARGS+=("tests/e2e/$spec"); done
if [ -n "${E2E_GREP:-}" ]; then PW_ARGS+=(--grep "$E2E_GREP"); fi
set +e
TMPDIR="$PW_TMP" E2E_BASE_URL="$BASE_URL" E2E_STAFF_TEMP_PASSWORD=1234   node_modules/.bin/playwright test "${PW_ARGS[@]+"${PW_ARGS[@]}"}"
pw_code=$?
set -e
if [ "$pw_code" = 0 ]; then step_done 'Playwright' "$t0"; fi

# E2E_AFTER radi i kad neki test padne (snimci su korisni baš tada); server još radi
if [ -n "${E2E_AFTER:-}" ]; then
  log 'E2E_AFTER'
  t1=$(date +%s)
  if TMPDIR="$PW_TMP" E2E_BASE_URL="$BASE_URL" bash -c "$E2E_AFTER"; then
    step_done 'E2E_AFTER' "$t1"
  else
    STEPS+=('E2E_AFTER: NEUSPEH')
  fi
fi

if [ "$pw_code" != 0 ]; then
  # stanje stranice u trenutku pada (Playwright ARIA snimak; samo probni podaci)
  for ctx in test-results/*/error-context.md; do
    [ -f "$ctx" ] || continue
    printf '\n-- %s --\n' "$ctx" >&2
    head -c 2500 "$ctx" >&2
  done
  printf '\n-- poslednje linije loga servera --\n' >&2
  tail -n 80 "$LOGS/server.log" >&2
  die "Playwright: neuspešni testovi (kod $pw_code)"
fi
