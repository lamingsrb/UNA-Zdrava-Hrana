// Zajednička podešavanja za postepeno pojavljivanje kartica (framer-motion, whileInView).
// Početno stanje je isto na serveru i u pregledaču (inače hidratacija ostavi karticu providnom);
// kada korisnik traži manje pokreta prelaz traje 0 s — kartica se samo pojavi, bez pomeranja.
export const REVEAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const REVEAL_INITIAL = { opacity: 0, y: 18 }

export const REVEAL_VISIBLE = { opacity: 1, y: 0 }

export const REVEAL_VIEWPORT = { once: true, margin: '0px 0px -40px 0px' }

export function revealTransition(reduce: boolean | null, index: number, columns: number = 4) {
  if (reduce) return { duration: 0 }
  return { duration: 0.45, ease: REVEAL_EASE, delay: (index % columns) * 0.06 }
}
