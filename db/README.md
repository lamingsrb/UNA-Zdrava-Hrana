# Baza online prodavnice (šema `shop`)

Postgres 15+ (produkcija: zaseban Postgres samo za prodavnicu). Aplikacija se povezuje kao rola
`shop_app` (samo prava nad šemom `shop`); migracije i početne naloge pokreće vlasnik baze.
Lozinke, URL-ovi baze i tajne se **nikad** ne upisuju u repozitorijum — repozitorijum je javan.

## Promenljive okruženja (samo imena)

| Ime | Ko koristi | Značenje |
|---|---|---|
| `DATABASE_URL` | aplikacija | konekcija role `shop_app` |
| `DATABASE_SSL` | aplikacija i skripte | `disable` samo za lokalnu bazu bez TLS-a; `verify-full` uključuje i proveru sertifikata servera (podrazumevano `require` šifruje bez provere) — uključiti posle provere sa pooler-om |
| `DATABASE_POOL_MAX` | aplikacija | najviše konekcija po instanci (podrazumevano malo) |
| `SHOP_SECRET` | aplikacija | tajna za tokene i HMAC (najmanje 32 znaka, nasumična) |
| `SHOP_COOKIE_SECURE` | aplikacija | `0` samo za lokalni http (testovi); u produkciji se ne postavlja |
| `SHOP_CLIENT_IP_HEADER` | aplikacija | iza Cloudflare tunela `cf-connecting-ip`: IP klijenta (ograničenja prijava i porudžbina) čita se samo iz tog zaglavlja, a port aplikacije ne sme biti dostupan mimo tunela; na Vercelu se ne postavlja |
| `NEXT_PUBLIC_SITE_URL` | aplikacija | javna adresa ove instance (na serveru prodavnice: adresa prodavnice) |
| `NEXT_PUBLIC_SHOP_ORIGIN` | sajt i prodavnica (build) | adresa prodavnice kad je na svom domenu (`https://prodavnica.unazdravahrana.com`): sajt šalje putanje prodavnice tamo i linkuje je; za sajt je u `.env.production`, a bez nje je sve na jednom mestu (`next dev`) |
| `NEXT_PUBLIC_MAIN_SITE_ORIGIN` | prodavnica (build) | adresa sajta za linkove i preusmerenja iz prodavnice (podrazumevano `https://unazdravahrana.com`) |
| `ADMIN_DATABASE_URL` | skripte | konekcija vlasnika baze (migracije, nalozi) — direktna ili session (5432), ne transaction pooler (6543): `migrate.mjs` drži advisory lock kroz sesiju |
| `STAFF_TEMP_PASSWORD_LAZAR`, `STAFF_TEMP_PASSWORD_RADNICE` | `bootstrap-staff.mjs` | privremena lozinka po nalogu (menja se pri prvoj prijavi); `STAFF_TEMP_PASSWORD` je zajednička rezerva. Van lokalne baze i za `--emit-sql`: najmanje 12 znakova i vlasnik ne deli lozinku sa radnicama |
| `SHOP_APP_PASSWORD` | `bootstrap-staff.mjs` | lozinka role `shop_app` (16–200 ASCII znakova) |
| `E2E_ALLOW_SEED` | `seed-fake.mjs` | `1` dozvoljava probni katalog — samo lokalna baza označena kao probna (`comment on database … is 'una-e2e'`, postavlja `tests/e2e.sh`) |

Bez `DATABASE_URL` i `SHOP_SECRET` sajt radi normalno, a prodavnica prikazuje poruku da trenutno
nije dostupna (build ne zavisi od baze).

## Redosled za novu bazu

