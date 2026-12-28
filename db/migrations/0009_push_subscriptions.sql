-- 0009_push_subscriptions: obaveštenja na telefon i tablet osoblja (Web Push).
-- Uređaj se prijavljuje iz Pulta ili Kontrolne table; poruku šifruje aplikacija, a šalje posrednik.

create table shop.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references shop.staff(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  -- npr. "Android, Chrome", da vlasnik vidi koji su uređaji prijavljeni
  device text check (device is null or char_length(device) <= 80),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  failures integer not null default 0
);
create index push_subscriptions_staff_idx on shop.push_subscriptions (staff_id);

-- poruka samo za jedan uređaj (potvrda posle uključivanja); null = svi uređaji osoblja
alter table shop.notifications
  add column subscription_id uuid references shop.push_subscriptions(id) on delete cascade;

grant select, insert, update, delete on shop.push_subscriptions to shop_app;
alter table shop.push_subscriptions enable row level security;
create policy shop_app_all on shop.push_subscriptions for all to shop_app using (true) with check (true);
