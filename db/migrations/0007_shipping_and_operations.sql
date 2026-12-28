-- Slanje poštom, tačna adresa, naplata pouzeća, deklaracije, istorija cena i evidencija reklamacija.
-- Samo dodaje kolone i tabele; postojeće porudžbine i artikli zadržavaju svoje vrednosti.

-- ---------------------------------------------------------------- porudžbina

alter table shop.orders
  add column street text check (street is null or char_length(street) <= 120),
  add column house_number text check (house_number is null or char_length(house_number) <= 20),
  add column address_extra text check (address_extra is null or char_length(address_extra) <= 120),
  add column phone2 text check (phone2 is null or char_length(phone2) <= 20),
  -- šta radimo kad artikla nema: bira kupac u kasi
  add column substitution text not null default 'pozovi' check (substitution in ('pozovi', 'zameni', 'izostavi')),
  add column source text not null default 'sajt' check (source in ('sajt', 'telefon')),
  -- ko plaća prevoz: kupac kuriru na vratima, kupac nama (u otkupnini) ili radnja
  add column delivery_payer text check (delivery_payer is null or delivery_payer in ('kupac_kuriru', 'kupac_radnji', 'radnja')),
  -- rezultat provere adrese kod Pošte (upisuje posrednik)
  add column address_status text check (address_status is null or address_status in ('ispravna', 'neispravna')),
  add column address_message text check (address_message is null or char_length(address_message) <= 300),
  add column address_resolved jsonb check (address_resolved is null or jsonb_typeof(address_resolved) = 'object'),
  add column address_checked_at timestamptz,
  add column receipt_number text check (receipt_number is null or char_length(receipt_number) <= 60),
  add column receipt_at timestamptz,
  add column cod_paid_amount numeric(12, 2) check (cod_paid_amount is null or cod_paid_amount >= 0),
  add column cod_paid_at date,
  add column refund_amount numeric(12, 2) check (refund_amount is null or refund_amount >= 0),
  -- nova verzija poništava stari link za praćenje
  add column tracking_version integer not null default 1,
  add column possible_duplicate_of integer,
  add column anonymized_at timestamptz;

update shop.orders
set delivery_payer = case
  when delivery_fee is null then 'kupac_kuriru'
  when delivery_fee = 0 then 'radnja'
  else 'kupac_radnji'
end
where delivery_method = 'kurir' and delivery_payer is null;

alter table shop.customers
  add column street text check (street is null or char_length(street) <= 120),
  add column house_number text check (house_number is null or char_length(house_number) <= 20),
  add column address_extra text check (address_extra is null or char_length(address_extra) <= 120);

create index orders_phone_idx on shop.orders (phone, created_at desc);
create index orders_cod_open_idx on shop.orders (delivered_at)
  where status = 'isporucena' and payment_method = 'pouzece' and cod_paid_at is null;

alter table shop.order_items
  -- artikal dodat umesto onog kog nije bilo
  add column replaces_item_id uuid references shop.order_items(id) on delete set null,
  add column returned_quantity numeric(10, 3) check (returned_quantity is null or returned_quantity > 0);

-- Kurir naplaćuje cele dinare, pa se i red i zbir zaokružuju na dinar.
create or replace function shop.recalc_order(p_order_id uuid)
returns void
language sql
set search_path = pg_catalog, shop
as $$
  with sums as (
    select coalesce(sum(round(line_total)) filter (where status = 'ok'), 0) as subtotal,
           count(*) filter (where status = 'ok') as items,
           coalesce(bool_or(unit = 'kg') filter (where status = 'ok'), false) as weighted
    from shop.order_items
    where order_id = p_order_id
  )
  update shop.orders o
  set subtotal = sums.subtotal,
      item_count = sums.items,
      has_weighted = sums.weighted,
      total = sums.subtotal + coalesce(o.delivery_fee, 0),
      updated_at = now()
  from sums
  where o.id = p_order_id;
$$;

-- ---------------------------------------------------------------- artikal

alter table shop.products
  add column weight_g integer check (weight_g is null or weight_g between 1 and 100000),
  add column net_amount numeric(10, 3) check (net_amount is null or net_amount > 0),
  add column net_unit text check (net_unit is null or net_unit in ('g', 'ml', 'kom')),
  add column ingredients text check (ingredients is null or char_length(ingredients) <= 3000),
  add column allergens text check (allergens is null or char_length(allergens) <= 600),
  add column producer text check (producer is null or char_length(producer) <= 300),
  add column origin text check (origin is null or char_length(origin) <= 120),
  add column storage text check (storage is null or char_length(storage) <= 300),
  add column declaration_checked_at timestamptz,
  add column declaration_checked_by text check (declaration_checked_by is null or char_length(declaration_checked_by) <= 80),
  add column price_locked boolean not null default false,
  add column price_checked_at timestamptz,
  add column pos_stock numeric(12, 3),
  add column pos_stock_at timestamptz,
  add column promotion_from date,
  add column promotion_to date,
  add column available_from timestamptz,
  add constraint products_promotion_period check (promotion_from is null or promotion_to is null or promotion_from <= promotion_to),
  add constraint products_net_pair check ((net_amount is null) = (net_unit is null));

