import { level, speed } from '../../feel/run'
import { sound } from '../../feel/sound'
import { living, mottle, pixels, rgbOf, toneAt } from '../../feel/texture'
import type { Screen } from '../../table/screen'
import { candleAt, glowAt, type Candle } from '../../feel/flames'
import { SIGN, type AuctionPlaces } from './places'

/*
 * The shop's cloth rolls out over the table you have just fought on, and candles light up around it one after another.
 * Painted small and shown enlarged. From design/feel/warot-auction-cloth.js.
 */

const CLOTH = ['#12030a', '#2c0712', '#4a0c1a', '#6e1424', '#96202c', '#c23e36', '#ee8a52'].map(rgbOf)
const GOLD = ['#2a1204', '#5a300a', '#94601a', '#cf942c', '#f6c64a', '#ffe88a', '#fffbe0'].map(rgbOf)
/** What is still rolled up, from top to bottom. */
const ROLL = ['#2c0712', '#6e1424', '#c23e36', '#ee8a52', '#96202c', '#4a0c1a', '#12030a']
/** Seconds: the cloth rolls out, the first candle lights up, one after another, and until each burns. */
const ROLLING = 0.62
const [FIRST, APART, KINDLING] = [0.42, 0.09, 0.16]

/** So large that a pixel of these pictures is the same everywhere. */
export const pixelFor = ({ shape }: Screen) => {
  const isUpright = shape === 'upright'
  return Math.max(2, Math.round(Math.max(window.innerWidth / (isUpright ? 190 : 400), window.innerHeight / (isUpright ? 400 : 250))))
}
export function fitToWindow(canvas: HTMLCanvasElement, size: number) {
  const [width, height] = [Math.ceil(window.innerWidth / size), Math.ceil(window.innerHeight / size)]
  Object.assign(canvas, { width, height })
  Object.assign(canvas.style, { width: `${width * size}px`, height: `${height * size}px` })
  return { width, height }
}

/** Behind the table in the gaps between the people and at both ends, and on iron stands down both sides. */
function candlesFor({ shape, height }: Screen, { wide, cloth, person, between }: AuctionPlaces, people: number, u: number): Candle[] {
  const [isComputer, isSideways] = [shape === 'computer', shape === 'sideways']
  const at = (value: number) => Math.round(value * u)
  const step = person + between + (isSideways ? SIGN : 0)
  const first = wide / 2 - (people * step) / 2
  const reach = at(isComputer ? 9 : isSideways ? 6 : 7)
  const base = { wide: isComputer ? 6 : 5, phase: 0, reach }
  const candles: Candle[] = []
  for (let i = 0; i <= people; i++) {
    if (shape === 'upright' && people > 4 && i % 2) continue
    const inside = isSideways && i > 0 && i < people ? 0.6 : 0
    const tall = (isComputer ? 8.6 : isSideways ? 5.4 : 7.4) + ((i * 7) % 3) * (isComputer ? 1.5 : 0.7)
    candles.push({ ...base, x: at(first + i * step - inside), y: at(cloth.y + 0.6), tall: at(tall), power: 0.42 })
  }
  const ends = isComputer ? (people > 3 ? [] : [[-12, 8.6], [-7.5, 11], [-3.2, 13.6]]) : isSideways ? [[-2.6, 7.4]] : []
  for (const [out, tall] of ends) for (const x of [first + out, wide - first - out]) candles.push({ ...base, x: at(x), y: at(cloth.y + 0.6), tall: at(tall), power: 0.4 })
  if (isComputer) {
    for (const [out, y, tall] of [[-5, 31, 8], [-12, 42, 10], [-5.6, 58, 7], [-19, 34, 9]]) {
      for (const x of [cloth.x + out, cloth.x + cloth.w - out]) candles.push({ ...base, wide: 7, x: at(x), y: at(y), tall: at(tall), stand: at(height - y - 5 + (out < -8 ? 1.4 : 0)), power: 0.5 })
    }
  }
  return candles.sort((a, b) => a.y - b.y || a.x - b.x).map((candle, i) => ({ ...candle, phase: i * 2.3 + candle.x }))
}

