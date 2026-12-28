// Zlatna mašna i traka: znak da prodavnica tek treba da se otvori. Samo ukras, bez hukova i bez id-jeva u
// SVG-u (kao ProductArt), pa može više puta na istoj strani. Animacije su CSS i miruju uz „manje pokreta".

const GOLD = { deep: '#86571E', dark: '#A87122', main: '#E3BC5F', shade: '#C98F2B', knot: '#D9A53C', soft: '#EDD493', pale: '#F6E8C5' }

/** `lively` njiše krajeve trake i pušta mašnu da „iskoči" pri učitavanju; u tekstu i korpi stoji mirna. */
export function Bow({ className = '', lively = false }: { className?: string; lively?: boolean }) {
  const tail = lively ? 'motion-safe:animate-ribbon-sway' : ''
  return (
    <svg viewBox="0 0 240 190" aria-hidden="true" focusable="false" className={`${lively ? 'motion-safe:animate-bow-in' : ''} ${className}`}>
      <g className={tail} style={{ transformOrigin: '120px 88px' }}>
        <path d="M112 88C100 116 78 146 46 170l26 2 6 16c30-24 48-58 50-92z" fill={GOLD.shade} />
        <path d="M112 88C100 116 78 146 46 170l10 1c32-25 52-53 62-79z" fill={GOLD.main} />
      </g>
      <g className={tail} style={{ transformOrigin: '120px 88px', animationDelay: '-2.6s' }}>
        <path d="M128 88c12 28 34 58 66 82l-26 2-6 16c-30-24-48-58-50-92z" fill={GOLD.shade} />
        <path d="M128 88c12 28 34 58 66 82l-10 1c-32-25-52-53-62-79z" fill={GOLD.main} />
      </g>
      {/* unutrašnjost petlji */}
      <path d="M114 76C86 56 54 46 38 53c-10 8-6 33 14 39 22 5 46 1 62-6z" fill={GOLD.deep} />
      <path d="M126 76c28-20 60-30 76-23 10 8 6 33-14 39-22 5-46 1-62-6z" fill={GOLD.deep} />
      {/* petlje */}
      <path d="M116 76C92 34 48 4 22 18-4 32 4 92 34 104c28 10 60 0 82-18-22 6-54 10-70-2-14-10-12-28 2-30 20-2 48 8 68 22z" fill={GOLD.main} />
      <path d="M124 76c24-42 68-72 94-58 26 14 18 74-12 86-28 10-60 0-82-18 22 6 54 10 70-2 14-10 12-28-2-30-20-2-48 8-68 22z" fill={GOLD.main} />
      <path d="M104 62C84 36 50 16 28 26 16 32 14 50 16 66c4-22 14-30 30-28 22 4 44 16 62 32z" fill={GOLD.pale} opacity={0.85} />
      <path d="M136 62c20-26 54-46 76-36 12 6 14 24 12 40-4-22-14-30-30-28-22 4-44 16-62 32z" fill={GOLD.pale} opacity={0.85} />
      {/* čvor */}
      <rect x={102} y={60} width={36} height={42} rx={14} fill={GOLD.knot} />
      <path d="M115 62c-3 13-2 25 2 38h7c3-12 3-25 0-38z" fill={GOLD.soft} />
      <path d="M109 66c-4 11-4 21 1 31M131 66c4 11 4 21-1 31" fill="none" stroke={GOLD.dark} strokeWidth={2.4} strokeLinecap="round" opacity={0.7} />
    </svg>
  )
}

/**
 * Satenska traka sa sjajem koji povremeno pređe preko nje. `className` je postavlja (absolute, ugao, širina);
 * `thin` je tanka ivica, na kojoj šav ne bi mogao da se vidi.
 */
export function Ribbon({ className = '', thin = false }: { className?: string; thin?: boolean }) {
  return (
    <span aria-hidden="true" className={`block overflow-hidden bg-ribbon ${className}`}>
      {thin ? null : (
        <>
          <span className="absolute inset-x-0 top-[14%] h-px bg-ribbon-stitch" />
          <span className="absolute inset-x-0 bottom-[14%] h-px bg-ribbon-stitch" />
        </>
      )}
      <span className="absolute inset-y-0 left-0 w-1/5 -translate-x-full bg-gradient-to-r from-white/0 via-white/70 to-white/0 motion-safe:animate-ribbon-shine" />
    </span>
  )
}
