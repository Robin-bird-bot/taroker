import type { SpellText } from '../../data'
import { ready, play } from './sound'

/* What a spell sounds like: the book, its circle, what it shoots, and how that hits. Made from simple waves and noise. */

const LOUD = 0.34
/** Noise through a filter that slides from one pitch to another. */
function hiss(length: number, from: number, to: number, v: number, narrow = 1, kind: BiquadFilterType = 'bandpass', at = 0) {
  const on = ready()
  if (!on) return
  const { context, out } = on
  const t = context.currentTime + at
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * length), context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const gain = context.createGain()
  source.buffer = buffer
  filter.type = kind
  filter.Q.value = narrow
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(1e-4, t)
  gain.gain.linearRampToValueAtTime(v * LOUD, t + Math.min(0.04, length * 0.2))
  gain.gain.exponentialRampToValueAtTime(1e-4, t + length)
  source.connect(filter).connect(gain).connect(out)
  play(source, t, t + length)
}
/** With `swells` it gets louder until shortly before its end. */
function tone(length: number, from: number, to: number, v: number, type: OscillatorType = 'sine', at = 0, swells = false) {
  const on = ready()
  if (!on) return
  const t = on.context.currentTime + at
  const wave = on.context.createOscillator()
  const gain = on.context.createGain()
  wave.type = type
  wave.frequency.setValueAtTime(from, t)
  wave.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(1e-4, t)
  gain.gain.linearRampToValueAtTime(v * LOUD, t + (swells ? length * 0.8 : 0.008))
  gain.gain.exponentialRampToValueAtTime(1e-4, t + length)
  wave.connect(gain).connect(on.out)
  play(wave, t, t + length + 0.02)
}

/** The lowest note of each element's circle. */
const KEYS: Record<SpellText['element'], number> = {
  basic: 147, fire: 110, ice: 220, wind: 196, magic: 165, nature: 131, electric: 247, holy: 262, chaos: 156,
}

