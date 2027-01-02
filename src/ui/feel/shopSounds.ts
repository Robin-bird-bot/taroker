import { hiss, play, ready, safe, sound, tone } from './sound'

/* What is heard in the shop and when a pack is opened. From design/feel/shop.js and shop-pack-opening.js. */

const soft = 'triangle' as const
const band = 'bandpass' as const

/** The two bands in which each vowel sounds. */
const VOWELS: Record<string, [low: number, high: number]> = { a: [700, 1150], e: [500, 1800], i: [300, 2300], o: [460, 820], u: [320, 720], y: [300, 2000] }
let crushed: Float32Array<ArrayBuffer> | null = null
/** Makes a wave so coarse that it sounds like an old machine. */
const crush = () => (crushed ??= Float32Array.from({ length: 513 }, (_, i) => Math.round(Math.tanh((i / 256 - 1) * 3.2) * 4) / 4))

/** One vowel of the Oracle: a low saw through two narrow bands, chopped up, with a second voice grinding against it. */
function vowel([low, high]: [number, number], i: number, of: number) {
  const on = ready()
  if (!on) return
  const { context, out } = on
  const t = context.currentTime
  const long = 0.075 + Math.random() * 0.03
  const isBroken = Math.random() < 0.09
  const pitch = [61, 61, 57, 65, 54, 69][i % 6] * (isBroken ? 0.5 : 1) * (1 - (0.12 * i) / of)
  const [loud, chopped, shaper, chopper, depth] = [context.createGain(), context.createGain(), context.createWaveShaper(), context.createOscillator(), context.createGain()]
  shaper.curve = crush()
  loud.gain.setValueAtTime(0, t)
  loud.gain.linearRampToValueAtTime(0.34, t + 0.006)
  loud.gain.setValueAtTime(0.34, t + long * 0.6)
  loud.gain.exponentialRampToValueAtTime(0.001, t + long)
  chopped.gain.value = 0.5
  chopper.type = 'square'
  chopper.frequency.value = isBroken ? 23 : 47
  depth.gain.value = 0.5
  chopper.connect(depth).connect(chopped.gain)
  for (const [times, v, type] of [[1, 0.5, 'sawtooth'], [1.006, 0.4, 'sawtooth'], [1.414, 0.16, 'square'], [3.02, 0.1, 'square']] as const) {
    const [wave, share] = [context.createOscillator(), context.createGain()]
    wave.type = type
    wave.frequency.setValueAtTime(pitch * times * 1.06, t)
    wave.frequency.linearRampToValueAtTime(pitch * times * (isBroken ? 0.7 : 0.97), t + long)
    share.gain.value = v
    wave.connect(share).connect(shaper)
    play(wave, t, t + long + 0.02)
  }
  for (const [at, narrow, v] of [[low, 7, 1.5], [high, 10, 1], [180, 1, 0.34]]) {
    const [filter, share] = [context.createBiquadFilter(), context.createGain()]
    filter.type = band
    filter.frequency.value = at * 0.86
    filter.Q.value = narrow
    share.gain.value = v
    shaper.connect(filter).connect(share).connect(chopped)
  }
  chopped.connect(loud).connect(out)
  play(chopper, t, t + long + 0.02)
}
/** The gears that turn while she speaks. */
function whirr(long: number) {
  const on = ready()
  if (!on) return
  const { context, out } = on
  const t = context.currentTime
  const [wave, loud, filter] = [context.createOscillator(), context.createGain(), context.createBiquadFilter()]
  wave.type = 'sawtooth'
  wave.frequency.setValueAtTime(24, t)
  wave.frequency.linearRampToValueAtTime(33, t + 0.25)
  wave.frequency.linearRampToValueAtTime(19, t + Math.max(0.3, long))
  filter.type = 'lowpass'
  filter.frequency.value = 420
  loud.gain.setValueAtTime(0, t)
  loud.gain.linearRampToValueAtTime(0.05, t + 0.1)
  loud.gain.setValueAtTime(0.05, t + Math.max(0.12, long - 0.2))
  loud.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.2, long))
  wave.connect(filter).connect(loud).connect(out)
  play(wave, t, t + long + 0.05)
  for (let i = 0; i < long * 7; i++) hiss(0.012, { f: 2600 + ((i * 7) % 3) * 700, v: 0.045, at: i * 0.143, kind: band })
}

