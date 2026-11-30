-- Početne kategorije online prodavnice (javni podaci; vlasnik ih menja iz Kontrolne table).
insert into shop.categories (slug, name, description, icon, tone, position) values
  ('slatkisi-i-grickalice', 'Slatkiši i grickalice', 'Čokolade, keksi, pločice, krekeri i grickalice za svaki dan.', 'candy', 'rose', 10),
  ('brasno-zitarice-testenine', 'Brašno, žitarice i testenine', 'Integralna brašna, pahuljice, pirinač, kinoa i testenine.', 'wheat', 'amber', 20),
  ('bez-glutena', 'Bez glutena', 'Proizvodi bez glutena za svakodnevnu ishranu.', 'wheat-off', 'lime', 30),
  ('orasasti-plodovi-semenke', 'Orašasti plodovi, semenke i suvo voće', 'Bademi, lešnici, semenke, suvo voće i mešavine.', 'nut', 'orange', 40),
  ('cajevi-i-kafa', 'Čajevi i kafa', 'Biljni i zeleni čajevi, kafa i zamene za kafu.', 'coffee', 'leaf', 50),
  ('sokovi-i-napici', 'Sokovi i napici', 'Prirodni sokovi, sirupi i biljni napici.', 'cup-soda', 'sky', 60),
  ('med-i-namazi', 'Med i namazi', 'Med, pčelinji proizvodi, kremovi i namazi.', 'honey', 'honey', 70),
  ('ulja-i-sirce', 'Ulja i sirće', 'Hladno ceđena ulja, kokosovo ulje i sirće.', 'droplets', 'lime', 80),
  ('zacini-i-dodaci', 'Začini i dodaci', 'Začini, so, zaslađivači i dodaci jelima.', 'sprout', 'orange', 90),
  ('suplementi-i-vitamini', 'Suplementi i vitamini', 'Vitamini, minerali i dodaci ishrani.', 'pill', 'violet', 100),
  ('sportska-ishrana', 'Sportska ishrana', 'Proteini, pločice i napici za aktivne.', 'dumbbell', 'sky', 110),
  ('prirodna-kozmetika', 'Prirodna kozmetika', 'Nega lica, kose i tela, eterična ulja i sapuni.', 'sparkles', 'rose', 120),
  ('za-bebe-i-decu', 'Za bebe i decu', 'Kašice, grickalice i nega za najmlađe.', 'baby', 'sky', 130),
  ('veganski-proizvodi', 'Veganski proizvodi', 'Biljne zamene, tofu, napici i namirnice bez životinjskog porekla.', 'vegan', 'leaf', 140),
  ('mlecni-i-rashladjeni', 'Mlečni i rashlađeni', 'Rashlađeni proizvodi — samo za lično preuzimanje u radnji.', 'milk', 'sky', 150),
  ('gotova-hrana-i-konzerve', 'Gotova hrana i konzerve', 'Paštete, konzerve, supe i brza zdrava jela.', 'soup', 'amber', 160),
  ('za-domacinstvo', 'Za domaćinstvo', 'Ekološka sredstva za čišćenje i proizvodi za dom.', 'home', 'stone', 170),
  ('za-torte-i-proslave', 'Za torte i proslave', 'Kore, ukrasi, svećice i sve za rođendane i proslave.', 'cake', 'honey', 180)
on conflict (slug) do nothing;
