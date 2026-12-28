'use client'

// Obaveštenja na ovom uređaju: stanje, uključivanje i isključivanje. Pult i Kontrolna tabla imaju
// odvojene prijave (svaka svoju oblast), pa dodir na poruku otvara baš taj deo.
import { useCallback, useEffect, useState } from 'react'
import { apiPost, errorMessage } from '@/lib/shop/api-client'

export type PushArea = '/pult' | '/admin'
/**
 * proverava · nema (pregledač ne ume) · dodaj (iPhone: prvo na početni ekran) · odbijeno (dozvola
 * zabranjena u pregledaču) · server (ključ nije podešen) · iskljuceno · ukljuceno
 */
export type PushState = 'proverava' | 'nema' | 'dodaj' | 'odbijeno' | 'server' | 'iskljuceno' | 'ukljuceno'

const API = '/api/osoblje/obavestenja'
const WORKER = '/osoblje-sw.js'

interface PushStatus {
  publicKey: string | null
  subscribed: boolean
  devices: number
}

function supported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function isApplePhone(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

function deviceName(): string {
  const ua = navigator.userAgent
  const system = isApplePhone() ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Uređaj'
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : 'Safari'
  return `${system}, ${browser}`
}

function keyBytes(value: string): ArrayBuffer {
  const raw = window.atob((value + '==='.slice((value.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new ArrayBuffer(raw.length)
  const bytes = new Uint8Array(out)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return out
}

function toBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let raw = ''
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i])
  return window.btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function currentSubscription(area: PushArea): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(area)
  // bez sopstvene prijave getRegistration može da vrati širu oblast; nju ne diramo
  if (!registration || new URL(registration.scope).pathname !== area) return null
  return registration.pushManager.getSubscription()
}

export interface PushControl {
  state: PushState
  devices: number
  busy: boolean
  error: string | null
  enable: () => Promise<void>
  disable: () => Promise<void>
}

export function usePush(area: PushArea): PushControl {
  const [state, setState] = useState<PushState>('proverava')
  const [devices, setDevices] = useState(0)
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const check = async () => {
      if (!supported()) {
        setState(isApplePhone() ? 'dodaj' : 'nema')
        return
      }
      const subscription = await currentSubscription(area)
      const status = await apiPost<PushStatus>(API, { action: 'stanje', endpoint: subscription ? subscription.endpoint : null })
      if (!alive) return
      setDevices(status.devices)
      setPublicKey(status.publicKey)
      if (!status.publicKey) setState('server')
      else if (Notification.permission === 'denied') setState('odbijeno')
      else setState(subscription && status.subscribed ? 'ukljuceno' : 'iskljuceno')
    }
    check().catch(() => {
      if (alive) setState('server')
    })
    return () => {
      alive = false
    }
  }, [area])

  const enable = useCallback(async () => {
    if (!publicKey || busy) return
    setBusy(true)
    setError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'odbijeno' : 'iskljuceno')
        return
      }
      await navigator.serviceWorker.register(WORKER, { scope: area })
      const registration = await navigator.serviceWorker.ready
      const old = await registration.pushManager.getSubscription()
      // stara prijava može da bude vezana za drugi ključ, pa se uvek pravi nova
      if (old) await old.unsubscribe()
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
      const status = await apiPost<{ devices: number }>(API, {
        action: 'ukljuci',
        endpoint: subscription.endpoint,
        p256dh: toBase64Url(subscription.getKey('p256dh')),
        auth: toBase64Url(subscription.getKey('auth')),
        device: deviceName(),
      })
      setDevices(status.devices)
      setState('ukljuceno')
    } catch (err) {
      setError(errorMessage(err, 'Uređaj nije prijavljen. Proverite internet i pokušajte ponovo.'))
    } finally {
      setBusy(false)
    }
  }, [area, busy, publicKey])

  const disable = useCallback(async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const subscription = await currentSubscription(area)
      if (subscription) {
        const status = await apiPost<{ devices: number }>(API, { action: 'iskljuci', endpoint: subscription.endpoint })
        await subscription.unsubscribe()
        setDevices(status.devices)
      }
      setState('iskljuceno')
    } catch (err) {
      setError(errorMessage(err, 'Nije isključeno. Pokušajte ponovo.'))
    } finally {
      setBusy(false)
    }
  }, [area, busy])

  return { state, devices, busy, error, enable, disable }
}
