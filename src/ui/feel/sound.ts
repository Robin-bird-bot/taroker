import { settings } from '../settings'
import { isSilent, isSkipping, later, silently } from './run'

/*
 * Every sound but one kind, made on the spot from simple waves and noise. The music of the rare Constellations is
 * recorded: see cues.ts. So is what plays behind everything: music.ts.
 * `v` is loudness, `at` is when it starts, in seconds, and `to` is the pitch it slides to.
 */

/** More than this at once only sounds muddy, and slows a phone down. */
const MOST_VOICES = 70

let context: AudioContext | null = null
let out: GainNode | null = null
let noise: AudioBuffer | null = null
let voices = 0

/** Whether anything has been touched since the page was loaded. Before that a browser allows no sound. */
let touched = false
export const wasTouched = () => touched
/** Browsers only allow sound after a tap or a key press, so it starts there. */
export function listenForSound() {
  const wake = () => {
    touched = true
    if (settings().sound === 0 && settings().music === 0) return
    if (!context) {
      if (typeof AudioContext === 'undefined') return
      context = new AudioContext()
      // Keeps several loud sounds at once from distorting.
      const limiter = context.createDynamicsCompressor()
      out = context.createGain()
      out.connect(limiter)
      limiter.connect(context.destination)
      context.addEventListener('statechange', tell)
    }
    if (context.state !== 'running') context.resume().catch(() => {})
  }
  // Phones only count a finger being lifted.
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true })
  // No sound carries on in a pocket.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) context?.suspend().catch(() => {})
    else context?.resume().catch(() => {})
  })
}

/** Runs whenever the browser starts to allow sound. */
const waiting = new Set<() => void>()
const tell = () => audio() && waiting.forEach((each) => each())
export const onAudio = (act: () => void) => void waiting.add(act)
/** What everything is heard through. Null while there may be no sound. */
export const audio = () => (context?.state === 'running' ? context : null)
/** Where recorded cues go, at the chosen loudness. Null while there may be no sound. */
export function speakers(): { context: AudioContext; volume: number } | null {
  const volume = settings().sound / 100
  return context && context.state === 'running' && volume > 0 ? { context, volume } : null
}

/** What a sound goes into, or null while there is none to be heard. */
export function ready(): { context: AudioContext; out: GainNode } | null {
  const volume = settings().sound / 100
  if (isSilent()) return null
  if (!context || !out || context.state !== 'running' || volume === 0 || isSkipping() || voices > MOST_VOICES) return null
  out.gain.value = volume
  return { context, out }
}
/** Starts a sound and counts it until it ends. */
export function play(source: AudioScheduledSourceNode, from: number, until: number) {
  voices++
  source.onended = () => void voices--
  source.start(from)
  source.stop(until)
}

type Tone = { type?: OscillatorType; v?: number; at?: number; to?: number; hold?: number }
export function tone(pitch: number, length: number, { type = 'square', v = 0.12, at = 0, to = 0, hold = 0 }: Tone = {}) {
  const on = ready()
  if (!on) return
  const t = on.context.currentTime + at
  const wave = on.context.createOscillator()
  const gain = on.context.createGain()
  wave.type = type
  wave.frequency.setValueAtTime(pitch, t)
  if (to) wave.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(v, t + 0.004)
  if (hold) gain.gain.setValueAtTime(v, t + hold)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + length)
  wave.connect(gain).connect(on.out)
  play(wave, t, t + length + 0.02)
}

type Hiss = { f?: number; to?: number; v?: number; at?: number; kind?: BiquadFilterType }
export function hiss(length: number, { f = 1200, to = 0, v = 0.2, at = 0, kind = 'lowpass' }: Hiss = {}) {
  const on = ready()
  if (!on) return
  if (!noise) {
    // Each value is held for four samples, which makes it sound like an old console.
    noise = on.context.createBuffer(1, on.context.sampleRate, on.context.sampleRate)
    const data = noise.getChannelData(0)
    let held = 0
    for (let i = 0; i < data.length; i++) {
      if (i % 4 === 0) held = Math.random() * 2 - 1
      data[i] = held
    }
  }
  const t = on.context.currentTime + at
  const source = on.context.createBufferSource()
  const filter = on.context.createBiquadFilter()
  const gain = on.context.createGain()
  source.buffer = noise
  source.loop = true
  source.loopStart = Math.random() * 0.5
  filter.type = kind
  filter.frequency.setValueAtTime(f, t)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(v, t)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + length)
  source.connect(filter).connect(gain).connect(on.out)
  play(source, t, t + length + 0.02)
}

