'use client'

// Dugačka strana na telefonu podeljena na kartice, da svaka stane na ekran. Na širokom ekranu (lg) su svi
// delovi vidljivi, a birač kartica se ne prikazuje.
import { useCallback, useState } from 'react'

export function usePhoneParts<T extends string>(first: T): { part: T; open: (next: T) => void; inPart: (name: T) => string } {
  const [part, setPart] = useState<T>(first)
  const open = useCallback((next: T) => setPart(next), [])
  return { part, open, inPart: (name) => (name === part ? '' : 'max-lg:hidden') }
}
