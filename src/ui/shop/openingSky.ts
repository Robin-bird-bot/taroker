import type { Suit } from '../../engine/cards'
import { MARKS, type Mark } from '../feel/particles'
import { level } from '../feel/run'
import { drawRing, drawSign, drawStar, GLYPHS, RUNES } from '../feel/runes'
import { shopSound } from '../feel/shopSounds'
import { grain, RAGGED } from '../feel/sky'
import { sound } from '../feel/sound'
import { living, mottle, toneOf } from '../feel/texture'
import { packed } from './siege'

/*
 * What happens around a pack while it is opened: a light behind it, signs that fly into it and burst out again, and something
 * of its own for every kind. One picture in large pixels, twenty times a second. From `openSky` in
 * design/feel/shop-pack-opening.js.
 */

const SIGNS = {
  star: ['..#..', '..#..', '#####', '..#..', '..#..'],
  dot: ['##', '##'],
  bubble: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  coin: ['.###.', '##.##', '#...#', '##.##', '.###.'],
  moon: ['.##..', '##...', '##...', '###.#', '.###.'],
  sun: ['#.#.#', '.###.', '#####', '.###.', '#.#.#'],
  shard: ['..#', '.##', '##.', '#..'],
  letterH: ['#..#', '####', '#..#'],
  letterE: ['###', '#..', '###', '..#', '###'],
  letterX: ['#.#', '.#.', '#.#'],
}
type Look = 'rays' | 'circle' | 'fire' | 'smoke' | 'ooze' | 'beam'
interface Kind {
  signs: readonly (readonly string[])[]
  look: Look
  /** How it sounds when it bursts open. */
  bursts: () => void
  /** What drifts about afterwards rises, instead of falling. */
  rises?: boolean
}
const suits = (['swords', 'cups', 'pentagrams', 'wands'] satisfies Mark[]).map((suit) => MARKS[suit])
const many = (count: number, apart: number, act: () => void, after = 0) => {
  for (let i = 0; i < count; i++) setTimeout(act, after + i * apart)
}
const KINDS = {
  tarot: { signs: [SIGNS.star, SIGNS.moon, SIGNS.sun], look: 'rays', bursts: () => (sound.swell(), sound.bloom()) },
  ritual: { signs: RUNES, look: 'circle', rises: true, bursts: () => (sound.swirl(), sound.glow()) },
  fiery: { signs: [SIGNS.dot], look: 'fire', rises: true, bursts: () => sound.blaze() },
  celestial: { signs: [SIGNS.star], look: 'rays', rises: true, bursts: () => (sound.swell(), sound.win(3)) },
  corrupted: { signs: [SIGNS.shard], look: 'smoke', rises: true, bursts: () => sound.thunder() },
  plagued: { signs: [SIGNS.bubble], look: 'ooze', rises: true, bursts: () => (shopSound.bubbles(), sound.poof()) },
  hexed: { signs: RUNES, look: 'circle', rises: true, bursts: () => (sound.toll(), sound.swirl()) },
  burden: { signs: [SIGNS.star], look: 'rays', bursts: () => sound.flare() },
  cards: { signs: suits, look: 'rays', bursts: () => (many(12, 34, () => sound.flick(0.9)), sound.magic()) },
  perk: { signs: [SIGNS.coin], look: 'rays', bursts: () => (sound.crown(), many(6, 70, () => sound.coin(), 90)) },
  spell: { signs: [SIGNS.letterH, SIGNS.letterE, SIGNS.letterX, SIGNS.star], look: 'circle', rises: true, bursts: () => (sound.magic(), sound.swirl()) },
  item: { signs: [SIGNS.shard, SIGNS.dot], look: 'smoke', rises: true, bursts: () => sound.boom(1) },
  chest: { signs: [SIGNS.coin], look: 'beam', bursts: () => (sound.trumpet(), sound.coin()) },
} satisfies Record<string, Kind>
export type OpeningKind = keyof typeof KINDS
/** What kind of show a wrapper has. Most have one of their own, and a great pack has the same as a small one. */
export const openingKind = (wrapper: string): OpeningKind =>
  /tarot/.test(wrapper) ? 'tarot' : /^(cards|suit|royal|quad|number)/.test(wrapper) ? 'cards' : (wrapper.replace(/2$/, '') as OpeningKind)
export const burstSound = (kind: OpeningKind) => KINDS[kind].bursts()

const NIGHT = '#08040e'
const shades = (color: string) => [toneOf(color, NIGHT, 0.82), toneOf(color, NIGHT, 0.6), toneOf(color, NIGHT, 0.34), color, toneOf(color, '#ffffff', 0.42), '#ffffff']

