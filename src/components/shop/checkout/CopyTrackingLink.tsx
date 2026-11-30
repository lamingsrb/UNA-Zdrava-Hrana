'use client'

// Lični link za praćenje porudžbine: kopiranje (Clipboard API, pa rezervno execCommand) i deljenje
// na telefonu. Link sadrži token, zato se prikazuje samo vlasniku porudžbine.
import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'

type CopyState = 'idle' | 'copied' | 'failed'

export function CopyTrackingLink({ url, codeLabel }: { url: string; codeLabel: string }) {
  const [state, setState] = useState<CopyState>('idle')
  const [canShare, setCanShare] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && 'share' in navigator)
  }, [])

  useEffect(() => {
    if (state === 'idle') return undefined
    const timer = window.setTimeout(() => setState('idle'), 4000)
    return () => window.clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url)
        setState('copied')
        return
      }
    } catch {
      // pregledač je odbio pristup — probamo stari način ispod
    }
    const input = inputRef.current
    if (input) {
      input.focus()
      input.select()
      try {
        setState(document.execCommand('copy') ? 'copied' : 'failed')
        return
      } catch {
        // ni stari način nije dostupan
      }
    }
    setState('failed')
  }

  async function share() {
    try {
      await navigator.share({ title: `Porudžbina ${codeLabel}`, text: `Praćenje porudžbine ${codeLabel}`, url })
    } catch {
      // kupac je zatvorio prozor za deljenje
    }
  }

  return (
    <section
      aria-labelledby="tracking-link-title"
      className="rounded-3xl border border-honey-200 bg-honey-50/80 p-5 sm:p-6"
    >
      <h2 id="tracking-link-title" className="font-display text-lg font-semibold text-forest-900 sm:text-xl">
        Link za praćenje
      </h2>
      <p className="mt-1.5 font-sans text-sm leading-relaxed text-ink/70">
        Sačuvajte ovaj link — preko njega pratite porudžbinu.
      </p>
      <label htmlFor="tracking-link" className="sr-only">
        Link za praćenje porudžbine
      </label>
      <input
        id="tracking-link"
        ref={inputRef}
        type="text"
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
        className="mt-3 block min-h-[44px] w-full truncate rounded-xl border border-honey-200 bg-white px-3 font-mono text-xs text-ink/70 outline-none focus:border-honey-400 focus:ring-4 focus:ring-honey-300/30 sm:text-sm"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-forest-900 px-5 font-sans text-sm font-bold text-cream-50 transition hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30"
        >
          {state === 'copied' ? (
            <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          {state === 'copied' ? 'Link je kopiran' : 'Kopiraj link'}
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={share}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 font-sans text-sm font-bold text-forest-900 transition hover:border-leaf-500 hover:text-leaf-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Podeli
          </button>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className={state === 'failed' ? 'mt-2 font-sans text-sm text-rose-800' : 'sr-only'}>
        {state === 'copied'
          ? 'Link je kopiran.'
          : state === 'failed'
            ? 'Kopiranje nije uspelo — označite link iznad i kopirajte ga ručno.'
            : ''}
      </p>
    </section>
  )
}
