'use client'
// next/image na Cloudflare-u: gotove WebP veličine umesto obrade slika na serveru.
// Datoteke pravi cloudflare/build.mjs (writeImageVariants) po istom pravilu imena.
export default function cloudflareImageLoader({ src, width }) {
  if (!src.startsWith('/') || /\.svg$/i.test(src)) return src
  return `/_img${src.replace(/\.[^./]+$/, '')}-${width}.webp`
}