export interface Sky {
  /** How strong the light is, from 0 to 1. */
  strength: number
  color: string
  /** Before it opens everything flies into it. */
  isPulling: boolean
  /** Light comes out of the open pack. */
  isOpen: boolean
  /** A Suit Pack only has signs of its own suit, once one knows which. */
  suit: Suit | null
  burst(): void
  stop(): void
}
/** `top` and `half`: how far the opening of the pack is above the middle, and half its width, in pixels of the screen. */
export function openSky(canvas: HTMLCanvasElement, kind: OpeningKind, color: string, top: number, half: number): Sky {
  const { signs, look, rises }: Kind = KINDS[kind]
  const { clientWidth, clientHeight } = canvas
  const pixel = Math.max(2, Math.round(Math.min(clientWidth, clientHeight) / 225))
  const [w, h] = [Math.ceil(clientWidth / pixel), Math.ceil(clientHeight / pixel)]
  Object.assign(canvas, { width: w, height: h })
  const cx = canvas.getContext('2d')!
  const [middle, center, reach] = [w / 2, h / 2, Math.min(w, h) * 0.46]
  const picture = cx.createImageData(w, h)
  const colors = new Uint32Array(picture.data.buffer)
  const [turnOf, farOf] = [new Float32Array(w * h), new Float32Array(w * h)]
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      turnOf[i] = Math.atan2(y - center, x - middle)
      farOf[i] = Math.hypot(x - middle, y - center)
    }
  }
  interface Flying { x: number; y: number; vx: number; vy: number; life: number; full: number; falls: number; size: number; sign: readonly string[]; tone: number; phase: number }
  let flying: Flying[] = []
  const fly = (x: number, y: number, vx: number, vy: number, life: number, falls = 0, size = 1) => {
    if (flying.length >= 240) return
    const all = sky.suit ? [MARKS[sky.suit]] : signs
    const luck = Math.random()
    flying.push({ x, y, vx, vy, life, full: life, falls, size, sign: all[Math.floor(Math.random() * all.length)], tone: luck < 0.3 ? 5 : luck < 0.7 ? 4 : 3, phase: Math.random() * 6 })
  }
  let [shown, wave, beam, last] = [0, 0, 0, 0]
  let isDrifting = false
  let [known, tones, inks]: [string, string[], number[]] = ['', [], []]
  const began = performance.now()

  const brightness = (x: number, y: number, i: number, t: number) => {
    const far = farOf[i]
    let bright = Math.max(0, 1 - far / (reach * 1.15)) ** 1.4 * 0.66 * shown
    if (look !== 'circle') {
      const rays = look === 'beam' ? 5 : 9
      const ray = Math.sin(turnOf[i] * rays + t * 0.7) * 0.62 + Math.sin(turnOf[i] * (rays - 4) - t * 0.45) * 0.45
      if (ray > 0) bright += Math.min(1, ray * 1.5) * Math.max(0, 1 - far / (reach * (1.2 + shown * 1.1))) * (look === 'rays' || look === 'beam' ? 0.42 : 0.16) * shown
    }
    if (look === 'fire') {
      const flame = mottle(x * 1.3, y * 1.1 + t * 46) * 0.75 + mottle(x * 3 + 9, y * 2 + t * 70) * 0.4
      bright = Math.max(bright, (flame * 1.25 + 0.16 - ((h - y) / h) * (2.5 - shown * 1.15)) * (0.4 + shown * 0.7))
    } else if (look === 'smoke') {
      const smoke = mottle(x * 1.1 + t * 5, y * 1.4 + t * 9) * 0.6 + mottle(x * 2.6 - t * 8, y * 2.4 + t * 12) * 0.45
      bright = bright * 0.7 + Math.max(0, smoke - 0.42) * shown * 1.15 * Math.max(0, 1.15 - far / (reach * 2.1))
    } else if (look === 'ooze') {
      const high = (6 + Math.sin(x * 0.11 + t * 1.3) * 3 + Math.sin(x * 0.27 - t * 1.9) * 2) * (0.6 + shown)
      const up = h - y
      if (up < high) bright = Math.max(bright, up > high - 1.5 ? 0.95 : up > high - 3 ? 0.6 : 0.42)
    }
    const mouth = center - top / pixel
    if (beam > 0 && y < mouth) {
      const [across, wide] = [Math.abs(x - middle), (half / pixel) * 0.86 + (mouth - y) * 0.34]
      if (across < wide) bright += beam * (1 - (mouth - y) / (mouth + 6)) * (0.35 + 0.65 * (1 - across / wide)) * 0.95
    }
    return wave > 0 && Math.abs(far - (1 - wave) * reach * 2.6) < 2 + wave * 7 ? Math.max(bright, wave) : bright
  }
  function circle(t: number) {
    const radius = reach * (0.8 + 0.25 * shown)
    const turn = t * (0.25 + shown * 0.5)
    drawRing(cx, middle, center, radius, tones[4])
    drawRing(cx, middle, center, radius - 1, tones[3])
    drawRing(cx, middle, center, radius * 0.8, tones[3])
    drawRing(cx, middle, center, radius * 0.34, tones[2])
    drawStar(cx, middle, center, radius * 0.8, -turn, tones[3])
    if (kind !== 'ritual') drawStar(cx, middle, center, radius * 0.8, Math.PI - turn, tones[2])
    const around = kind === 'hexed' ? GLYPHS : RUNES
    const count = kind === 'hexed' ? 9 : 12
    for (let i = 0; i < count; i++) {
      const at = turn + (i * 2 * Math.PI) / count
      cx.fillStyle = tones[Math.sin(t * 4 - i) > 0.3 ? 5 : 4]
      drawSign(cx, around[i % around.length], middle + Math.cos(at) * radius * 0.9, center + Math.sin(at) * radius * 0.9)
    }
  }
  function lightning(t: number) {
    const beat = Math.floor(t * 6)
    if (shown <= 0.5 || grain(beat, 3) >= 0.3 + wave) return
    const isDim = Math.floor(t * 20) % 2 === 1
    let [x, bend] = [w * (0.1 + 0.8 * grain(beat, 7)), 0]
    for (let y = 0; y < h; y++) {
      if (y % 7 === 0) bend = (grain(y + (beat % 5) * 13, (beat % 5) * 3) - 0.5) * 3.4
      x += bend * 0.55
      cx.fillStyle = tones[3]
      cx.fillRect(Math.round(x) - 1, y, 3, 1)
      cx.fillStyle = tones[isDim ? 4 : 5]
      cx.fillRect(Math.round(x), y, 1, 1)
    }
  }
  function signsFly(t: number, passed: number) {
    if (level()) {
      if (sky.isPulling) {
        for (let i = 0; i < 3 + shown * 4; i++) {
          const [turn, far] = [Math.random() * 2 * Math.PI, reach * (1.1 + Math.random() * 0.7)]
          fly(middle + Math.cos(turn) * far, center + Math.sin(turn) * far, -Math.cos(turn) * far * 1.9, -Math.sin(turn) * far * 1.9, 0.5, 0, Math.random() < 0.2 ? 2 : 1)
        }
      } else if (isDrifting && flying.length < 46 && Math.random() < 0.7) {
        fly(Math.random() * w, rises ? h + 4 : -6, (Math.random() - 0.5) * 8, (rises ? -1 : 1) * (14 + Math.random() * 26), 5, 0, Math.random() < 0.25 ? 2 : 1)
      }
    }
    for (const each of flying) {
      each.life -= passed
      each.vy += each.falls * passed
      each.x += (each.vx + Math.sin(t * 2 + each.phase) * 3) * passed
      each.y += each.vy * passed
      // They flicker before they go out.
      if (each.life / each.full < 0.22 && Math.floor(t * 20) % 2) continue
      cx.fillStyle = tones[each.tone]
      drawSign(cx, each.sign, each.x, each.y, each.size)
    }
    flying = flying.filter(({ life, y, vy }) => life > 0 && !(y > h + 12 && vy > 0))
  }
  function paint() {
    const t = (performance.now() - began) / 1000
    const passed = Math.min(0.1, t - last)
    last = t
    if (sky.color !== known) {
      known = sky.color
      tones = shades(known)
      inks = tones.map(packed)
    }
    shown += (sky.strength - shown) * (level() ? Math.min(1, passed * 6) : 1)
    wave = Math.max(0, wave - passed * 1.5)
    beam = Math.max(sky.isOpen ? 0.42 : 0, beam - passed * (sky.isOpen ? 0.7 : 2.4))
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const step = brightness(x, y, i, t) * 6 - 0.55 + RAGGED[(y & 3) * 4 + (x & 3)] * 0.95
        colors[i] = step < 1 ? 0 : inks[step > 5.99 ? 5 : Math.trunc(step)]
      }
    }
    cx.putImageData(picture, 0, 0)
    if (look === 'circle' && shown > 0.05) circle(t)
    if (kind === 'corrupted') lightning(t)
    signsFly(t, passed)
  }
  const sky: Sky = {
    strength: 0.3, color, isPulling: false, isOpen: false, suit: null,
    burst() {
      ;[wave, beam, isDrifting] = [1, 1, true]
      const isLight = kind === 'plagued' || kind === 'celestial'
      for (let i = 0; i < 110; i++) {
        const [turn, fast] = [Math.random() * 2 * Math.PI, reach * (0.5 + Math.random() * 1.9)]
        fly(middle, center - reach * 0.2, Math.cos(turn) * fast, Math.sin(turn) * fast - reach * 0.5, 0.9 + Math.random() * 1.1, isLight ? 0 : reach * 1.5, Math.random() < 0.3 ? 2 : 1)
      }
    },
    stop: living(20, paint),
  }
  return sky
}
