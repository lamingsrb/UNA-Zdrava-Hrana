// Broj porudžbine ne postoji ili nije ispravan.
import Link from 'next/link'
import { SearchX } from 'lucide-react'
import { orderCodeLabel } from '@/lib/shop/format'
import { PultMessage } from './PultMessage'
import { PULT_HOME, pultButton } from './shared'

export function OrderMissing({ code, backHref = PULT_HOME }: { code: number | null; backHref?: string }) {
  return (
    <PultMessage
      icon={SearchX}
      title="Porudžbina nije pronađena"
      action={
        <Link href={backHref} className={pultButton('primary', 'w-full')}>
          Nazad na porudžbine
        </Link>
      }
    >
      {code ? `Ne postoji porudžbina ${orderCodeLabel(code)}.` : 'Broj porudžbine nije ispravan.'}
    </PultMessage>
  )
}
