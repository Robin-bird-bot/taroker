import { COLOR_NAMES, type Person } from '../../../../engine/people'
import { asset } from '../../../assets'
import { BANNER, hangBanner } from '../../../feel/dyes/banner'
import { dyeOf } from '../../../feel/dyes/dyes'
import { level } from '../../../feel/run'
import { living, mottle, painterFor, pixels, rgbOf, toneAt, type Rgb } from '../../../feel/texture'
import { COLORS } from '../../../table/people'
import type { Screen } from '../../../table/screen'
import { tonesOf } from '../../duelSky'
import { CHORD, NOTES, type VictoryPlaces } from './places'

/*
 * The hall at the end of a tournament: light in the winner's colour, steps of stone, banners that roll down with the notes
 * of the trumpets, and the trumpets themselves. Painted small and shown enlarged. From design/feel/warot-victory.js.
 */

const GOLD = ['#2a1204', '#5a300a', '#94601a', '#cf942c', '#f6c64a', '#ffe88a', '#fffbe0'].map(rgbOf)
const STONE = ['#07060a', '#121018', '#1d1a25', '#2b2735', '#3d384a', '#565066', '#77708a'].map(rgbOf)
const RATE = 16

/** The sword of somebody's card back, by itself. */
export const swordOf = (color: number, isSmall = false) => asset(`art/warot/swords/${COLOR_NAMES[color].toLowerCase()}${isSmall ? '-s' : ''}.png`)
const pictures = new Map<string, HTMLImageElement>()
function pictureOf(source: string, act: (picture: HTMLImageElement) => void) {
  let picture = pictures.get(source)
  if (!picture) {
    picture = new Image()
    picture.src = source
    pictures.set(source, picture)
  }
  const ready = picture
  if (ready.complete && ready.width > 0) act(ready)
  else ready.addEventListener('load', () => act(ready), { once: true })
}

/** One banner, lying flat: cloth, a hem of gold, the sword, and two points at the bottom. */
function bannerOf(width: number, height: number, color: number, onSword: () => void): HTMLCanvasElement {
  const own = tonesOf(COLORS[color]).map(rgbOf)
  const notch = Math.round(width * 0.3)
  const canvas = pixels(width, height, (x, y) => {
    const end = height - 1 - notch * (1 - Math.abs((2 * x) / (width - 1) - 1))
    const below = end - y
    if (below < 0) return null
    const edge = Math.min(x, width - 1 - x, below * 0.8, y + 3)
    if (below < 3) return toneAt(GOLD, x & 1 ? 0.75 : 0.35, x, y)
    if (edge < 1) return toneAt(own, 0.02, x, y)
    if (edge >= 2 && edge < 4) return toneAt(GOLD, 0.5 + 0.2 * Math.sin((x + y) * 0.7), x, y)
    const folds = 0.56 + 0.14 * Math.sin(x * 0.33 + y * 0.012) + 0.06 * Math.sin(x * 0.9) + (mottle(x * 1.7, y * 0.7) - 0.5) * 0.22 - (below < 10 ? 0.08 : 0)
    return toneAt(own, folds + (edge >= 5 && edge < 6 ? 0.3 : 0), x, y)
  })
  pictureOf(swordOf(color, height <= 158 || width <= 62), (sword) => {
    canvas.getContext('2d')!.drawImage(sword, Math.round((width - sword.width) / 2), Math.round((height - notch * 0.7 - sword.height) / 2) + 2)
    onSword()
  })
  return canvas
}

