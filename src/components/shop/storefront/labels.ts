// Kratki tekstovi i metapodaci izloga koje koriste i serverske strane i klijentske komponente.
// Bez 'use client' — čiste funkcije, bezbedne i za server i za klijent.
import type { Metadata } from 'next'
import { formatNumber, plural } from '@/lib/shop/format'
import { site } from '@/lib/site'

/** Mali natpis iznad naslova sekcije. */
export const EYEBROW_CLASS = 'font-sans text-xs font-bold uppercase tracking-widest text-leaf-700'

export function productCountLabel(n: number): string {
  return `${formatNumber(n)} ${plural(n, 'proizvod', 'proizvoda', 'proizvoda')}`
}

/** Popust u procentima kada je stara cena veća od nove (najmanje 1%), inače null. */
export function discountPercent(price: number, compareAt: number | null): number | null {
  if (compareAt === null || !(compareAt > price) || price <= 0) return null
  const pct = Math.round((1 - price / compareAt) * 100)
  return pct >= 1 ? pct : null
}

/** "strana 2 od 5" za naslove i opise lista. */
export function pageOfLabel(page: number, pageCount: number): string {
  return `Strana ${formatNumber(page)} od ${formatNumber(pageCount)}`
}

/** Opis za pretraživače: jedan red, najviše `max` znakova, prekid na granici reči. */
export function metaDescription(text: string, max: number = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut
  return `${base.replace(/[\s,;:.\-–—]+$/, '')}…`
}

interface SocialInput {
  title: string
  description: string
  url: string
  image?: { url: string; alt: string } | null
}

/**
 * Open Graph i Twitter za strane izloga. Next zamenjuje ceo objekat iz korenskog layout-a, pa ovde
 * ponavljamo naziv sajta i jezik da ne bi nestali.
 */
export function shopSocialMetadata({ title, description, url, image }: SocialInput): Pick<Metadata, 'openGraph' | 'twitter'> {
  const images = image ? [{ url: image.url, alt: image.alt }] : undefined
  return {
    openGraph: {
      type: 'website',
      locale: 'sr_RS',
      siteName: site.name,
      title,
      description,
      url,
      images,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image.url] : undefined,
    },
  }
}
