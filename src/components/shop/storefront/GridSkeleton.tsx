// Kostur mreže artikala dok se strana učitava, istih razmera kao prave kartice. Pulsiranje se gasi
// kada korisnik traži manje pokreta.
import { GRID_CLASS } from './grid-class'

const BONE = 'rounded-full bg-forest-900/[0.07] motion-safe:animate-pulse'

export function ProductGridSkeleton({ count = 8, className = '' }: { count?: number; className?: string }) {
  const cells: number[] = []
  for (let i = 0; i < count; i++) cells.push(i)
  return (
    <ul aria-hidden="true" className={`${GRID_CLASS.full} ${className}`}>
      {cells.map((i) => (
        <li key={i} className="min-w-0">
          <div className="aspect-square w-full rounded-[22px] bg-forest-900/[0.06] motion-safe:animate-pulse" />
          <div className={`mt-3 h-4 w-1/2 ${BONE}`} />
          <div className={`mt-2 h-3.5 w-11/12 ${BONE}`} />
          <div className={`mt-1.5 h-3.5 w-2/3 ${BONE}`} />
        </li>
      ))}
    </ul>
  )
}