const LEAN = 0.42
/** A long straight trumpet that points up into the hall. `at` gives the place of a part of it, from the lips to the mouth. */
function trumpetOf(long: number, isRight: boolean) {
  const [cos, sin] = [Math.cos(LEAN), Math.sin(LEAN)]
  const flare = long * 0.12
  const [width, height] = [Math.ceil(long * cos + flare * 2), Math.ceil(long * sin + flare * 3)]
  const [left, low] = [flare * 0.6, height - flare * 1.2]
  const picture = pixels(width, height, (column, y) => {
    const x = isRight ? width - 1 - column : column
    const [dx, dy] = [x - left, y - low]
    const along = dx * cos - dy * sin
    const across = dx * sin + dy * cos
    if (along < 0 || along > long) return null
    const k = along / long
    const radius = Math.max(1.6, long * 0.014) + (k > 0.72 ? ((k - 0.72) / 0.28) ** 2.6 * flare : 0) + (Math.abs(k - 0.3) < 0.012 || Math.abs(k - 0.55) < 0.012 ? 1.6 : 0) + (k < 0.03 ? 1.2 : 0)
    if (Math.abs(across) > radius + 1) return null
    if (Math.abs(across) > radius || (k > 0.985 && Math.abs(across) > radius - 1)) return GOLD[0]
    return toneAt(GOLD, (5.7 - (across / radius + 0.55) ** 2 * 3.2) / GOLD.length, column, y)
  })
  const at = (k: number): [number, number] => {
    const x = left + long * k * cos
    return [isRight ? width - 1 - x : x, low - long * k * sin]
  }
  return { picture, width, height, at, toward: [isRight ? -cos : cos, -sin] }
}

/** The steps of stone with the carpet on them. They never change. */
function stepsOf(width: number, height: number, top: number, u: number, { shape }: Screen, color: number): HTMLCanvasElement {
  const own = tonesOf(COLORS[color]).map(rgbOf)
  const middle = width / 2
  const wide = (shape === 'computer' ? [27, 33] : shape === 'sideways' ? [20, 25] : [20, 23]).map((each) => each * u)
  const step = Math.round({ computer: 1.7, sideways: 1.1, upright: 1.5 }[shape] * u)
  const carpet = { computer: 9, sideways: 7, upright: 7.5 }[shape] * u
  return pixels(width, height, (x, y): Rgb | null => {
    if (y < top) return null
    const which = Math.min(2, Math.floor((y - top) / step))
    const away = Math.abs(x - middle)
    if (away > (wide[which] ?? width)) return null
    const isEdge = which < 2 ? (y - top) % step < 1 : y === top + step * 2
    const down = y - top - step * 2
    const rug = carpet * (1 + ((y - top) / height) * 0.8)
    if (away < rug) {
      if (away > rug - 3 && away <= rug - 1) return toneAt(GOLD, 0.55, x, y)
      return toneAt(own, (isEdge ? 0.8 : 0.5) + (mottle(x * 2, y * 2) - 0.5) * 0.2 - (which === 2 ? (down / height) * 0.6 : 0), x, y)
    }
    let bright = isEdge ? 0.8 : 0.42 - (0.12 * away) / width - (which === 2 ? Math.min(0.3, (down / height) * 1.1) : 0.06) + (mottle(x * 1.4, y * 2.1) - 0.5) * 0.26
    if (which === 2 && !isEdge) {
      // Flagstones, wider toward the front.
      const row = (from: number) => Math.floor(from / (5 + from * 0.05))
      const across = (x - middle) / (1 + down * 0.02) + row(down) * 13
      if (Math.floor(across / 22) !== Math.floor((across - 1) / 22) || row(down) !== row(down - 1)) bright -= 0.2
    }
    return toneAt(STONE, bright, x, y)
  })
}

/** How many steps all the way round the winner the light is worked out for. */
const RAYS = 720
const clamp = (value: number) => Math.max(0, Math.min(1, value))

