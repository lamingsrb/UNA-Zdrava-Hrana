-- Javni podaci prodavca u podešavanjima (isti kao na sajtu: naziv, adresa radnje, e-mail, telefon).
-- Popunjava samo prazna polja — ono što je vlasnik već upisao u Kontrolnoj tabli ostaje.
-- Namerno se NE postavljaju: rok za porudžbine (order_cutoff_text), cena dostave
-- (delivery_fee), besplatna dostava (free_delivery_over), PIB i matični broj — njih upisuje
-- vlasnik. courier_name ostaje podrazumevani 'kurirska služba'. Bezbedno za ponovno pokretanje.

insert into shop.settings (id) values (true) on conflict (id) do nothing;

update shop.settings
set
  seller_name = coalesce(seller_name, 'UNA Zdrava Hrana'),
  seller_address = coalesce(seller_address, 'Slobodana Penezića Krcuna, 34000 Kragujevac (kod mosta u Bresnici)'),
  seller_email = coalesce(seller_email, 'una.zdravahrana@gmail.com'),
  seller_phone = coalesce(seller_phone, '+38134387257'),
  updated_at = now()
where id = true
  and (seller_name is null or seller_address is null or seller_email is null or seller_phone is null);
