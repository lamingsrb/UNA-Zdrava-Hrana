-- Dnevnik izmena (audit_log) i istorija porudžbine (order_events) su samo za dopisivanje.
-- Aplikacija ih nikad ne menja niti briše, pa ni greška u kodu ni zloupotreba konekcije shop_app
-- ne može da izbriše trag o tome ko je šta uradio. Čitanje i upis novih redova ostaju.

revoke update, delete, truncate on shop.audit_log, shop.order_events from shop_app;
