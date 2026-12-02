-- Akcijska cena je odvojena od redovne cene koju uvoz iz kase ažurira.
alter table shop.products
  add column promotion_price numeric(12, 2)
    check (promotion_price is null or promotion_price > 0),
  add column recommendation_category_id integer references shop.categories(id) on delete set null;

create table if not exists shop.pezar_price_sync (
  singleton boolean primary key check (singleton),
  last_capture_at timestamptz not null
);
grant select on shop.pezar_price_sync to shop_app;
revoke insert, update, delete on shop.pezar_price_sync from shop_app;
