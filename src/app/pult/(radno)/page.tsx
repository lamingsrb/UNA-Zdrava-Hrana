// Tabla porudžbina — početna strana Pulta. Sesiju proverava layout; tabla sama učitava podatke.
import type { Metadata } from 'next'
import { PultBoard } from '@/components/pult/PultBoard'
import { parsePultTab } from '@/components/pult/shared'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Porudžbine',
}

export default function PultBoardPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  return <PultBoard initialTab={parsePultTab(searchParams.tab)} />
}