create index products_barcode_idx on shop.products (barcode) where barcode is not null;

-- Stara adresa proizvoda trajno vodi na novu.
create table shop.product_redirects (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,120}$'),
  product_id integer not null references shop.products(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function shop.remember_old_slug()
returns trigger
language plpgsql
set search_path = pg_catalog, shop
as $$
begin
  if new.slug is distinct from old.slug then
    insert into shop.product_redirects (slug, product_id) values (old.slug, new.id)
    on conflict (slug) do update set product_id = excluded.product_id, created_at = now();
    delete from shop.product_redirects where slug = new.slug;
  end if;
  return new;
end
$$;
create trigger products_old_slug after update of slug on shop.products
  for each row execute function shop.remember_old_slug();

-- Svaka promena cene, bez obzira da li dolazi iz kase ili iz Kontrolne table.
create table shop.price_history (
  id bigint generated by default as identity primary key,
  product_id integer not null references shop.products(id) on delete cascade,
  price numeric(12, 2) not null,
  old_price numeric(12, 2),
  promotion_price numeric(12, 2),
  source text not null default 'kontrolna tabla',
  changed_at timestamptz not null default now()
);
create index price_history_product_idx on shop.price_history (product_id, changed_at desc);
create index price_history_changed_idx on shop.price_history (changed_at desc);

create or replace function shop.log_price_change()
returns trigger
language plpgsql
set search_path = pg_catalog, shop
as $$
begin
  if tg_op = 'INSERT' then
    insert into shop.price_history (product_id, price, old_price, promotion_price, source)
    values (new.id, new.price, null, new.promotion_price, coalesce(nullif(current_setting('shop.price_source', true), ''), 'novi artikal'));
  elsif new.price is distinct from old.price or new.promotion_price is distinct from old.promotion_price then
    insert into shop.price_history (product_id, price, old_price, promotion_price, source)
    values (new.id, new.price, old.price, new.promotion_price, coalesce(nullif(current_setting('shop.price_source', true), ''), 'kontrolna tabla'));
  end if;
  return new;
end
$$;
create trigger products_price_log after insert or update on shop.products
  for each row execute function shop.log_price_change();

-- Cena iz kase koja traži potvrdu vlasnika (druga jedinica ili prevelik skok).
create table shop.price_reviews (
  product_id integer primary key references shop.products(id) on delete cascade,
  pos_price numeric(12, 2) not null check (pos_price > 0),
  pos_unit text,
  shop_price numeric(12, 2) not null,
  reason text not null check (reason in ('jedinica', 'skok', 'zakljucana')),
  captured_at timestamptz not null default now(),
  -- vlasnik je odlučio da ostane cena sa sajta; važi dok se cena u kasi ponovo ne promeni
  dismissed_at timestamptz
);

-- ---------------------------------------------------------------- slanje

create table shop.shipping_settings (
  id boolean primary key default true check (id),
  -- rucno = broj pošiljke upisuje radnica; post_express = pošiljku upisuje posrednik preko Poštinog servisa
  carrier text not null default 'rucno' check (carrier in ('rucno', 'post_express')),
  tracking_url_template text check (tracking_url_template is null or tracking_url_template ~ '^https://'),
  default_weight_g integer not null default 1000 check (default_weight_g between 1 and 100000),
  max_weight_g integer not null default 30000 check (max_weight_g between 1000 and 200000),
  content_text text not null default 'Prehrambena roba' check (char_length(content_text) between 2 and 100),
  sender_name text check (sender_name is null or char_length(sender_name) <= 80),
  sender_contact text check (sender_contact is null or char_length(sender_contact) <= 80),
  sender_phone text check (sender_phone is null or char_length(sender_phone) <= 20),
  sender_street text check (sender_street is null or char_length(sender_street) <= 120),
  sender_number text check (sender_number is null or char_length(sender_number) <= 20),
  sender_postal text check (sender_postal is null or sender_postal ~ '^[0-9]{5}$'),
  sender_city text check (sender_city is null or char_length(sender_city) <= 80),
  -- račun na koji Pošta uplaćuje otkupninu, u obliku 160-123456-78
  cod_account text check (cod_account is null or cod_account ~ '^[0-9]{3}-[0-9]{1,13}-[0-9]{2}$'),
  payment_code text not null default '189' check (payment_code ~ '^[0-9]{3}$'),
  courier_pickup boolean not null default true,
  -- posle koliko dana se neisplaćena otkupnina smatra kašnjenjem
  cod_due_days integer not null default 7 check (cod_due_days between 1 and 60),
  notify_new_orders boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references shop.staff(id) on delete set null
);
insert into shop.shipping_settings (id) values (true) on conflict (id) do nothing;

-- Javljanje posrednika (Pošta, obaveštenja). Bez tajni: samo stanje i poruka.
create table shop.integration_state (
  name text primary key check (name in ('posta', 'obavestenja', 'posrednik')),
  state text not null check (state in ('nije_povezano', 'povezano', 'greska')),
  message text check (message is null or char_length(message) <= 300),
  checked_at timestamptz not null default now()
);

-- Predaja kuriru: jedan spisak sa potpisom za više paketa.
create table shop.handovers (
  id integer generated by default as identity primary key,
  courier_name text,
  parcels integer not null default 0,
  cod_total numeric(12, 2) not null default 0,
  created_by uuid references shop.staff(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now()
);

create table shop.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references shop.orders(id) on delete cascade,
  carrier text not null check (carrier in ('rucno', 'post_express')),
  -- queued > preparing > submitting > saved; review = nejasan ishod, failed = odbijeno, canceled = poništeno
  state text not null default 'saved'
    check (state in ('queued', 'preparing', 'submitting', 'saved', 'review', 'failed', 'canceled')),
  tracking_number text check (tracking_number is null or char_length(tracking_number) <= 80),
  -- obe oznake su iste pri svakom ponavljanju, pa Pošta prepoznaje istu pošiljku
  external_id text not null check (char_length(external_id) between 3 and 40),
  transaction_id uuid not null default gen_random_uuid(),
  weight_g integer not null check (weight_g between 1 and 200000),
  parcels integer not null default 1 check (parcels between 1 and 20),
  cod_amount numeric(12, 2) not null default 0 check (cod_amount >= 0),
  goods_amount numeric(12, 2) not null default 0 check (goods_amount >= 0),
  note text check (note is null or char_length(note) <= 200),
  manifest_id text,
  label jsonb check (label is null or jsonb_typeof(label) = 'object'),
  postage numeric(12, 2),
  error_code text,
  error_message text check (error_message is null or char_length(error_message) <= 300),
  attempts integer not null default 0,
  claimed_at timestamptz,
  handover_id integer references shop.handovers(id) on delete set null,
  handed_over_at timestamptz,
  label_printed_at timestamptz,
  last_event_code text,
  last_event_text text,
  last_event_place text,
  last_event_at timestamptz,
  returned boolean not null default false,
  tracked_at timestamptz,
  created_by uuid references shop.staff(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- najviše jedna važeća pošiljka po porudžbini
create unique index shipments_one_live_idx on shop.shipments (order_id) where state <> 'canceled' and state <> 'failed';
create unique index shipments_number_idx on shop.shipments (tracking_number) where tracking_number is not null and state <> 'canceled';
create index shipments_external_idx on shop.shipments (external_id);
create index shipments_state_idx on shop.shipments (state, created_at);
create index shipments_handover_idx on shop.shipments (handover_id);
create trigger shipments_touch before update on shop.shipments for each row execute function shop.touch_updated_at();

-- Kretanje pošiljke kako ga javlja Pošta. Ime potpisnika se ne čuva.
create table shop.shipment_events (
  id bigint generated by default as identity primary key,
  shipment_id uuid not null references shop.shipments(id) on delete cascade,
  code text not null,
  description text,
  place text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (shipment_id, code, occurred_at)
);

-- Postojeći ručno upisani brojevi pošiljaka dobijaju svoj red.
insert into shop.shipments (order_id, carrier, state, external_id, tracking_number, weight_g, cod_amount, goods_amount, handed_over_at, created_at)
select o.id, 'rucno', 'saved', 'UNA-' || o.code, o.tracking_number, 1000,
       case when o.payment_method = 'pouzece' then o.total else 0 end, o.subtotal, o.shipped_at, coalesce(o.packed_at, o.created_at)
from shop.orders o
where o.tracking_number is not null and o.delivery_method = 'kurir';

-- Mesta i poštanski brojevi za predloge u kasi (šifarnik puni posrednik ili uvoz).
create table shop.places (
  id integer generated by default as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  search_text text not null,
  rank integer not null default 0,
  unique (name, postal_code)
);
create index places_search_idx on shop.places (search_text text_pattern_ops);

-- ---------------------------------------------------------------- reklamacije, odustanci, povrati

create table shop.claims (
  id integer generated by default as identity primary key,
  order_id uuid references shop.orders(id) on delete set null,
  kind text not null check (kind in ('reklamacija', 'odustanak', 'povrat')),
  status text not null default 'otvorena' check (status in ('otvorena', 'odgovoreno', 'resena', 'odbijena')),
  description text not null check (char_length(description) between 2 and 2000),
  resolution text check (resolution is null or char_length(resolution) <= 2000),
  refund_amount numeric(12, 2) check (refund_amount is null or refund_amount >= 0),
  received_at timestamptz not null default now(),
  answered_at timestamptz,
  resolved_at timestamptz,
  created_by uuid references shop.staff(id) on delete set null,
  created_by_name text,
  updated_at timestamptz not null default now()
);
create index claims_status_idx on shop.claims (status, received_at);
create index claims_order_idx on shop.claims (order_id);
create trigger claims_touch before update on shop.claims for each row execute function shop.touch_updated_at();

-- ---------------------------------------------------------------- obaveštenja

-- Red poruka za vlasnika. Šalje ih posrednik; tekst nema adresu ni telefon kupca.
create table shop.notifications (
  id bigint generated by default as identity primary key,
  kind text not null,
  -- isti ključ se ne šalje dva puta
  dedupe_key text not null unique,
  title text not null check (char_length(title) <= 160),
  body text check (body is null or char_length(body) <= 1000),
  url text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  error text
);
create index notifications_open_idx on shop.notifications (created_at) where sent_at is null;

-- Artikli koje kupci traže a nema ih.
create table shop.product_requests (
  id bigint generated by default as identity primary key,
  product_id integer references shop.products(id) on delete cascade,
  contact text not null check (char_length(contact) between 5 and 120),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index product_requests_open_idx on shop.product_requests (created_at desc) where handled_at is null;

-- ---------------------------------------------------------------- pretraga sa greškom u kucanju

create extension if not exists pg_trgm with schema shop;
create index products_search_trgm_idx on shop.products using gin (search_text shop.gin_trgm_ops);

-- ---------------------------------------------------------------- čišćenje i lični podaci

-- Istekle prijave i stari otisci adresa. Poziva ga posrednik jednom dnevno.
create or replace function shop.daily_cleanup()
returns integer
language plpgsql
set search_path = pg_catalog, shop
as $$
declare
  v_sessions integer;
begin
  delete from shop.sessions where expires_at < now();
  get diagnostics v_sessions = row_count;
  update shop.orders set ip_hash = null where ip_hash is not null and created_at < now() - interval '30 days';
  delete from shop.notifications where created_at < now() - interval '120 days';
  delete from shop.price_history h where h.changed_at < now() - interval '400 days';
  return v_sessions;
end
$$;

-- Brisanje ličnih podataka iz završene porudžbine. Istorija je za aplikaciju samo za dopisivanje,
-- zato ovo radi vlasnik šeme i to samo za jednu porudžbinu.
create or replace function shop.anonymize_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, shop
as $$
declare
  v_done boolean;
begin
  update shop.orders
  set first_name = 'Obrisano', last_name = 'Obrisano', email = null, phone = '', phone2 = null,
      address = case when delivery_method = 'kurir' then 'Obrisano' end, street = null, house_number = null,
      address_extra = null, address_resolved = null, address_message = null, note = null, internal_note = null,
      ip_hash = null, customer_id = null, tracking_version = tracking_version + 1, anonymized_at = now()
  where id = p_order_id and status in ('isporucena', 'vracena', 'otkazana') and anonymized_at is null;
  v_done := found;
  if v_done then
    update shop.order_events set actor_name = null, actor_id = null where order_id = p_order_id and actor_type = 'customer';
    -- izmene podataka i napomene sadrže stare i nove vrednosti
    update shop.order_events set message = null where order_id = p_order_id and kind in ('details', 'note');
    update shop.shipments set label = null, note = null where order_id = p_order_id;
  end if;
  return v_done;
end
$$;

-- ---------------------------------------------------------------- prava i RLS

revoke all on function shop.anonymize_order(uuid) from public;
grant execute on function shop.anonymize_order(uuid) to shop_app;
grant execute on function shop.daily_cleanup() to shop_app;
grant select, insert, update, delete on
  shop.product_redirects, shop.price_history, shop.price_reviews, shop.shipping_settings, shop.integration_state,
  shop.handovers, shop.shipments, shop.shipment_events, shop.places, shop.claims, shop.notifications, shop.product_requests
  to shop_app;
revoke update, truncate on shop.price_history from shop_app;
grant usage, select on all sequences in schema shop to shop_app;

do $$
declare
  t text;
begin
  foreach t in array array[
    'product_redirects', 'price_history', 'price_reviews', 'shipping_settings', 'integration_state', 'handovers',
    'shipments', 'shipment_events', 'places', 'claims', 'notifications', 'product_requests'
  ] loop
    execute format('alter table shop.%I enable row level security', t);
    execute format('create policy shop_app_all on shop.%I for all to shop_app using (true) with check (true)', t);
  end loop;
end
$$;
