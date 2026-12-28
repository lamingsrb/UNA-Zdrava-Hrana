-- Popularnost iz kase, istorija porudžbina u dnevniku i privremena lozinka kupca.

-- Popularnost se osvežava jednom dnevno iz prodaje na kasi. Kao ni očitavanje cene i stanja, to nije
-- izmena proizvoda, pa ne pomera datum u mapi sajta.
drop trigger products_touch on shop.products;
create trigger products_touch before update on shop.products for each row
  when (
    (to_jsonb(old) - array['price_checked_at', 'pos_stock', 'pos_stock_at', 'popularity'])
    is distinct from
    (to_jsonb(new) - array['price_checked_at', 'pos_stock', 'pos_stock_at', 'popularity'])
  )
  execute function shop.touch_updated_at();

alter table shop.pezar_price_sync add column if not exists last_sales_day date;

-- Dnevnik izmena čita i istoriju porudžbina, po vremenu.
create index if not exists order_events_created_idx on shop.order_events (created_at desc);

-- Lozinku koju kupcu da radnja mora da zameni svojom.
alter table shop.customers add column if not exists password_temp boolean not null default false;