const SHOOT = {
  arrow() {
    tone(0.09, 620, 160, 0.55, 'triangle')
    tone(0.2, 210, 196, 0.3, 'triangle')
    hiss(0.14, 3400, 1300, 0.7, 1.4)
  },
  firebolt() {
    hiss(0.5, 250, 1900, 1.1, 0.5)
    tone(0.35, 150, 55, 0.7, 'triangle')
  },
  catapult() {
    tone(0.18, 130, 46, 0.9, 'triangle')
    hiss(0.12, 900, 300, 0.7, 1)
    hiss(0.5, 300, 800, 0.35, 1.5, 'bandpass', 0.05)
  },
  wind() {
    hiss(0.9, 350, 2100, 0.9, 1.4)
    hiss(0.8, 900, 500, 0.45, 2.5, 'bandpass', 0.1)
  },
  storm() {
    hiss(1.7, 200, 1500, 1.1, 1)
    hiss(1.5, 700, 380, 0.6, 2.5)
    tone(1.4, 48, 62, 0.5, 'sawtooth', 0, true)
  },
  ice() {
    hiss(0.3, 2600, 6400, 0.6, 1.6)
    tone(0.25, 1900, 2900, 0.1)
  },
  magic() {
    tone(0.35, 300, 1200, 0.22)
    tone(0.35, 452, 1800, 0.12, 'triangle')
    hiss(0.3, 1200, 4200, 0.25, 3)
  },
  holy() {
    hiss(0.4, 1500, 6e3, 0.5, 1)
    tone(0.5, 524, 1048, 0.16)
    tone(0.5, 784, 1568, 0.1)
  },
  zap() {
    for (let i = 0; i < 5; i++) hiss(0.05, 6e3, 900, 1.1, 0.7, 'bandpass', i * 0.032)
    tone(0.18, 1800, 120, 0.35, 'sawtooth')
  },
}
const HIT = {
  arrow() {
    tone(0.2, 210, 52, 1, 'triangle')
    hiss(0.09, 4200, 500, 1, 0.8)
    tone(0.16, 1180, 900, 0.12)
    tone(0.3, 60, 34, 0.6)
  },
  rock() {
    tone(0.7, 90, 24, 1.4, 'triangle')
    hiss(0.5, 900, 70, 1.3, 0.6, 'lowpass')
    for (let i = 0; i < 6; i++) tone(0.07, 260 + Math.random() * 200, 90, 0.3, 'triangle', 0.12 + i * 0.06)
  },
  slam() {
    tone(0.4, 130, 36, 1.2, 'triangle')
    hiss(0.18, 1500, 200, 0.9, 0.7)
    ;[523, 659, 784].forEach((f, i) => tone(0.5, f, f, 0.09, 'triangle', 0.04 + i * 0.05))
  },
  jolt() {
    tone(0.16, 240, 60, 0.7, 'triangle')
    hiss(0.08, 5e3, 900, 0.7, 1)
  },
  smoke() {
    tone(0.4, 90, 44, 0.6, 'triangle')
    hiss(0.6, 500, 160, 0.8, 0.5, 'lowpass')
  },
  firebolt() {
    tone(0.9, 110, 26, 1.3, 'triangle')
    hiss(0.14, 6e3, 900, 0.9, 0.6)
    hiss(1.1, 2600, 70, 1.4, 0.5, 'lowpass', 0.03)
    tone(0.6, 62, 30, 0.6)
    for (let i = 0; i < 7; i++) hiss(0.05, 1500 + Math.random() * 2500, 900, 0.3, 1, 'bandpass', 0.25 + i * 0.07)
  },
  rage() {
    tone(0.5, 82, 60, 0.9, 'sawtooth')
    tone(0.5, 123, 87, 0.5, 'sawtooth')
    hiss(0.7, 700, 200, 0.8, 0.7, 'lowpass')
  },
  ice() {
    tone(0.18, 300, 70, 0.8, 'triangle')
    for (let i = 0; i < 8; i++) tone(0.16, 1700 + Math.random() * 2400, 1200, 0.09, 'triangle', i * 0.022)
    hiss(0.2, 6500, 2400, 0.8, 1)
  },
  freeze() {
    tone(0.25, 170, 60, 0.9, 'triangle')
    hiss(0.16, 7e3, 3e3, 0.9, 1)
    ;[1568, 2093, 3136].forEach((f, i) => tone(0.7, f, f * 0.99, 0.08, 'sine', i * 0.04))
  },
  wind() {
    tone(0.2, 170, 60, 0.7, 'triangle')
    hiss(0.8, 700, 2600, 0.9, 1.6)
  },
  magic() {
    tone(0.4, 200, 70, 0.8, 'triangle')
    ;[659, 988, 1319].forEach((f, i) => tone(0.5, f, f, 0.1, 'sine', i * 0.05))
    hiss(0.25, 3e3, 900, 0.5, 1)
  },
  holy() {
    tone(0.4, 140, 50, 0.9, 'triangle')
    ;[524, 660, 784, 1048].forEach((f, i) => tone(1.1, f, f, 0.13, 'triangle', i * 0.02))
    hiss(0.6, 5200, 1500, 0.4, 1)
  },
  zap() {
    tone(0.5, 120, 30, 1.2, 'triangle')
    hiss(0.35, 5e3, 300, 1.2, 0.6)
    ;[1048, 1320].forEach((f, i) => tone(0.7, f, f, 0.1, 'sine', 0.05 + i * 0.06))
  },
  ward() {
    tone(0.35, 150, 70, 0.8, 'triangle')
    ;[392, 588, 784, 1176].forEach((f, i) => tone(1, f, f, 0.12, 'triangle', i * 0.015))
  },
}

