import { BoardSkeleton } from '@/components/pult/BoardSkeleton'

export default function PultLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Učitavanje…</span>
      <BoardSkeleton header />
    </div>
  )
}