/** Low brass that swells, with a second voice grinding against it. */
function brass(pitch: number, length: number, v: number, at = 0) {
  const on = ready()
  if (!on) return
  const t = on.context.currentTime + at
  const gain = on.context.createGain()
  const filter = on.context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 3
  filter.frequency.setValueAtTime(140, t)
  filter.frequency.linearRampToValueAtTime(980, t + length * 0.42)
  filter.frequency.exponentialRampToValueAtTime(190, t + length)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(v * 0.55, t + 0.09)
  gain.gain.linearRampToValueAtTime(v, t + length * 0.45)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + length)
  filter.connect(gain).connect(on.out)
  for (const [times, off, loud] of [[1, 0, 0.5], [1, 0.7, 0.5], [2, -0.5, 0.32], [1.498, 0.3, 0.24]]) {
    const wave = on.context.createOscillator()
    const share = on.context.createGain()
    wave.type = 'sawtooth'
    share.gain.value = loud
    wave.frequency.setValueAtTime(pitch * times * 0.94 + off, t)
    wave.frequency.linearRampToValueAtTime(pitch * times + off, t + 0.16)
    wave.frequency.setValueAtTime(pitch * times + off, t + length * 0.7)
    wave.frequency.linearRampToValueAtTime(pitch * times * 0.95 + off, t + length)
    wave.connect(share).connect(filter)
    play(wave, t, t + length + 0.03)
  }
}

/** A scale that always sounds pleasant, however far up it goes. */
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]
const note = (n: number, base = 330) => base * 2 ** (STEPS[Math.max(0, Math.min(Math.floor(n), 12))] / 12)
const random = Math.random
const soft = 'triangle' as const
const band = 'bandpass' as const
let lastFlick = 0

// ---------- Private Sounds ----------

/*
 * For people who sit next to each other with the sound on. Whatever only one of them should know sounds the same as
 * everything like it, or makes no sound at all. Every new sound has to follow that: see docs/MENUS.md.
 */
/** `usual`, or `same` while your sounds may not give anything away. */
export const secret = <Of>(usual: Of, same: Of): Of => (settings().privateSounds ? same : usual)
/** Something that nobody else is told about. It has no sound while your sounds may not give anything away. */
export const inSecret = <Out>(show: () => Promise<Out>): Promise<Out> => (settings().privateSounds ? silently(show) : show())
/** For the tests: is told of every sound that is asked for and may be heard. */
export const asked: { by: ((name: string, how: unknown[]) => void) | null } = { by: null }

/**
 * Nothing that goes wrong with a sound may stop the game. A wrong number in one once ended a turn halfway. It is said in the
 * console, and everything goes on.
 */
export function quietly<Out>(make: () => Out, instead: Out): Out {
  try {
    return make()
  } catch (reason) {
    console.warn('A sound could not be played.', reason)
    return instead
  }
}
type Sounds = Record<string, (...how: never[]) => void>
export const safe = <All extends Sounds>(all: All): { [Name in keyof All]: (...how: Parameters<All[Name]>) => void } =>
  Object.fromEntries(Object.entries(all).map(([name, make]) => [name, (...how: never[]) => quietly(() => (isSilent() || asked.by?.(name, how), make(...how)), undefined)])) as All

