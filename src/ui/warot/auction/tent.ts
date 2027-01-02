import { living, mottle, rgbOf } from '../../feel/texture'
import { RAGGED } from '../../feel/sky'
import type { Screen } from '../../table/screen'
import { fitToWindow, pixelFor } from './cloth'
import { flameAt } from '../../feel/flames'
import type { AuctionPlaces } from './places'

/*
 * The War Tent, where an auction can be held instead: at night, with the camp outside. One small picture of what is where,
 * worked out once for the size of the screen, and then lit anew ten times a second by two braziers and the candles on the
 * table. From design/feel/warot-war-tent.js.
 */

const TONES = {
  cloth: ['#080306', '#14060a', '#260a0f', '#3e0f13', '#5e1716', '#86281a', '#b8481f'],
  band: ['#070305', '#10070b', '#1c0b10', '#2e1014', '#46181a', '#6a2a1c', '#9c4a22'],
  sky: ['#04050f', '#080a1c', '#10122e', '#1d1a44', '#3a1f4c', '#6e2a3e', '#b04a2c'],
  wood: ['#090405', '#170a08', '#2b140c', '#472313', '#6d3a1c', '#9a5a2a', '#cf8a48'],
  cover: ['#0c0306', '#22060d', '#430b16', '#6b1220', '#98202a', '#c84a3a', '#f0946a'],
  trim: ['#1a0c04', '#3a1f08', '#6e4210', '#a8701a', '#dba434', '#ffd668', '#fff4bc'],
  dirt: ['#060304', '#0f0707', '#1c0e0b', '#2e1910', '#472a18', '#6a4224', '#956036'],
}
const KINDS = Object.keys(TONES) as (keyof typeof TONES)[]
const COLORS = KINDS.map((kind) => TONES[kind].map(rgbOf))
const [CLOTH, BAND, SKY, WOOD, COVER, TRIM, DIRT] = KINDS.keys()
const TENTS = [[-0.72, 0.1], [0.7, 0.13], [-0.42, 0.06], [0.44, 0.07]]
const COALS = [[1, '#b3260a'], [0.74, '#f0641a'], [0.48, '#ffb52e'], [0.22, '#fff2b8']] as const

