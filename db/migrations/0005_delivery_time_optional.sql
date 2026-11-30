-- Rok isporuke se prikazuje kupcu samo kada ga vlasnik upiše u Kontrolnoj tabli → Podešavanja.
-- Ranija podrazumevana vrednost '1–3 radna dana' nije bila podatak vlasnika, a prikazivala se kao
-- obećanje u kasi, korpi i uslovima kupovine (revizija 30.11.2026).
-- Briše se samo ta podrazumevana vrednost u podešavanjima koja niko iz osoblja još nije sačuvao.

alter table shop.settings alter column delivery_time_text drop default;
alter table shop.settings alter column delivery_time_text drop not null;

update shop.settings
set delivery_time_text = null
where id = true
  and updated_by is null
  and delivery_time_text = '1–3 radna dana';
