-- Stanje iz kase: price-sync upisuje količinu po šifri i menja stanje u prodavnici kad se roba potroši ili stigne.

-- Očitavanje kase osvežava samo svoje kolone na dva sata. To nije izmena proizvoda: ne sme da pomeri
-- datum u mapi sajta niti da vlasniku usred uređivanja javi da je neko drugi menjao proizvod.
drop trigger products_touch on shop.products;
create trigger products_touch before update on shop.products for each row
  when (
    (to_jsonb(old) - array['price_checked_at', 'pos_stock', 'pos_stock_at'])
    is distinct from
    (to_jsonb(new) - array['price_checked_at', 'pos_stock', 'pos_stock_at'])
  )
  execute function shop.touch_updated_at();

-- Kasa vodi robu na gram i na komad. Manje od najmanje količine koju kupac može da poruči isto je što i nema.
-- Minus znači da je roba primljena pod drugom šifrom, a prodaje se pod ovom: ima je.
create function shop.till_stock_status(quantity numeric, unit text, min_qty numeric)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when quantity is null then null
    when quantity < 0 then 'na_stanju'
    when quantity < min_qty then 'nema'
    when unit = 'kom' and quantity <= 2 then 'malo'
    when unit = 'kg' and quantity <= 0.5 then 'malo'
    else 'na_stanju'
  end
$$;

create table if not exists shop.pezar_price_sync (
  singleton boolean primary key check (singleton),
  last_capture_at timestamptz not null
);
alter table shop.pezar_price_sync add column if not exists last_stock_at timestamptz;
