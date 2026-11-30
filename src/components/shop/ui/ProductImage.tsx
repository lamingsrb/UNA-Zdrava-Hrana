'use client'

// Slika artikla iz /api/prodavnica/slika/{id}; bez slike (ili ako ne učita) — topli placeholder
// u boji kategorije sa ikonicom i inicijalima (Fraunces), da katalog bez fotografija ipak izgleda sređeno.
import { useState } from 'react'
import type { CategoryTone } from '@/lib/shop/types'
import { productImageUrl } from '@/lib/shop/urls'
import { CategoryIcon } from './CategoryIcon'
import { toneClasses } from './tones'

function initials(name: string): string {
  const words = name
    .replace(/[^0-9A-Za-zčćžšđČĆŽŠĐ\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !/^\d+$/.test(w))
  const letters = words.slice(0, 2).map((w) => w.charAt(0).toUpperCase())
  return letters.join('') || name.charAt(0).toUpperCase()
}

export function ProductImage({
  imageId,
  name,
  tone,
  icon,
  variant = 'm',
  className = '',
  imgClassName = 'object-cover',
  eager = false,
  compact = false,
}: {
  imageId: string | null | undefined
  name: string
  tone?: CategoryTone | null
  icon?: string | null
  /** t = 360px sličica, m = 800px */
  variant?: 't' | 'm'
  /** klase okvira (određuje veličinu, npr. "aspect-square w-full rounded-2xl") */
  className?: string
  imgClassName?: string
  eager?: boolean
  /** mali placeholder (lista, korpa) — samo ikonica, bez inicijala */
  compact?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const t = toneClasses(tone)

  if (imageId && !failed) {
    return (
      <div className={`relative overflow-hidden bg-cream-100 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={productImageUrl(imageId, variant)}
          alt={name}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full ${imgClassName}`}
        />
      </div>
    )
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br ${t.gradient} ${className}`}
      role="img"
      aria-label={name}
    >
      <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/50 blur-2xl" />
      {compact ? (
        <CategoryIcon icon={icon} className={`h-1/2 max-h-8 w-1/2 max-w-8 ${t.icon}`} strokeWidth={1.6} />
      ) : (
        <div className="relative flex flex-col items-center gap-2 px-3 text-center">
          <CategoryIcon icon={icon} className={`h-9 w-9 ${t.icon} opacity-80`} strokeWidth={1.4} />
          <span className={`font-display text-2xl font-semibold tracking-tight ${t.text} opacity-70`}>
            {initials(name)}
          </span>
        </div>
      )}
    </div>
  )
}