export const sound = safe({
  // ---------- Cards in the hand ----------
  pick: (n: number) => tone(note(n, 440), 0.06, { v: 0.05, type: soft }),
  drop: () => tone(300, 0.06, { v: 0.05, type: soft, to: 220 }),
  /** The picked cards make a good hand. `tier` runs from 0 to 5. */
  ready: (tier: number) => [0, 1, 2].slice(0, tier > 1 ? 3 : 2).forEach((i) => tone(note(i * 2 + tier, 523), 0.09, { v: 0.05, at: i * 0.05 })),
  /** Running across the cards: low on the left, high on the right. */
  riffle: (i: number) => {
    const now = performance.now()
    if (now - lastFlick < 22) return
    lastFlick = now
    hiss(0.03, { f: 2400 + i * 210, to: 1500 + i * 120, v: 0.16, kind: band })
    tone(note(Math.min(i, 12), 294), 0.045, { type: soft, v: 0.045 })
  },
  /** Two bells: it is your turn. */
  mine: () => {
    for (const [pitch, at] of [[587, 0], [880, 0.13]]) {
      tone(pitch, 0.42, { type: soft, v: 0.15, at })
      tone(pitch * 2, 0.2, { v: 0.028, at })
    }
    hiss(0.09, { f: 3200, to: 900, v: 0.08, kind: band })
  },
  flick: (q = 1) => hiss(0.05, { f: 3800, to: 1400, v: 0.13 * q, kind: band }),

  // ---------- Scoring ----------
  thud: (i: number, q = 1) => {
    tone(135 - i * 4, 0.17, { type: soft, v: 0.34 * q, to: 42 })
    hiss(0.07, { f: 900, to: 200, v: 0.24 * q })
    tone(note(i), 0.12, { v: 0.075 * q, at: 0.012 })
    tone(note(i) * 2, 0.09, { type: soft, v: 0.07 * q, at: 0.02 })
  },
  land: (q = 1) => {
    hiss(0.06, { f: 700, v: 0.2 * q })
    tone(150, 0.07, { type: soft, v: 0.16 * q, to: 80 })
  },
  pop: (i: number, q = 1) => {
    tone(note(i), 0.11, { v: 0.1 * q })
    tone(note(i) * 2, 0.08, { type: soft, v: 0.09 * q, at: 0.012 })
  },
  magic: () => [0, 3, 5, 8, 10].forEach((n, i) => tone(note(n, 392), 0.22, { type: soft, v: 0.1, at: i * 0.045 })),
  slam: (t: number) => {
    tone(170 + t * 10, 0.38, { type: soft, v: 0.45, to: 38 })
    hiss(0.14 + t * 0.07, { f: 1500 + t * 500, to: 120, v: 0.24 + t * 0.05 })
    tone(82, 0.2, { v: 0.08 })
  },
  win: (t: number) => {
    const run = [0, 2, 3, 5, 7, 8, 10, 12].slice(0, 3 + t)
    run.forEach((n, i) => {
      tone(note(n, 392), 0.16, { v: t > 4 ? 0.14 : 0.09, at: i * 0.075 })
      if (t > 2) tone(note(n, 392) * 1.5, 0.16, { v: 0.05, at: i * 0.075 })
    })
    for (const n of [0, 2, 3, 5]) {
      tone(note(n, t > 3 ? 523 : 392), 0.35 + t * 0.16, { type: t > 3 ? 'square' : soft, v: t > 4 ? 0.1 : t > 3 ? 0.055 : 0.08, at: run.length * 0.075, hold: 0.12 + t * 0.08 })
    }
  },
  tick: (i: number) => tone(760 + i * 22, 0.03, { v: 0.035 }),
  coin: () => {
    tone(988, 0.05, { v: 0.06 })
    tone(1319, 0.16, { v: 0.06, at: 0.05 })
  },
  whoosh: () => hiss(0.24, { f: 500, to: 3200, v: 0.12, kind: band }),

  // ---------- A Warot card destroyed, from a soft puff to a cannon ----------
  puff: (p: number) => {
    hiss(0.12 + p * 0.02, { f: 2600, to: 700, v: 0.24 + p * 0.02 })
    tone(430 - p * 18, 0.1, { type: soft, v: 0.24, to: 190 })
  },
  crack: (p: number) => {
    hiss(0.2 + p * 0.02, { f: 5200, to: 500, v: 0.2 + p * 0.01 })
    tone(170, 0.2, { type: soft, v: 0.26, to: 60 })
    ;[900, 640, 430].forEach((f, i) => tone(f, 0.07, { v: 0.045, at: i * 0.035, to: f * 0.6 }))
  },
  boom: (p: number) => {
    tone(110, 0.75 + p * 0.12, { type: soft, v: 0.5, to: 26 })
    tone(62, 0.5, { v: 0.09, to: 30 })
    hiss(0.18, { f: 6000, to: 900, v: 0.3 })
    hiss(0.7 + p * 0.2, { f: 2400 + p * 500, to: 70, v: 0.36, at: 0.04 })
    for (let i = 0; i < 4 + p * 2; i++) hiss(0.05, { f: 1500 + random() * 2500, v: 0.09, kind: band, at: 0.25 + i * 0.07 + random() * 0.04 })
    ;[392, 330, 247].slice(0, p).forEach((f, i) => tone(f, 0.3, { v: 0.06, at: 0.1 + i * 0.12, to: [370, 311, 196][i] }))
  },
  ace: () => {
    ;[1245, 1865, 2490].forEach((f, i) => tone(f, 0.34, { v: 0.055, at: i * 0.03, to: f * 0.94 }))
    hiss(0.28, { f: 7000, to: 2500, v: 0.2, kind: 'highpass' })
    tone(150, 0.3, { type: soft, v: 0.34, to: 44 })
  },
  joker: () => [494, 440, 392, 311].forEach((f, i) => tone(f, i === 3 ? 0.4 : 0.11, { v: 0.13, at: i * 0.12, to: i === 3 ? 208 : f * 0.96 })),
  /** A Joker going off, and then laughing. */
  poof: () => {
    hiss(0.34, { f: 3000, to: 260, v: 0.36 })
    tone(240, 0.24, { type: soft, v: 0.34, to: 60 })
    ;[523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, { type: soft, v: 0.07, at: 0.05 + i * 0.04 }))
    later(190, () => sound.joker())
  },
  gather: () => {
    hiss(0.4, { f: 500, to: 4200, v: 0.17, kind: band })
    for (let i = 0; i < 6; i++) tone(note(i * 1.5, 294), 0.07, { type: soft, v: 0.055 + i * 0.01, at: 0.05 + i * 0.06 })
  },
  built: () => {
    hiss(0.05, { f: 1200, to: 300, v: 0.2 })
    tone(150, 0.09, { type: soft, v: 0.2, to: 70 })
    ;[784, 1175].forEach((f, i) => tone(f, 0.16, { type: soft, v: 0.07, at: i * 0.05 }))
  },
  scorch: (i: number) => {
    hiss(0.3, { f: 700, to: 3200, v: 0.13, kind: band })
    tone(220 - i * 9, 0.3, { type: soft, v: 0.09, to: 330 - i * 9 })
  },
  burnt: (i: number) => {
    hiss(0.26, { f: Math.max(1200, 3600 - i * 200), to: 200, v: 0.26 })
    tone(Math.max(90, 180 - i * 10), 0.26, { type: soft, v: 0.28, to: 44 })
  },

  // ---------- Piles ----------
  draw: (i: number) => {
    hiss(0.13, { f: 1300, to: 5200, v: 0.24, kind: band })
    hiss(0.035, { f: 4200, to: 1800, v: 0.16, kind: band, at: 0.11 })
    tone(note(Math.min(i, 9), 262), 0.07, { type: soft, v: 0.05, at: 0.02 })
  },
  settle: (i: number) => {
    hiss(0.05, { f: 900, to: 300, v: 0.2 })
    tone(170, 0.06, { type: soft, v: 0.16, to: 90 })
    tone(note(Math.min(i, 9), 392), 0.06, { type: soft, v: 0.045 })
  },

  // ---------- A Warot attack. Both run from 0, light, to 1, heavy ----------
  swing: (w: number) => {
    hiss(0.14 + w * 0.34, { f: 900 - w * 560, to: 3400 - w * 1500, v: 0.18 + w * 0.13, kind: band })
    if (w > 0.5) tone(70, 0.3 + w * 0.2, { type: soft, v: 0.16 * w, to: 150 })
  },
  clash: (q: number) => {
    tone(210 - q * 110, 0.1 + q * 0.5, { type: soft, v: 0.26 + q * 0.28, to: 60 - q * 32 })
    hiss(0.05 + q * 0.16, { f: 3800 - q * 1500, to: 240, v: 0.24 + q * 0.16 })
    ;[1180, 1770, 2510].forEach((f, i) => tone(f * (1 - q * 0.42), 0.06 + q * 0.34, { v: 0.05 - i * 0.012, at: 0.004, to: f * (1 - q * 0.42) * 0.97 }))
    if (q > 0.55) {
      tone(48, 0.55, { v: 0.12 * q, to: 30 })
      hiss(0.5 * q, { f: 700, to: 80, v: 0.22 * q, at: 0.07 })
    }
  },
  rise: () => {
    for (let i = 0; i < 7; i++) tone(note(i, 330), 0.06, { v: 0.03 + i * 0.006, at: i * 0.045 })
    hiss(0.33, { f: 400, to: 3600, v: 0.12, kind: band })
  },
  turn: (i: number) => {
    hiss(0.04, { f: 3400 - i * 200, to: 1500, v: 0.17, kind: band })
    tone(note(i, 392), 0.06, { type: soft, v: 0.09 })
  },

  // ---------- Endings ----------
  crown: () => {
    tone(130, 0.3, { type: soft, v: 0.4, to: 50 })
    hiss(0.1, { f: 1800, to: 300, v: 0.24 })
    ;[1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.5 - i * 0.05, { type: soft, v: 0.09, at: 0.03 + i * 0.07 }))
  },
  /** Nobody won. */
  even: () => {
    tone(330, 0.18, { type: soft, v: 0.12 })
    tone(247, 0.34, { type: soft, v: 0.12, at: 0.15 })
  },
  defeat: (big: boolean) => {
    ;(big ? [147, 139, 110] : [196, 165]).forEach((f, i) => {
      const at = i * (big ? 0.34 : 0.17)
      tone(f, big ? 0.9 : 0.4, { type: soft, v: 0.3, at, to: f * 0.97 })
      tone(f / 2, big ? 1 : 0.4, { v: 0.05, at })
    })
    hiss(big ? 0.8 : 0.3, { f: 900, to: 70, v: big ? 0.34 : 0.2 })
    tone(60, big ? 1.1 : 0.4, { type: soft, v: 0.4, to: 26 })
  },

  /** One dark bell, for the Reaper. */
  toll: () => {
    for (const [pitch, long, v] of [[98, 1, 0.2], [147, 0.7, 0.09], [261, 0.5, 0.05], [392, 0.3, 0.03]]) tone(pitch, 2.4 * long, { type: 'sine', v, to: pitch * 0.985 })
    tone(49, 2.2, { type: soft, v: 0.16 })
    hiss(1.6, { f: 320, to: 900, v: 0.09, kind: band, at: 0.1 })
  },

  // ---------- Constellations ----------
  star: (i: number, of: number) => {
    const f = note(Math.round((i / Math.max(1, of - 1)) * 12), 523)
    tone(f, 0.3, { type: soft, v: 0.1 })
    tone(f * 2, 0.12, { v: 0.028, at: 0.01 })
  },
  lines: (ms: number) => {
    hiss(ms / 1000, { f: 900, to: 5200, v: 0.08, kind: band })
    ;[0, 2, 4, 7].forEach((n, i) => tone(note(n, 523), 0.2, { type: soft, v: 0.05, at: (i * ms) / 4400 }))
  },
  swell: () => {
    ;[131, 196, 262, 330, 392].forEach((f, i) => tone(f, 1.5, { type: soft, v: 0.11, at: i * 0.03, hold: 0.5 }))
    tone(65, 1.3, { type: soft, v: 0.2, hold: 0.4 })
  },
  settleSky: () => {
    hiss(0.6, { f: 3200, to: 300, v: 0.12, kind: band })
    ;[784, 587, 392].forEach((f, i) => tone(f, 0.3, { type: soft, v: 0.06, at: i * 0.13 }))
  },

  // ---------- Rituals ----------
  gulp: (i: number) => {
    tone(190 + i * 30, 0.11, { type: soft, v: 0.3, to: 92 })
    hiss(0.05, { f: 600, to: 240, v: 0.12, at: 0.02 })
  },
  page: (i: number) => hiss(0.09, { f: 2300 + i * 260, to: 5200, v: 0.15, kind: band }),
  dig: () => {
    hiss(0.16, { f: 900, to: 260, v: 0.32 })
    tone(96, 0.1, { type: soft, v: 0.24, to: 60 })
  },
  /** Something heavy meets stone, and bits of it fall. */
  stone: () => {
    tone(88, 0.42, { type: soft, v: 0.52, to: 32 })
    hiss(0.24, { f: 1300, to: 110, v: 0.36 })
    for (let i = 0; i < 4; i++) hiss(0.03, { f: 2000 + i * 500, v: 0.08, at: 0.1 + i * 0.05, kind: band })
  },

  // ---------- Tarots ----------
  glow: () => [523, 784].forEach((f, i) => tone(f, 0.28, { type: soft, v: 0.08, at: i * 0.06 })),
  tap: () => {
    hiss(0.05, { f: 1500, to: 400, v: 0.2 })
    tone(210, 0.08, { type: soft, v: 0.2, to: 110 })
  },
  scythe: () => {
    hiss(0.32, { f: 700, to: 7000, v: 0.26, kind: band })
    for (const f of [1900, 2650]) tone(f, 0.42, { v: 0.035, at: 0.1, to: f * 0.93 })
    tone(98, 0.6, { type: soft, v: 0.26, at: 0.14, to: 46 })
  },
  /** Thunder a long way off. */
  farThunder: (loud: number) => {
    hiss(1.5, { f: 420, to: 50, v: 0.16 * loud, at: 0.12 })
    tone(58, 1.2, { type: soft, v: 0.13 * loud, at: 0.14, to: 26 })
    for (let i = 0; i < 3; i++) hiss(0.2, { f: 260 + Math.random() * 160, v: 0.06 * loud, at: 0.4 + i * 0.2 + Math.random() * 0.08 })
  },
  /** Wind that rises and falls again, and one hard gust of it. */
  wind: () => {
    hiss(1.5, { f: 300, to: 1500, v: 0.17, kind: band })
    hiss(1.9, { f: 900, to: 260, v: 0.12, at: 0.7, kind: band })
  },
  gust: () => {
    hiss(1, { f: 380, to: 1900, v: 0.2, kind: band })
    tone(46, 0.9, { type: 'sawtooth', v: 0.05, to: 74 })
  },
  /** Something important is played. */
  call: (pitch: number, long: number) => brass(pitch, long, 0.3),
  thunder: () => {
    hiss(0.09, { f: 8000, to: 3000, v: 0.42 })
    hiss(1.1, { f: 1800, to: 60, v: 0.4, at: 0.05 })
    tone(90, 0.9, { type: soft, v: 0.46, at: 0.03, to: 27 })
    for (let i = 0; i < 5; i++) hiss(0.09, { f: 500 + random() * 600, v: 0.12, at: 0.25 + i * 0.12 + random() * 0.05 })
  },
  trumpet: () => {
    for (const [f, at, length] of [[392, 0, 0.1], [392, 0.13, 0.07], [523, 0.22, 0.1], [659, 0.35, 0.32]]) {
      for (const k of [1, 2, 3]) tone(f * k, length + 0.08, { v: 0.085 / k, at, hold: length * 0.7 })
    }
  },
  horn: () => {
    brass(73.4, 0.62, 0.4)
    brass(69.3, 1.7, 0.5, 0.5)
    brass(103.8, 1.5, 0.17, 0.62)
    tone(36.7, 1.9, { type: soft, v: 0.26, at: 0.05, hold: 1 })
    hiss(1.9, { f: 130, to: 420, v: 0.13, at: 0.1 })
  },
  fire: () => {
    hiss(0.7, { f: 380, to: 1500, v: 0.16, kind: band })
    tone(98, 0.5, { type: soft, v: 0.13, to: 147 })
  },
  swirl: () => {
    hiss(1, { f: 500, to: 3000, v: 0.11, kind: band })
    ;[0, 2, 4, 5, 7, 9].forEach((n, i) => tone(note(n, 294), 0.14, { type: soft, v: 0.06, at: i * 0.15 }))
  },
  omen: () => {
    hiss(1.5, { f: 400, to: 3400, v: 0.12, kind: band })
    ;[147, 220, 277, 330].forEach((f, i) => tone(f, 1.5, { type: soft, v: 0.1, at: i * 0.09, hold: 0.6 }))
    ;[1109, 1319, 1661, 1976].forEach((f, i) => tone(f, 0.4, { type: soft, v: 0.035, at: 0.35 + i * 0.11 }))
  },
  rune: (i: number) => {
    hiss(0.4, { f: 900, to: 5200, v: 0.09, kind: band })
    ;[554, 740, 988].forEach((f, j) => tone(f * [1, 1.122, 1.335][i % 3], 0.55, { type: soft, v: 0.085, at: 0.36 + j * 0.035 }))
  },
  click: (q: number) => {
    hiss(0.022, { f: 3200, v: 0.2 + q * 0.08, kind: band })
    tone(620 + q * 380, 0.03, { v: 0.06 })
  },
  scales: () => {
    ;[1320, 1980].forEach((f, i) => tone(f, 0.5, { type: soft, v: 0.07, at: i * 0.05, to: f * 0.985 }))
    hiss(0.12, { f: 2400, to: 900, v: 0.1 })
  },
  wave: () => {
    hiss(1.4, { f: 300, to: 2600, v: 0.6 })
    hiss(1.1, { f: 900, to: 3800, v: 0.26, at: 0.35, kind: band })
    tone(65, 1.2, { type: soft, v: 0.2, at: 0.1, to: 98 })
    for (let i = 0; i < 16; i++) tone(300 + random() * 620 + i * 22, 0.08, { type: soft, v: 0.055, at: 0.4 + i * 0.06, to: 760 + random() * 640 })
  },
  drain: () => {
    hiss(0.6, { f: 2600, to: 260, v: 0.2 })
    for (let i = 0; i < 8; i++) tone(980 - i * 85, 0.07, { type: soft, v: 0.06, at: i * 0.05, to: 640 - i * 50 })
  },
  flare: () => {
    hiss(1.25, { f: 240, to: 2600, v: 0.3 })
    tone(74, 1.1, { type: soft, v: 0.32, to: 148 })
    ;[523, 659, 784].forEach((f, i) => tone(f, 0.9, { type: soft, v: 0.05, at: 0.18 + i * 0.05 }))
  },
  bloom: () => [0, 2, 4, 7, 9].forEach((n, i) => tone(note(n, 523), 0.18, { type: soft, v: 0.08, at: i * 0.07 })),
  choir: () => {
    ;[262, 330, 392, 523].forEach((f, i) => [0, 1.4].forEach((d) => tone(f + d, 0.85, { type: soft, v: 0.075, at: i * 0.04, hold: 0.35 })))
    tone(1047, 0.6, { type: soft, v: 0.05, at: 0.16 })
  },
  hearts: () => {
    for (const k of [0, 1]) {
      tone(88, 0.13, { type: soft, v: 0.3, at: k * 0.3, to: 52 })
      tone(80, 0.12, { type: soft, v: 0.2, at: k * 0.3 + 0.12, to: 48 })
    }
    ;[659, 784, 988].forEach((f, i) => tone(f, 0.2, { type: soft, v: 0.08, at: 0.5 + i * 0.06 }))
  },
  roll: (length: number) => {
    hiss(length, { f: 220, to: 520, v: 0.24 })
    for (let i = 0; i < length * 13; i++) tone(120 + random() * 50, 0.04, { type: soft, v: 0.13, at: i / 13 })
  },
  clack: (i: number) => {
    hiss(0.035, { f: 1500, v: 0.2 })
    tone(210 + i * 18, 0.05, { type: soft, v: 0.16, to: 120 })
  },
  roar: () => {
    brass(82, 0.85, 0.42)
    hiss(0.85, { f: 300, to: 950, v: 0.34 })
    hiss(0.6, { f: 1300, to: 260, v: 0.16, at: 0.1 })
    tone(61, 0.8, { type: soft, v: 0.34, to: 38 })
  },
  growl: () => {
    for (let i = 0; i < 9; i++) tone(58 + i * 2.2, 0.07, { type: 'sawtooth', v: 0.12, at: i * 0.055, to: 50 })
    hiss(0.55, { f: 260, to: 420, v: 0.2 })
  },
  lamp: () => {
    hiss(0.4, { f: 900, to: 120, v: 0.16 })
    tone(147, 0.7, { type: soft, v: 0.12, to: 110 })
    tone(1175, 0.4, { type: soft, v: 0.05, at: 0.36 })
  },
  moon: (i: number) => {
    const f = 440 * 2 ** ((-i * 2) / 12)
    tone(f, 0.7, { type: soft, v: 0.12 })
    tone(f * 1.5, 0.5, { type: soft, v: 0.05, at: 0.05 })
    if (i) hiss(0.2, { f: 1200, to: 200, v: 0.1 })
  },
  blaze: () => {
    hiss(0.4, { f: 300, to: 2600, v: 0.4 })
    hiss(1.7, { f: 900, to: 240, v: 0.3, at: 0.12 })
    tone(73, 1.5, { type: soft, v: 0.26, to: 41 })
    for (let i = 0; i < 24; i++) hiss(0.025 + random() * 0.03, { f: 1800 + random() * 3600, v: 0.16, kind: band, at: 0.12 + i * 0.062 + random() * 0.04 })
  },
  kindle: () => {
    hiss(0.45, { f: 500, to: 4800, v: 0.2, kind: band })
    ;[330, 494, 659].forEach((f, i) => tone(f, 0.6, { type: soft, v: 0.08, at: i * 0.05 }))
  },
  world: (more: boolean) => [0, 4, 7, 9, 12].slice(more ? 2 : 0).forEach((n, i) => tone(note(n, more ? 523 : 262), 0.6, { type: soft, v: 0.09, at: i * 0.07 })),
  rumble: () => {
    hiss(0.42, { f: 260, to: 700, v: 0.26 })
    tone(58, 0.42, { type: soft, v: 0.24, to: 84 })
  },
  grab: () => {
    hiss(0.05, { f: 1300, to: 400, v: 0.26 })
    tone(120, 0.1, { type: soft, v: 0.26, to: 60 })
  },
  drag: () => {
    hiss(0.46, { f: 900, to: 240, v: 0.17, kind: band })
    tone(196, 0.46, { type: soft, v: 0.12, to: 104 })
  },
  sag: () => {
    tone(262, 0.26, { type: soft, v: 0.13, to: 147 })
    hiss(0.12, { f: 700, to: 200, v: 0.12 })
  },
  crownlet: (i: number) => {
    tone(1047 * 2 ** (i / 12), 0.22, { type: soft, v: 0.13 })
    tone(2093 * 2 ** (i / 12), 0.12, { v: 0.03, at: 0.02 })
    tone(140, 0.09, { type: soft, v: 0.2, to: 70 })
  },
  /** Mana comes in. It sounds higher the more there is. */
  mana: (kind: 'red' | 'blue' | 'white', total: number) => {
    const base = { red: 330, blue: 440, white: 587 }[kind]
    tone(note(total, base), 0.16, { type: soft, v: 0.12 })
    tone(note(total, base) * 2, 0.1, { type: soft, v: 0.06, at: 0.03 })
  },
  ooze: () => {
    hiss(0.3, { f: 420, to: 160, v: 0.26 })
    ;[150, 118, 170].forEach((f, i) => tone(f, 0.12, { type: soft, v: 0.2, at: i * 0.07, to: f * 0.6 }))
  },
  whip: (i = 0) => {
    hiss(0.13, { f: 900, to: 3600, v: 0.2, kind: band, at: i * 0.05 })
    tone(92, 0.2, { type: soft, v: 0.26, at: 0.06 + i * 0.05, to: 46 })
  },
  hexing: () => {
    ;[0, 3, 6, 9].forEach((n, i) => tone(note(n, 311), 0.16, { type: soft, v: 0.1, at: i * 0.035, to: note(n, 311) * 1.4 }))
    hiss(0.3, { f: 1200, to: 5200, v: 0.14, kind: band })
    tone(70, 0.3, { type: soft, v: 0.26, at: 0.12, to: 40 })
  },
  /** Space tears open. */
  tear: () => {
    hiss(0.4, { f: 300, to: 1800, v: 0.3 })
    tone(62, 0.5, { type: soft, v: 0.36, to: 33 })
    for (let i = 0; i < 3; i++) sound.whip(i)
  },
  /** An eye closes. */
  shut: () => {
    tone(196, 0.3, { type: soft, v: 0.16, to: 98 })
    hiss(0.16, { f: 900, to: 200, v: 0.16 })
    ;[1568, 2093].forEach((f, i) => tone(f, 0.24, { type: soft, v: 0.03, at: 0.06 + i * 0.05 }))
  },
  comet: () => hiss(0.25, { f: 5200, to: 900, v: 0.15, kind: band }),
  /** Somebody's last gem. */
  allIn: () => brass(110, 0.4, 0.3),
  /** Nobody gets it. */
  lose: () => {
    tone(330, 0.18, { type: soft, v: 0.15 })
    tone(247, 0.34, { type: soft, v: 0.15, at: 0.12 })
  },
  /** A candle lights up. */
  kindling: () => {
    for (let i = 0; i < 3; i++) hiss(0.035, { f: 4200 + Math.random() * 2600, v: 0.05, at: i * 0.028, kind: band })
    tone(1500 + Math.random() * 900, 0.05, { v: 0.009, to: 420 })
  },
  /** A brass bell that is struck hard, with a long hum. */
  bell: () => {
    for (const [f, length, v] of [[587, 1.9, 0.17], [1174, 1.3, 0.1], [1409, 1.1, 0.09], [1762, 0.8, 0.07], [2371, 0.6, 0.05], [3170, 0.35, 0.04]]) tone(f, length, { type: 'sine', v, to: f * 0.997 })
    tone(293, 1.6, { type: soft, v: 0.09 })
    hiss(0.05, { f: 6500, to: 2500, v: 0.2 })
  },
})