/** Paints the hall into two canvases until it is told to stop. `time` is in seconds since the first note. Whoever has a special colour gets their own banners. */
export function paintHall([back, front]: [HTMLCanvasElement, HTMLCanvasElement], screen: Screen, places: VictoryPlaces, winner: Pick<Person, 'color' | 'special'>, time: () => number): () => void {
  const { color } = winner
  const isUpright = screen.shape === 'upright'
  const size = Math.max(2, Math.round(Math.max(window.innerWidth / (isUpright ? 200 : 420), window.innerHeight / (isUpright ? 430 : 262))))
  const [width, height] = [Math.ceil(window.innerWidth / size), Math.ceil(window.innerHeight / size)]
  for (const canvas of [back, front]) {
    Object.assign(canvas, { width, height })
    Object.assign(canvas.style, { width: `${width * size}px`, height: `${height * size}px` })
  }
  const u = screen.u / size
  const floor = Math.round(places.floor * u)
  const middle = width / 2
  const own = COLORS[color]
  front.getContext('2d')!.drawImage(stepsOf(width, height, floor, u, screen, color), 0, 0)

  /** Without effects it is painted only once, and once more when a picture has arrived. */
  let isDrawn = false
  const dye = level() ? dyeOf(winner) : undefined
  const moving = dye ? document.createElement('canvas') : undefined
  const stop = moving && hangBanner(moving, own, dye)
  const banners = places.banners.map(({ aside, width: wide, long, rolls, sways }) => {
    // Theirs keep their shape.
    const [w, h] = [Math.round(wide * u), Math.round(moving ? (wide * u * BANNER.tall) / BANNER.wide : long * u)]
    return { x: Math.round(middle + aside * u - w / 2), w, h, rolls, sways, flat: moving ?? bannerOf(w, h, color, () => isDrawn && !level() && draw()) }
  })
  const trumpets = places.trumpets.map(({ isRight, down, long, sways }) => ({ ...trumpetOf(long * u, isRight), isRight, y: Math.round(down * height), long: long * u, sways }))

  // Everything about the light that stays the same for a pixel: which ray it is in, and how far from the winner it is.
  const lit = floor + 2
  const count = width * lit
  const [ray, glow, far, near] = [new Uint16Array(count), new Float32Array(count), new Float32Array(count), new Float32Array(count)]
  const center = (places.floor - places.winner.tall / 2) * u
  for (let y = 0, i = 0; y < lit; y++) {
    for (let x = 0; x < width; x++, i++) {
      ray[i] = Math.floor(((Math.atan2(y - center, x - middle) / (Math.PI * 2) + 0.5) * RAYS) % RAYS)
      const away = Math.hypot(x - middle, y - center) / Math.min(width, height)
      glow[i] = Math.exp(-away * 2.6)
      far[i] = Math.exp(-away * 1.1)
      near[i] = 1 - away
    }
  }
  const rays = new Float32Array(RAYS)
  const cx = back.getContext('2d')!
  cx.imageSmoothingEnabled = false
  const light = painterFor(cx, width, lit, tonesOf(own).map(rgbOf))
  const motes = Array.from({ length: Math.round((width * height) / 1900) }, () => ({ x: Math.random() * width, y: Math.random() * height, speed: 0.1 + Math.random() * 0.3, sway: Math.random() * 6 }))
  const box = (paint: string, x: number, y: number, w: number, h: number) => {
    cx.fillStyle = paint
    cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  function drawBanner({ x, w, h, rolls, sways, flat }: (typeof banners)[number], now: number) {
    const since = now - rolls
    box('#2a1204', x - 5, 0, w + 10, 5)
    box('#cf942c', x - 4, 1, w + 8, 2)
    box('#ffe88a', x - 4, 1, w + 8, 1)
    if (since <= 0) {
      box('#120a08', x, 4, w, 7)
      box(own, x + 1, 5, w - 2, 4)
      return box('#0008', x + 1, 7, w - 2, 2)
    }
    const k = Math.min(1, since / 0.42)
    const long = Math.round(h * (1 - (1 - k) ** 2.4))
    const swing = 1 + 4 * Math.exp(-since * 1.8)
    box('#0005', x + 4, 4, w, long)
    for (let y = 0; y < long; y++) {
      const turn = now * 1.7 + sways + y * 0.045
      const out = Math.round(Math.sin(turn) * (y / h) ** 1.3 * (1.2 + w * 0.03) * swing)
      cx.drawImage(flat, 0, Math.floor((y * flat.height) / h), flat.width, 1, x + out, 3 + y, w, 1)
      const shade = -Math.cos(turn)
      if (shade > 0 && y < h - w * 0.3) box(`rgba(0,0,0,${((Math.round(shade * 5) / 5) * 0.24 * Math.min(1, (y / h) * 2.2)).toFixed(3)})`, x + out, 3 + y, w, 1)
    }
    if (k === 1) return
    box('#120a08', x - 1, long, w + 2, 8)
    box(own, x, long + 1, w, 4)
    box('#0008', x, long + 4, w, 3)
  }

  /** In from the sides, a kick on every note, rings from the mouth, and a small flag. */
  function drawTrumpet({ picture, width: w, height: h, at, toward, isRight, y, long, sways }: (typeof trumpets)[number], now: number, there: number, hit: number) {
    const x = Math.round((isRight ? width - w * there : -w * (1 - there)) - toward[0] * hit * 2.4)
    const top = Math.round(y - h + Math.sin(now * 2 + sways) + hit * 1.4)
    const [[ax, ay], [bx, by]] = [at(0.3), at(0.55)]
    const from = Math.min(ax, bx)
    const wide = Math.abs(bx - ax)
    const [first, last] = isRight ? [by, ay] : [ay, by]
    const tall = Math.round(long * 0.34)
    for (let i = 0; i < wide; i++) {
      const wave = Math.sin(now * 3 + i * 0.35 + sways)
      const edge = top + first + (i / wide) * (last - first) + 1
      const length = Math.round(tall - Math.abs(i / wide - 0.5) * tall * 0.3 + wave * 1.2)
      box(i < 1 || i >= wide - 1 ? '#cf942c' : own, x + from + i, edge, 1, length)
      if (wave <= 0.2 && i >= 1 && i < wide - 1) box('#0005', x + from + i, edge, 1, length)
      box('#ffe88a', x + from + i, edge + length, 1, 1)
    }
    cx.drawImage(picture, x, top)
    if (hit <= 0.05) return
    const [mouthX, mouthY] = at(1.02)
    const turn = Math.atan2(toward[1], toward[0])
    for (const out of [4, 9, 14]) {
      const radius = out + (1 - hit) * 12
      for (let a = -0.5; a <= 0.5; a += 1 / radius) {
        if (Math.trunc(a * 20) % 3) box('#fff6d8', x + mouthX + Math.cos(turn + a) * radius, top + mouthY + Math.sin(turn + a) * radius, 1, 1)
      }
    }
  }

  function draw() {
    isDrawn = true
    const now = time()
    const big = clamp((now - CHORD) * 3)
    const hit = Math.max(0, ...NOTES.map((note) => (now >= note ? 1 - (now - note) * 5 : 0)))
    const dawn = clamp((now + 0.6) * 2)
    for (let i = 0; i < RAYS; i++) {
      const angle = (i / RAYS - 0.5) * Math.PI * 2
      rays[i] = (0.05 + 0.13 * big) * Math.max(0, Math.sin(angle * 11 + now * 0.35) + 0.6 * Math.sin(angle * 23 - now * 0.22))
    }
    light((x, y, i) => dawn * (0.05 + 0.1 * hit * near[i] + (0.2 + 0.36 * big) * glow[i] + rays[ray[i]] * far[i] + (mottle(x * 0.9 + now * 6, y * 1.6) - 0.5) * 0.12))
    box('#05030a', 0, lit, width, height)
    for (const banner of [...banners].reverse()) drawBanner(banner, now)
    for (const mote of motes) {
      mote.y -= mote.speed * (1 + big)
      mote.sway += 0.05
      if (mote.y < 0) Object.assign(mote, { y: height, x: Math.random() * width })
      box(Math.sin(mote.sway * 3) > 0.2 ? '#ffd36a' : own, mote.x + Math.sin(mote.sway) * 3, mote.y, 1, 1)
    }
    const comes = clamp((now + 0.55) / 0.4)
    const goes = clamp((now - 6.2) / 0.5)
    const there = (1 - (1 - comes) ** 2) * (1 - goes * goes)
    if (there > 0) for (const trumpet of trumpets) drawTrumpet(trumpet, now, there, hit)
  }
  const stopHall = living(RATE, draw)
  return () => {
    stopHall()
    stop?.()
  }
}