```bash
# 1) šema, kategorije i podrazumevana podešavanja (db/migrations/*.sql, redom, svaka u transakciji)
ADMIN_DATABASE_URL=… node scripts/shop/migrate.mjs            # --dry-run: samo prikaže šta čeka

# 2) nalozi "lazar" (admin) i "radnice" (worker) + lozinka role shop_app
STAFF_TEMP_PASSWORD_LAZAR=… STAFF_TEMP_PASSWORD_RADNICE=… SHOP_APP_PASSWORD=… ADMIN_DATABASE_URL=…   node scripts/shop/bootstrap-staff.mjs
#    bez paketa postgres (samo Node): --emit-sql <fajl van repozitorijuma> pa SQL u SQL editor
#    postojeći nalozi se ne menjaju; nova privremena lozinka i odjava svih sesija: --reset
#    (samo jedan nalog: --reset --only radnice)

# 3) katalog iz izvoza kase + pregledanih JSONL serija (radi bez zavisnosti, samo Node 24)
node scripts/shop/catalog-import.mjs --csv <katalog.csv> --clean <folder sa batch_*.jsonl> --out <folder van repozitorijuma>
#    piše catalog_001.sql… i summary.json; SQL se primenjuje redom (psql ili SQL editor)
```

Pravila uvoza kataloga:

- aktivan je artikal koji je uključen, ima kategoriju, pouzdanost klasifikacije nije `low` i
  prodavan je u poslednjih 90 dana ili ima stanje; ostali se uvoze kao neaktivni;
- istaknuta su po 2 najprodavanija aktivna artikla iz svake kategorije, najviše 24 ukupno;
- količine: komad — korak 1, najviše 20 po porudžbini (50 kad je cena ispod 150 RSD);
  na meru — korak i minimum 0,1 kg, najviše 5 kg; vrednosti iz JSONL-a imaju prednost;
- artikal koji već postoji (ista šifra) dobija samo nov naziv sa kase, cenu, bar-kod i
  popularnost — izmene iz Kontrolne table (naziv, opis, fotografija, kategorija) ostaju.

Izvoz kase i generisani SQL su poslovni podaci — ne idu u git.

Provera bez baze: `node scripts/shop/bootstrap-staff.mjs --self-test`,
`node scripts/shop/seed-fake.mjs --dry-run`.

## Migracije

- Ime fajla: `NNNN_ime.sql` (mala slova). Verzija = ime bez `.sql`, upisuje se u
  `shop.schema_migrations` u istoj transakciji kao i sama migracija.
- Fajl ne sme da sadrži `begin`/`commit` — runner otvara transakciju.
- Primenjena migracija se ne menja; ispravka ide u novu migraciju.
- `0001_shop_init.sql` pravi šemu, rolu `shop_app` (bez prijave dok joj `bootstrap-staff.mjs`
  ne postavi lozinku), prava i RLS; `0002` kategorije; `0003` javne podatke prodavca (naziv,
  adresa, e-mail, telefon) samo tamo gde su prazni; `0004` oduzima `shop_app`-u izmenu i
  brisanje dnevnika izmena i istorije porudžbina (samo dopisivanje); `0005` rok isporuke čini
  neobaveznim i briše podrazumevani „1–3 radna dana" koji vlasnik nije upisao. PIB, matični broj,
  cenu dostave, prag besplatne dostave, rok isporuke i rok za porudžbine upisuje vlasnik u
  Kontrolnoj tabli → Podešavanja.

## Testovi

`tests/e2e.sh` (na hp-dev, posle `npm ci`) podiže Postgres 16 u Docker kontejneru, primenjuje
migracije, naloge (privremena lozinka `1234`, dozvoljena samo u lokalnoj test bazi), probni katalog iz
`scripts/shop/fixtures/e2e-products.json`, radi SQL provere, `next build` i `next start`, pa
pokreće Playwright (`tests/e2e/*.spec.ts`) preko `http://localhost:<port>` — ne preko 127.0.0.1, jer
Next u middleware-u prepisuje 127.0.0.1 u localhost pa kolačići posle preusmerenja ne bi stizali.
`E2E_DB_ONLY=1` proverava samo bazu i skripte;
`E2E_SKIP_BUILD=1` preskače build. Kontejner se uvek uklanja na kraju.