export const sounds = {
  tone,
  rise() {
    hiss(0.3, 300, 1500, 0.25, 0.8)
    tone(0.35, 140, 260, 0.18)
  },
  open() {
    hiss(0.12, 240, 120, 0.8, 1.2)
    tone(0.16, 150, 70, 0.4)
    hiss(0.28, 900, 3e3, 0.26, 0.7, 'bandpass', 0.05)
  },
  page(i: number) {
    hiss(0.09, 1800 + i * 200, 3400, 0.28, 0.9, 'bandpass', i * 0.09)
  },
  /** A circle is drawn, in the key of its element. */
  circle(element: SpellText['element'], isSlow: boolean) {
    const key = KEYS[element]
    const length = isSlow ? 0.8 : 0.4
    ;[1, 1.5, 2, 3].forEach((times, i) => tone(length, key * times, key * times * 1.02, 0.14 / (i + 1), i ? 'triangle' : 'sine', i * 0.05, true))
    ;[6, 8, 9, 10, 12, 16].forEach((times, i) => tone(0.2, key * times, key * times, 0.045, 'sine', (i * length) / 9))
  },
  gate(i: number) {
    tone(0.12, 520 + i * 180, 540 + i * 180, 0.13, 'triangle')
    hiss(0.05, 2400 + i * 500, 1800, 0.2, 2)
  },
  draw() {
    hiss(0.16, 300, 900, 0.3, 3)
    tone(0.16, 90, 170, 0.2, 'triangle')
  },
  gather() {
    hiss(0.5, 120, 900, 0.7, 0.6, 'lowpass')
    tone(0.5, 55, 120, 0.5, 'sawtooth', 0, true)
  },
  /** A rope is pulled tight. */
  creak() {
    hiss(0.2, 200, 500, 0.4, 2)
    tone(0.2, 70, 52, 0.4, 'triangle')
  },
  whisk() {
    hiss(0.14, 900, 2200, 0.25, 1.2)
  },
  chime() {
    ;[1320, 1760, 2093, 2637].forEach((f, i) => tone(0.5, f, f * 0.995, 0.06, 'sine', i * 0.05))
    hiss(0.4, 5e3, 7e3, 0.12, 2)
  },
  choir() {
    ;[262, 330, 392, 524].forEach((f, i) => tone(0.9, f, f * 1.004, 0.09, 'triangle', i * 0.03, true))
  },
  portal() {
    tone(0.7, 90, 260, 0.3, 'sine', 0, true)
    tone(0.7, 136, 392, 0.16, 'triangle', 0, true)
    hiss(0.6, 300, 1600, 0.25, 4)
  },
  blizzard() {
    hiss(0.7, 2200, 5200, 0.7, 0.8)
    hiss(0.6, 900, 1700, 0.4, 1.5)
  },
  crackle() {
    for (let i = 0; i < 9; i++) {
      hiss(0.05, 3200 + Math.random() * 3e3, 1500, 0.45, 1.5, 'bandpass', i * 0.045)
      tone(0.05, 1500 + i * 140, 900, 0.08, 'triangle', i * 0.045)
    }
  },
  tick() {
    tone(0.08, 240, 90, 0.5, 'triangle')
    hiss(0.05, 3e3, 800, 0.45, 1)
  },
  poof() {
    hiss(0.35, 900, 240, 1, 0.6, 'lowpass')
    tone(0.25, 300, 900, 0.2)
    ;[880, 1108, 1320].forEach((f, i) => tone(0.3, f, f, 0.08, 'sine', 0.06 + i * 0.06))
  },
  shoot: (kind: keyof typeof SHOOT) => SHOOT[kind](),
  hit: (kind: keyof typeof HIT) => HIT[kind](),
  smoke() {
    hiss(1.3, 260, 1100, 0.8, 0.6, 'lowpass')
    hiss(1.1, 2600, 900, 0.22, 0.8)
  },
  rustle() {
    for (let i = 0; i < 8; i++) hiss(0.09, 1800 + Math.random() * 2600, 1200, 0.4, 0.9, 'bandpass', i * 0.045)
  },
  buzz() {
    for (let i = 0; i < 9; i++) hiss(0.04, 4200 + Math.random() * 2600, 1500, 0.4, 1.2, 'bandpass', i * 0.045)
    tone(0.45, 98, 112, 0.3, 'sawtooth', 0, true)
  },
  rumble() {
    hiss(1.1, 160, 60, 1.1, 0.5, 'lowpass')
    tone(0.9, 46, 38, 0.6, 'triangle', 0.05)
  },
  fling() {
    hiss(0.35, 700, 3600, 0.7, 1.2)
  },
  shut() {
    hiss(0.1, 300, 110, 0.7, 1)
    tone(0.14, 120, 60, 0.4)
  },
}
