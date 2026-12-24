# unazdravahrana.com na Cloudflare Workers Free

**Stanje: unazdravahrana.com i www rade na Cloudflare-u od 24.12.2026. u 10:48. Vercel Git objava je isključena.**

Ovde je samo glavni sajt (početna, blog, recepti). Prodavnica, Pult i Kontrolna tabla ostaju na serveru iza
`prodavnica.unazdravahrana.com` i ovaj folder ih ne menja.

## Kako radi

- `node cloudflare/build.mjs` pravi statičku verziju sajta u `cloudflare/dist`. Build se radi u privremenoj
  kopiji bez ruta prodavnice, a `next/image` slike se pripremaju unapred. `npm run build` za Vercel i server
  prodavnice ostaje isti.
- Postojeći fajlovi se isporučuju besplatno i bez pokretanja koda. `cloudflare/worker.js` se pokreće samo za
  preusmerenja u prodavnicu (lista iz `src/lib/shop/hosting-redirects.js`), statistiku `/_stats`, adrese kojih nema
  i `*.mp4` (`cloudflare/media.js`: Safari pušta video samo uz delimične odgovore).
- `www` vodi na glavni domen preko malog Worker-a `www-redirect` (izvor: repo `bizflowai-landing`, `cloudflare/www`).
- `release.json` pokazuje koji commit je uživo: https://unazdravahrana.com/release.json
- Sajt nema tajne.

## Objava

Push na `main` pokreće Workers Builds: `node cloudflare/build.mjs`, pa `npx wrangler@4.177.0 deploy`.
ContentStudio dnevni blog potvrđuje tek kada je taj commit uživo iz Git build-a i kada se članak javno otvara.

Nova strana koja traži server ili bazu ne može u statički build: dodaj je u `SERVER_ONLY` u `build.mjs` i
preusmeri na prodavnicu, ili je napravi kao običnu stranu. Test: `node --test tests/cloudflare/*.test.mjs`.

## Domen

Rute `unazdravahrana.com/*` -> `una-zdrava-hrana` i `www.unazdravahrana.com/*` -> `www-redirect`. DNS zapisi i dalje
pokazuju na Vercel, ali su uključeni kroz Cloudflare (narandžasti oblak), pa rute odgovaraju pre Vercela.
Podešavanja zone: Always Use HTTPS uključeno; blokada AI botova i Rocket Loader isključeni (menjali bi strane).

## Povratak na Vercel

1. Ako su posle prelaska objavljeni novi blogovi, prvo iz `vercel.json` ukloni `"git": { "deploymentEnabled": false }`
   i pošalji `main`; Vercel tada sam objavi sajt, pa stari sajt ima iste članke.
2. Cloudflare -> DNS -> `unazdravahrana.com` i `www`: oba zapisa prebaci na **DNS only** (sivi oblak).
   Zapis `prodavnica` i mejl zapise ne diraj. Posetioci prelaze za oko pet minuta.
3. U ContentStudio `config/sites.json` ukloni `hosting` za ovaj sajt i vrati `"require_vercel_deploy": true`.

## Besplatni limiti

100.000 pokretanja Worker-a dnevno za ceo nalog (statički fajlovi se ne broje), 10 ms CPU po zahtevu,
20.000 fajlova po verziji (sada oko 2.600), 25 MiB po fajlu, 3.000 minuta build-a mesečno.
Build staje pre objave ako bi neki limit fajlova bio prekoračen.
