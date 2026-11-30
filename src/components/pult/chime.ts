// Zvučni signal za novu porudžbinu — Web Audio, bez audio fajla.
// Pregledači puštaju zvuk tek posle dodira/klika, zato se unlock() poziva iz obrade korisničkog gesta.

export interface Chime {
  supported: boolean
  /** mora da se pozove iz klika/dodira; vraća da li je zvuk spreman */
  unlock(): Promise<boolean>
  play(): void
  isUnlocked(): boolean
  close(): void
}

type AudioCtor = new () => AudioContext

/** Stanje kao običan string (Safari ima i 'interrupted', kog nema u tipovima). */
function stateOf(ctx: AudioContext): string {
  return String(ctx.state)
}

function audioCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor }
  return w.AudioContext || w.webkitAudioContext || null
}

const NOTES = [1046.5, 1318.51, 1567.98] // C6 · E6 · G6
const THROTTLE_MS = 1500

function tone(ctx: AudioContext, out: AudioNode, freq: number, type: OscillatorType, level: number, start: number) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(level, start + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55)
  osc.connect(gain)
  gain.connect(out)
  osc.start(start)
  osc.stop(start + 0.6)
}

function ring(ctx: AudioContext) {
  try {
    const master = ctx.createGain()
    master.gain.value = 0.28
    master.connect(ctx.destination)
    const t0 = ctx.currentTime + 0.02
    NOTES.forEach((freq, i) => {
      const start = t0 + i * 0.13
      tone(ctx, master, freq, 'sine', 1, start)
      tone(ctx, master, freq * 2, 'triangle', 0.12, start)
    })
    window.setTimeout(() => {
      try {
        master.disconnect()
      } catch {
        // već odvojeno
      }
    }, 1500)
  } catch {
    // zvuk nije presudan
  }
}

export function createChime(): Chime {
  const Ctor = audioCtor()
  let ctx: AudioContext | null = null
  let lastPlay = 0

  function ensure(): AudioContext | null {
    if (!Ctor) return null
    if (!ctx || stateOf(ctx) === 'closed') {
      try {
        ctx = new Ctor()
      } catch {
        ctx = null
      }
    }
    return ctx
  }

  function unlock(): Promise<boolean> {
    const c = ensure()
    if (!c) return Promise.resolve(false)
    let resumed: Promise<void> = Promise.resolve()
    try {
      if (stateOf(c) !== 'running') resumed = c.resume()
    } catch {
      return Promise.resolve(false)
    }
    try {
      // tihi bafer od jednog uzorka „otključava" iOS Safari
      const source = c.createBufferSource()
      source.buffer = c.createBuffer(1, 1, 22050)
      source.connect(c.destination)
      source.start(0)
    } catch {
      // nije presudno
    }
    return resumed.then(
      () => stateOf(c) === 'running',
      () => false,
    )
  }

  function play() {
    const c = ctx
    if (!c) return
    const now = Date.now()
    if (now - lastPlay < THROTTLE_MS) return
    lastPlay = now
    if (stateOf(c) === 'running') {
      ring(c)
      return
    }
    try {
      c.resume().then(
        () => {
          if (stateOf(c) === 'running') ring(c)
        },
        () => undefined,
      )
    } catch {
      // pregledač traži novi dodir
    }
  }

  function isUnlocked(): boolean {
    return !!ctx && stateOf(ctx) === 'running'
  }

  function close() {
    const c = ctx
    ctx = null
    if (!c) return
    try {
      c.close().catch(() => undefined)
    } catch {
      // stariji Safari nema close()
    }
  }

  return { supported: !!Ctor, unlock, play, isUnlocked, close }
}
