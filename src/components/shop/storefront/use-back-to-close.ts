// Samo za klijentske komponente: dugme „nazad" na telefonu zatvara otvoren sloj (korpa, pretraga)
// umesto da napusti stranu. Pre prelaska na drugu stranu pozvati vraćenu funkciju, a link otvoriti
// sa `replace`, da dodatni unos u istoriji ne ostane.
import { useCallback, useEffect, useRef } from 'react'

export function useBackToClose(open: boolean, onClose: () => void): () => void {
  const pushed = useRef(false)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    // stanje se prepisuje celo, jer Next iz njega obnavlja istu stranu
    window.history.pushState(Object.assign({}, window.history.state, { unaSloj: true }), '')
    pushed.current = true
    const onPop = () => {
      pushed.current = false
      closeRef.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (pushed.current) {
        pushed.current = false
        window.history.back()
      }
    }
  }, [open])

  return useCallback(() => {
    pushed.current = false
  }, [])
}