/** Lays the cloth out, and keeps the candles burning until it is told to stop. `isThere`: it lies there already. */
export function layCloth(canvas: HTMLCanvasElement, screen: Screen, places: AuctionPlaces, people: number, isThere: boolean): { leave: () => void; stop: () => void } {
  const { shape } = screen
  const size = pixelFor(screen)
  const { width, height } = fitToWindow(canvas, size)
  const u = screen.u / size
  const at = (value: number) => Math.round(value * u)
  const [x0, y0] = [at(places.cloth.x), at(places.cloth.y)]
  const w = at(places.cloth.x + places.cloth.w) - x0
  const h = at(places.cloth.y + places.cloth.h) - y0
  const hem = Math.max(4, at(shape === 'computer' ? 2.8 : 1.5))
  const candles = candlesFor(screen, places, people, u)
  const reach = Math.max(width, height) * (shape === 'upright' ? 0.52 : 0.46)

  const flat = document.createElement('canvas')
  Object.assign(flat, { width: w, height: h + hem })
  const pen = flat.getContext('2d')!
  const picture = pen.createImageData(w, h + hem)
  // What never changes: which pixels are gold, how bright the weave is, and how much light falls on it from the left, the right and the far edge.
  const count = w * h
  const isGold = new Uint8Array(count)
  const weave = new Float32Array(count)
  const light = [0, 1, 2].map(() => new Float32Array(count))
  const sideOf = ({ x }: Candle) => (x < x0 + w * 0.2 ? 0 : x > x0 + w * 0.8 ? 1 : 2)
  const many = [0, 1, 2].map((side) => candles.filter((candle) => sideOf(candle) === side).length || 1)
  const pattern = 26
  const around = (value: number) => (((value % pattern) + pattern) % pattern) - pattern / 2
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y)
      const [across, down] = [Math.abs(around(x - w / 2)), Math.abs(around(y - h / 2))]
      const away = across + down
      let bright = 0.4 + (mottle(Math.round(x * 1.4), Math.round(y * 1.4)) - 0.5) * 0.12 + (mottle(Math.round(x * 0.35 + 40), Math.round(y * 0.35)) - 0.5) * 0.16
      if (edge < 1) [isGold[i], bright] = [1, 0.3]
      else if (edge >= 3 && edge < 5) [isGold[i], bright] = [1, 0.62]
      else if (edge === 7) [isGold[i], bright] = [1, 0.42]
      else if (edge > 7) {
        if (away > 12 && away < 13.2) bright += 0.1
        else if (away < 3) bright += 0.17
        else if (away < 5 && away >= 4) bright -= 0.08
        else if (away < 8 && (across < 1 || down < 1)) bright += 0.08
      }
      weave[i] = bright
      for (const candle of candles) {
        const far = Math.hypot(x + x0 - candle.x, (y + y0 - candle.y) * 1.05) / reach
        if (far < 1) light[sideOf(candle)][i] += ((1 - far) ** 1.6 * candle.power) / many[sideOf(candle)]
      }
    }
  }

  const isStill = level() === 0 || isThere
  let begun: number | null = null
  let left: number | null = null
  const heard = new Set<number>()
  const cx = canvas.getContext('2d')!
  const stop = living(isThere || !level() ? 12 : 24, () => {
    const seconds = performance.now() / 1000
    const quick = speed()
    begun ??= seconds
    const gone = left === null ? null : (seconds - left) * quick
    const since = gone === null ? (isStill ? 99 : (seconds - begun) * quick) : Math.max(0, ROLLING - gone * 1.35)
    const rolled = 1 - (1 - Math.min(1, since / ROLLING)) ** 2
    const lit = (i: number) => (gone !== null ? Math.max(0, 1 - gone * 4 + i * 0.04) : Math.max(0, Math.min(1, (since - FIRST - i * APART) / KINDLING)))
    cx.clearRect(0, 0, width, height)
    candles.forEach((candle, i) => {
      const on = lit(i)
      if (!isStill && gone === null && on > 0 && !heard.has(i)) {
        heard.add(i)
        sound.kindling()
      }
      if (on > 0) glowAt(cx, candle, seconds, on)
    })
    candles.forEach((candle, i) => candleAt(cx, candle, seconds, lit(i)))

    const now = [0, 1, 2].map((side) => {
      const mine = candles.flatMap((candle, i) => (sideOf(candle) === side ? [lit(i)] : []))
      return (mine.reduce((sum, on) => sum + on, 0) / (mine.length || 1)) * (0.93 + 0.05 * Math.sin(seconds * (7 + side) + side * 2) + 0.035 * Math.sin(seconds * (12.3 + side) + side))
    })
    const { data } = picture
    for (let y = 0, i = 0, o = 0; y < h + hem; y++) {
      for (let x = 0; x < w; x++, o += 4) {
        let color = CLOTH[0]
        let isThere = true
        if (y < h) {
          const falls = light[0][i] * now[0] + light[1][i] * now[1] + light[2][i] * now[2]
          color = toneAt(isGold[i] ? GOLD : CLOTH, weave[i] * (0.5 + falls) + falls * 0.07 + (isGold[i] ? 1.2 / 7 : 0), x, y)
          i++
        } else {
          const down = y - h
          const fold = Math.sin(x * 0.42) * 0.5 + 0.5
          const isFringe = down >= hem - 4
          isThere = down < hem - (fold < 0.3 ? 1 : 0) && !(isFringe && x % 3 === 2)
          color = isFringe ? GOLD[down === hem - 4 ? 4 : fold > 0.5 ? 3 : 2] : CLOTH[down < 1 ? 0 : fold > 0.62 ? 3 : fold > 0.28 ? 2 : 1]
        }
        data[o] = color[0]
        data[o + 1] = color[1]
        data[o + 2] = color[2]
        data[o + 3] = isThere ? 255 : 0
      }
    }
    pen.putImageData(picture, 0, 0)
    if (rolled >= 1) return cx.drawImage(flat, x0, y0)
    const down = Math.round(h * rolled)
    if (down > 0) cx.drawImage(flat, 0, 0, w, down, x0, y0, w, down)
    const thick = Math.max(3, Math.round(11 * (1 - rolled) + 3))
    ROLL.forEach((color, i) => {
      cx.fillStyle = color
      cx.fillRect(x0 - 1, y0 + down - thick + Math.round((i * thick * 2) / ROLL.length), w + 2, Math.ceil((thick * 2) / ROLL.length))
    })
  })
  return { leave: () => void (left = performance.now() / 1000), stop }
}

const MAT = ['#04140e', '#08241a', '#0d3626', '#134a33', '#1c6444'].map(rgbOf)
const TRIM = { dark: rgbOf('#94601a'), light: rgbOf('#e0a83a') }
const mats = new Map<string, string>()
/** The green mat in front of you, as a picture for the stylesheet. */
export function matPicture(width: number, height: number): string {
  const key = `${width} ${height}`
  const known = mats.get(key)
  if (known) return known
  const picture = pixels(width, height, (x, y) => {
    const edge = Math.min(x, width - 1 - x, y, height - 1 - y)
    if (edge < 1) return MAT[0]
    if (edge < 3) return (x + y) % 4 < 3 ? TRIM.light : TRIM.dark
    if (edge === 4) return TRIM.dark
    const isLine = (x + y) % 10 === 0 || (x - y + 1000) % 10 === 0
    return toneAt(MAT, (2.05 + (mottle(Math.round(x * 1.5), Math.round(y * 1.5)) - 0.5) * 1.3 + (isLine ? 0.55 : 0)) / MAT.length, x, y)
  }).toDataURL()
  if (mats.size > 12) mats.clear()
  mats.set(key, picture)
  return picture
}