/** Puts up the tent, and keeps its fires burning until it is told to stop. */
export function pitchTent(canvas: HTMLCanvasElement, screen: Screen, places: AuctionPlaces): () => void {
  const { shape } = screen
  const [isComputer, isSideways, isUpright] = [shape === 'computer', shape === 'sideways', shape === 'upright']
  const { width: w, height: h } = fitToWindow(canvas, pixelFor(screen))
  const u = w / places.wide
  const top = (places.top - (isComputer ? 5 : isSideways ? 2.4 : 3.8)) * u
  const bottom = (places.top + places.rows * places.lotTall + (places.rows - 1) * places.rowGap + (isComputer ? 2 : 1)) * u
  const big = isComputer ? 1.5 : isSideways ? 1.1 : 1.05
  const fireY = top - (isComputer ? 2 : isSideways ? -6 : 0) * u
  const inset = isComputer ? 0.045 : isSideways ? 0.03 : 0.07
  const fires = [[w * inset, fireY], [w * (1 - inset), fireY]]
  const candles = isComputer ? [[w * 0.1, top + 1.5 * u], [w * 0.9, top + 1.5 * u]] : isSideways ? [] : [[w * 0.13, top - 0.4 * u], [w * 0.87, top - 0.4 * u]]

  const count = w * h
  const kind = new Uint8Array(count)
  const shade = new Float32Array(count)
  const [left, right, small] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)]
  const middle = w / 2
  const peak = -h * 0.34
  const mouth = isUpright ? w * 0.36 : w * 0.2
  const [opens, closes] = [h * 0.012, top + 4]
  const mark = (x: number, y: number) => mottle(Math.round(x), Math.round(y)) - 0.5
  const tableAt = (y: number) => (isUpright ? w * 0.47 : w * 0.44) + ((y - top) / (bottom - top)) * (isUpright ? w * 0.06 : w * 0.05)
  const cloth = (x: number, y: number, open: number): [number, number] => {
    const turn = Math.atan2(x - middle, y - peak) / 0.098 + 100
    const fold = turn % 1
    const isBand = Math.floor(turn) % 2 === 0
    let light = (isBand ? 0.44 : 0.4) + Math.sin(fold * Math.PI) * 0.17 + mark(x * 0.9, y * 0.8) * 0.2 - (fold < 0.06 ? 0.16 : 0)
    const edge = Math.abs(x - middle) - open
    if (edge >= 0 && edge < 9 && y > opens && y < closes) {
      if (edge < 3) return [BAND, 0.8 - edge * 0.1]
      light -= (0.12 * (9 - edge)) / 6
    }
    return [isBand ? BAND : CLOTH, y < 4 ? light - 0.1 : light]
  }
  const night = (x: number, y: number): [number, number] => {
    const hill = closes - h * 0.05 - Math.abs(mark(x * 2.2, 31)) * h * 0.09
    for (const [at, tall] of TENTS) {
      const across = Math.abs(x - middle - at * mouth)
      const roof = closes - h * tall
      if (y > roof && across < (y - roof) * 0.62) return [CLOTH, 0.13 + (across < 1 ? 0.1 : 0)]
    }
    return [SKY, y > hill ? 0.03 : 0.1 + 0.55 * ((y - opens) / (closes - opens)) ** 2.4 + mark(x * 1.4, y * 2) * 0.14]
  }
  const table = (x: number, y: number): [number, number] => {
    const down = (y - top) / (bottom - top)
    const wide = tableAt(y)
    const across = Math.abs(x - middle) / wide
    if (across >= 0.93 || down <= 0.04 || down >= 0.95) {
      const isJoint = Math.floor(down * 7) !== Math.floor((down - 1 / (bottom - top)) * 7)
      return [WOOD, 0.46 + mark(x * 0.5, y * 5) * 0.35 - (isJoint ? 0.22 : 0)]
    }
    const edge = Math.min((0.93 - across) * wide * 1.1, (down - 0.04) * (bottom - top), (0.95 - down) * (bottom - top))
    if (edge < 1.4 || (edge > 3 && edge < 4.2)) return [TRIM, 0.52]
    const isWoven = edge > 4.2 && ((x - Math.round(middle) + y * 2 + 9996) % 14 < 1 || (x - y * 2 + 9996) % 14 < 1)
    return [COVER, 0.5 + mark(x * 1.3, y * 2.2) * 0.16 - (isWoven ? 0.07 : 0)]
  }
  const falls = ([fx, fy]: number[], reach: number, x: number, y: number) => Math.max(0, 1 - Math.hypot(x - fx, (y - fy) * 1.15) / reach) ** 1.5
  for (let y = 0, i = 0; y < h; y++) {
    const open = mouth * (0.1 + 0.9 * Math.max(0, (y - opens) / (closes - opens)) ** 0.62) + mark(y * 3, 7) * 1.5
    for (let x = 0; x < w; x++, i++) {
      const away = Math.abs(x - middle)
      const [what, light] =
        y >= top && y < bottom && away < tableAt(y) ? table(x, y)
        : y >= bottom && y < bottom + Math.max(5, h * 0.035) && away < tableAt(bottom) ? [WOOD, 0.3 + mark(x * 0.6, y * 4) * 0.25 + (y < bottom + 1 ? 0.3 : 0)]
        : away < open && y > opens && y < closes ? night(x, y)
        : y > top + (isUpright ? 0 : h * 0.05) ? [DIRT, 0.22 + mark(x * 1.7, y * 3) * 0.3]
        : cloth(x, y, open)
      kind[i] = what
      shade[i] = light
      const reach = Math.max(w * 0.42, h * 0.36)
      left[i] = falls(fires[0], reach, x, y)
      right[i] = falls(fires[1], reach, x, y)
      small[i] = candles.reduce((sum, candle) => sum + falls(candle, h * 0.3, x, y) * 0.55, 0)
    }
  }

  const stars = Array.from({ length: 34 }, () => [middle + (Math.random() - 0.5) * mouth * 1.7, opens + Math.random() * (closes - opens) * 0.62, Math.random() * 6])
  let embers: { x: number; y: number; across: number; up: number; life: number }[] = []
  const cx = canvas.getContext('2d')!
  const picture = cx.createImageData(w, h)
  const box = (color: string, x: number, y: number, wide: number, tall: number) => {
    cx.fillStyle = color
    cx.fillRect(Math.round(x), Math.round(y), Math.round(wide), Math.round(tall))
  }
  /** Coals in a brazier burn wider than a candle. */
  const coals = (x: number, y: number, seconds: number, size: number, phase: number) => {
    const tall = 11 * size
    for (let row = 0; row < tall; row++) {
      const up = row / tall
      const wide = (1 - up) ** 0.8 * 4.6 * size * (0.75 + 0.25 * Math.sin(seconds * 11 + row * 0.8 + phase))
      const sway = Math.sin(seconds * 7 + row * 0.5 + phase) * up * 2.4 * size
      for (const [share, color] of COALS) {
        const across = Math.round(wide * share * (1 - up * (1 - share) * 1.1))
        if (across > 0) box(color, x + sway - across / 2, y - row, across, 1)
      }
    }
  }
  const brazier = (x: number, y: number, seconds: number, bright: number, phase: number) => {
    box('#0a0506', x - 1.2 * big, y, 2.4 * big, h)
    for (const side of [-1, 1]) for (let i = 0; i < 9 * big; i++) box('#0a0506', x + side * (1 + i * 0.42), y + 7 * big + i, Math.max(1, big), 1)
    box('#241314', x - 6.5 * big, y, 13 * big, 1.6 * big)
    box('#12090a', x - 5.2 * big, y + 1.6 * big, 10.4 * big, 2.4 * big)
    box('#6d3a1c', x - 6.5 * big, y, 13 * big, 1)
    for (const aside of [-3.4, 0, 3.4]) coals(x + aside * big, y - 1, seconds, big * (aside ? 0.72 : 1.12) * bright, aside + phase)
  }

  let last = performance.now() / 1000
  return living(11, () => {
    const seconds = performance.now() / 1000
    const passed = Math.min(0.3, seconds - last)
    last = seconds
    const flicker = (phase: number) => 0.84 + 0.1 * Math.sin(seconds * 9 + phase) + 0.09 * Math.sin(seconds * 14.3 + phase * 2) + 0.05 * Math.sin(seconds * 23 + phase)
    const [a, b, c] = [flicker(0), flicker(2.4), 0.9 + 0.1 * Math.sin(seconds * 6)]
    const { data } = picture
    for (let y = 0, i = 0, o = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++, o += 4) {
        const fire = left[i] * a + right[i] * b
        const bright = kind[i] === SKY ? shade[i] : shade[i] * (0.3 + fire * 1.35 + small[i] * c) + fire * 0.1
        const tone = COLORS[kind[i]][Math.max(0, Math.min(6, Math.floor(bright * 7 - 0.5 + RAGGED[(y & 3) * 4 + (x & 3)])))]
        data[o] = tone[0]
        data[o + 1] = tone[1]
        data[o + 2] = tone[2]
        data[o + 3] = 255
      }
    }
    cx.putImageData(picture, 0, 0)
    for (const [x, y, phase] of stars) {
      cx.globalAlpha = 0.45 + 0.45 * Math.sin(seconds * 1.6 + phase)
      box('#e6e2ff', x, y, 1, 1)
    }
    cx.globalAlpha = 1
    // Two far fires in the camp outside.
    for (const [aside, phase] of [[-0.56, 1], [0.57, 4]]) box(Math.sin(seconds * 8 + phase) > 0 ? '#ffb52e' : '#f0641a', middle + aside * mouth, closes - h * 0.045, 1, 2)
    fires.forEach(([x, y], i) => brazier(x, y, seconds, i ? b : a, i * 3))
    candles.forEach(([x, y], i) => {
      box('#d8cba8', x - 1, y, 3, 5)
      box('#8f7f5e', x + 1, y, 1, 5)
      flameAt(cx, x, y - 1, seconds, 0.45, i * 2)
    })
    // Embers on their way in.
    if (embers.length < 22 && Math.random() < 0.4) {
      embers.push({ x: Math.random() < 0.55 ? middle + (Math.random() - 0.5) * mouth : fires[Math.random() < 0.5 ? 0 : 1][0], y: closes - Math.random() * h * 0.1, across: (Math.random() - 0.5) * 7, up: 5 + Math.random() * 9, life: 1 })
    }
    for (const ember of embers) {
      ember.life -= passed * 0.24
      ember.x += (ember.across + Math.sin(seconds * 2 + ember.y * 0.1) * 5) * passed
      ember.y -= ember.up * passed
      cx.globalAlpha = Math.max(0, Math.min(1, ember.life * 1.6))
      box(ember.life > 0.6 ? '#ffd36a' : ember.life > 0.3 ? '#f0641a' : '#8e261a', ember.x, ember.y, 1, 1)
    }
    cx.globalAlpha = 1
    embers = embers.filter(({ life }) => life > 0)
  })
}
