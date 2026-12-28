// Samo za klijentske komponente: da li ekran odgovara media upitu (npr. "(min-width: 640px)").
// Na serveru i pre prvog efekta vraća false — fioka i meni tada koriste mobilnu animaciju.
import { useEffect, useState } from 'react'

export const WIDE_QUERY = '(min-width: 640px)'
/** od ove širine prodavnica ima zaglavlje sa menijem umesto donje trake */
export const DESKTOP_QUERY = '(min-width: 1024px)'

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', update)
      return () => media.removeEventListener('change', update)
    }
    // stariji Safari
    media.addListener(update)
    return () => media.removeListener(update)
  }, [query])

  return matches
}