export const shopSound = safe({
  /** A little brass bell on the counter. */
  ring: (pitch: number) => {
    for (const [times, long, v] of [[1, 1.1, 0.13], [2.01, 0.7, 0.07], [2.98, 0.5, 0.05], [5.4, 0.16, 0.03]]) tone(pitch * times, long, { type: 'sine', v, to: pitch * times * 0.998 })
    hiss(0.02, { f: 7000, v: 0.12, kind: 'highpass' })
  },
  /** Whoever sells goes down behind the counter, and comes up again. */
  sink: () => {
    hiss(0.26, { f: 1500, to: 260, v: 0.17, kind: band })
    tone(210, 0.26, { type: soft, v: 0.1, to: 84 })
  },
  hop: () => {
    hiss(0.2, { f: 420, to: 2200, v: 0.15, kind: band })
    ;[330, 440, 587].forEach((pitch, i) => tone(pitch, 0.07, { type: soft, v: 0.07, at: i * 0.055 }))
  },
  oracleUp: () => {
    whirr(0.55)
    hiss(0.4, { f: 240, to: 900, v: 0.16, kind: band })
    tone(52, 0.42, { type: 'sawtooth', v: 0.06, to: 88 })
  },
  /** A music box that has run down. */
  musicBox: () => {
    ;[[0, 659], [0.26, 622], [0.52, 659], [0.8, 494], [1.14, 587], [1.56, 523], [2.1, 440]].forEach(([at, pitch], i) => {
      const flat = 1 - i * 0.012
      tone(pitch * flat * 1.5, 0.7, { type: 'sine', v: 0.05, at, to: pitch * flat * 1.47 })
      tone(pitch * flat * 3.02, 0.25, { type: 'sine', v: 0.018, at })
      hiss(0.008, { f: 5200, v: 0.04, at, kind: band })
    })
  },
  /** One letter of what the Oracle says: a broken engine that shapes words. */
  oracleSays: (letter: string, i: number, of: number) => {
    const own = letter.toLowerCase()
    if (i === 2) whirr(Math.min(2.2, of * 0.031))
    if (VOWELS[own]) return vowel(VOWELS[own], i, of)
    if (/[.…?]/.test(own)) {
      hiss(0.05, { f: 1400, to: 300, v: 0.16 })
      tone(74, 0.2, { v: 0.05, to: 34 })
    } else if (/[bcdgkpqt]/.test(own) && i % 2) hiss(0.016, { f: 3600, to: 1500, v: 0.1, kind: band })
  },

  // ---------- Opening a pack ----------
  /** It shakes once more, the `i`th time. */
  strain: (i: number, isGolden: boolean) => {
    hiss(0.03, { f: 1400 + i * 170, v: 0.1 + i * 0.008, kind: band })
    tone((isGolden ? 330 : 196) * 2 ** (i / 12), 0.07, { type: soft, v: 0.06 + i * 0.006 })
  },
  rip: () => hiss(0.24, { f: 2600, to: 6800, v: 0.3, kind: band }),
  /** Something special is under this card. */
  tremble: (long: number) => {
    sound.roll(long)
    for (let i = 0; i < 6; i++) tone(220 * 2 ** (i / 6), 0.1, { type: soft, v: 0.06 + i * 0.012, at: (i * long) / 6.2 })
  },
  bubbles: () => {
    for (let i = 0; i < 9; i++) tone(180 + Math.random() * 420, 0.09, { type: 'sine', v: 0.12, at: i * 0.05, to: 520 + Math.random() * 300 })
  },
})
