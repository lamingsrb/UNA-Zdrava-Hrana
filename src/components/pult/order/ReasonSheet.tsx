'use client'

// Radnja koja traži razlog (otkazivanje, vraćanje u rad).
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal } from '@/components/admin/ui'
import { errorMessage } from '@/lib/shop/api-client'
import { PULT_INPUT, PULT_LABEL, pultButton } from '../shared'

export function ReasonSheet({
  open,
  title,
  description,
  placeholder,
  confirmLabel,
  danger = false,
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  description: string
  placeholder: string
  confirmLabel: string
  danger?: boolean
  onClose: () => void
  onSubmit: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setReason('')
    setError(null)
  }, [open])

  async function submit() {
    if (busy) return
    if (reason.trim().length < 3) {
      setError('Upišite razlog.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(reason.trim())
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title={title}
      description={description}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={pultButton('ghost')}>
            Odustani
          </button>
          <button type="button" onClick={() => void submit()} disabled={busy} className={pultButton(danger ? 'dangerSolid' : 'primary')}>
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      <label htmlFor="razlog-radnje" className={PULT_LABEL}>
        Razlog
      </label>
      <textarea
        id="razlog-radnje"
        rows={3}
        maxLength={300}
        value={reason}
        data-autofocus=""
        onChange={(event) => {
          setReason(event.target.value)
          if (error) setError(null)
        }}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'razlog-radnje-greska' : undefined}
        className={`${PULT_INPUT} resize-none py-3`}
      />
      {error ? (
        <p id="razlog-radnje-greska" role="alert" className="mt-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      ) : null}
    </Modal>
  )
}
