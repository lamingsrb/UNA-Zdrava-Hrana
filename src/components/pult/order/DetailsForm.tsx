'use client'

// Ispravka podataka kupca i načina isporuke dok paket nije predat kuriru.
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal, useToast } from '@/components/admin/ui'
import { PlaceField } from '@/components/shop/checkout/PlaceField'
import { TextField } from '@/components/shop/checkout/fields'
import { errorMessage, fieldErrors } from '@/lib/shop/api-client'
import type { DeliveryMethod, StaffOrderDetail } from '@/lib/shop/types'
import type { StaffOrderActionInput } from '@/lib/shop/validation'
import { MethodSwitch } from '../MethodSwitch'
import { pultButton } from '../shared'

interface Values {
  firstName: string
  lastName: string
  phone: string
  phone2: string
  street: string
  houseNumber: string
  addressExtra: string
  city: string
  postalCode: string
}

function fromOrder(order: StaffOrderDetail): Values {
  return {
    firstName: order.firstName,
    lastName: order.lastName,
    phone: order.phone,
    phone2: order.phone2 || '',
    // starije porudžbine imaju samo adresu u jednom redu
    street: order.street || order.address || '',
    houseNumber: order.houseNumber || '',
    addressExtra: order.addressExtra || '',
    city: order.city || '',
    postalCode: order.postalCode || '',
  }
}

export function DetailsForm({
  open,
  order,
  onClose,
  run,
}: {
  open: boolean
  order: StaffOrderDetail
  onClose: () => void
  run: (action: StaffOrderActionInput) => Promise<StaffOrderDetail | null>
}) {
  const toast = useToast()
  const [values, setValues] = useState<Values>(() => fromOrder(order))
  const [method, setMethod] = useState<DeliveryMethod>(order.deliveryMethod)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setValues(fromOrder(order))
    setMethod(order.deliveryMethod)
    setErrors({})
    // vrednosti se uzimaju samo pri otvaranju, da osvežavanje u pozadini ne obriše unos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (key: keyof Values) => (value: string) => setValues((current) => ({ ...current, [key]: value }))

  async function save() {
    if (busy) return
    setBusy(true)
    setErrors({})
    try {
      const fresh = await run({
        action: 'details',
        firstName: values.firstName,
        lastName: values.lastName,
        phone: values.phone,
        phone2: values.phone2,
        deliveryMethod: method,
        street: values.street,
        houseNumber: values.houseNumber,
        addressExtra: values.addressExtra,
        city: values.city,
        postalCode: values.postalCode.replace(/\s+/g, ''),
      })
      if (fresh) {
        toast.success('Podaci su sačuvani')
        onClose()
      }
    } catch (err) {
      const byField = fieldErrors(err)
      setErrors(byField)
      if (!Object.keys(byField).length) toast.error('Nije sačuvano', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title="Podaci kupca"
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={pultButton('ghost')}>
            Odustani
          </button>
          <button type="submit" form="podaci-kupca" disabled={busy} className={pultButton('primary')}>
            {busy ? <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" /> : null}
            Sačuvaj
          </button>
        </>
      }
    >
      <form
        id="podaci-kupca"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
        className="space-y-2.5"
      >
        <MethodSwitch value={method} onChange={setMethod} />
        <div className="grid grid-cols-2 gap-2.5">
          <TextField id="izmena-ime" label="Ime" value={values.firstName} onChange={set('firstName')} error={errors.firstName} maxLength={60} autoComplete="off" />
          <TextField id="izmena-prezime" label="Prezime" value={values.lastName} onChange={set('lastName')} error={errors.lastName} maxLength={60} autoComplete="off" />
          <TextField id="izmena-telefon" label="Telefon" type="tel" inputMode="tel" value={values.phone} onChange={set('phone')} error={errors.phone} maxLength={40} autoComplete="off" />
          <TextField id="izmena-telefon2" label="Drugi telefon" type="tel" inputMode="tel" value={values.phone2} onChange={set('phone2')} error={errors.phone2} maxLength={40} autoComplete="off" />
        </div>
        {method === 'kurir' ? (
          <>
            <PlaceField
              city={values.city}
              postalCode={values.postalCode}
              onCity={set('city')}
              onPostalCode={set('postalCode')}
              cityId="izmena-mesto"
              postalId="izmena-postanski"
              cityError={errors.city}
              postalError={errors.postalCode}
            />
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2.5">
              <TextField id="izmena-ulica" label="Ulica" value={values.street} onChange={set('street')} error={errors.street} maxLength={120} autoComplete="off" />
              <TextField id="izmena-broj" label="Broj" value={values.houseNumber} onChange={set('houseNumber')} error={errors.houseNumber} maxLength={20} autoComplete="off" />
            </div>
            <TextField id="izmena-dodatak" label="Sprat, stan, interfon" optional value={values.addressExtra} onChange={set('addressExtra')} error={errors.addressExtra} maxLength={120} autoComplete="off" />
          </>
        ) : null}
      </form>
    </Modal>
  )
}
