-- 0012_closed_reason: šta kupac vidi dok prodavnica ne prima porudžbine.
--   uskoro = još nije zvanično puštena u rad („Uskoro otvaramo")
--   pauza  = radila je, pa je na kratko zatvorena (praznik, godišnji odmor)
-- Kad je vlasnik otvori, razlog prelazi na „pauza", pa sledeće zatvaranje više ne najavljuje otvaranje.

alter table shop.settings
  add column closed_reason text not null default 'uskoro'
    constraint settings_closed_reason_check check (closed_reason in ('uskoro', 'pauza'));

-- Dok ovoga nije bilo, poruka o otvaranju je 28.12.2026. upisana kao vlasnikov tekst. Sada stoji u kodu.
update shop.settings
set closed_message = null
where id = true
  and closed_message = 'Prodavnica još nije zvanično puštena u rad. Slobodno razgledajte, a čim otvorimo moći ćete i da poručite.';
