import type { Game } from '../../data'
import { asset } from '../assets'
import { volley } from '../door/worlds'
import { candleAt, glowAt, type Candle } from '../feel/flames'
import { grain, RAGGED } from '../feel/sky'
import { living, mottle } from '../feel/texture'
import decor from './decor.json'
import type { ShopPlaces } from './places'
import { packed, siege } from './siege'
import { FIRES, glowAbove, townAt } from './town'

/*
 * The shop's tent: cloth in stripes, an opening to the night, a long counter with a cover over its middle, and candles that
 * light it all. It is one small picture, its squares as large as those of whoever sells. Behind them are the tent, the night
 * and the counter, in front of them what stands on it. What everything is made of and how bright it is by itself is worked out
 * once, and the light of the candles on it nine times a second. From design/feel/shop-tent.js.
 */

type Pen = CanvasRenderingContext2D
/** What a pixel is made of, and the seven colours of each, darkest first. */
const MADE_OF = ['cloth', 'band', 'sky', 'wood', 'cover', 'trim', 'moon'] as const
const [CLOTH, BAND, SKY, WOOD, COVER, TRIM, MOON] = MADE_OF.keys()
const BRASS = ['#1a0c04', '#42240a', '#7a4a12', '#b47a1e', '#e6b03a', '#ffdb70', '#fff6c4']
const COLORS: Record<Game, Record<(typeof MADE_OF)[number], string[]>> = {
  warot: {
    cloth: ['#090306', '#1a070b', '#340d12', '#561518', '#841f1c', '#b8401f', '#ee8a3a'],
    band: ['#060205', '#10060a', '#1e0b10', '#341217', '#541d1c', '#84341f', '#c8682e'],
    sky: ['#0b0306', '#1f070b', '#40100f', '#6d1f15', '#aa3a1b', '#e46a2c', '#ffb65a'],
    wood: ['#0b0506', '#1c0c09', '#351a0e', '#572c15', '#83481f', '#b6702f', '#eaa652'],
    cover: ['#0e0306', '#26060d', '#480b16', '#741321', '#a6222c', '#d8503a', '#ffa066'],
    trim: BRASS,
    moon: ['#6a3420', '#a85a2c', '#d8883e', '#f0b45c', '#fbd588', '#fff0bc', '#fffbe6'],
  },
  taroker: {
    cloth: ['#06030d', '#10081f', '#1f0f3a', '#371b60', '#56308a', '#8a4c9c', '#e0906a'],
    band: ['#04020a', '#0a0616', '#140c29', '#241643', '#3c2461', '#683a74', '#b0645e'],
    sky: ['#03070f', '#06101f', '#0b1c36', '#123052', '#1f4a6e', '#346a84', '#5a929a'],
    wood: ['#0a0509', '#190c14', '#2e1722', '#4c2733', '#744048', '#a86a52', '#e6a468'],
    cover: ['#08030f', '#180a2e', '#2c1353', '#491f84', '#7038b8', '#a868d0', '#f0b0b0'],
    trim: BRASS,
    moon: ['#3c4a7a', '#6a7ab0', '#96a6d4', '#bccae8', '#dae4f6', '#f0f6ff', '#ffffff'],
  },
}
const EMBERS = ['#a32d18', '#ff7a22', '#ffb640', '#ffe07c']
/** Spots on the moon: where from its middle, and how large, in parts of it. */
const CRATERS = [[-0.34, -0.3, 0.24], [0.3, 0.12, 0.3], [-0.16, 0.4, 0.18], [0.42, -0.42, 0.14], [-0.56, 0.16, 0.13], [0.06, -0.62, 0.12]]
/** Other tents, with light in their entrances: how far from the middle, and how tall. */
const TENTS = [[-0.74, 20], [0.72, 24], [-0.5, 13], [0.5, 15]]

/** A light, and which of the three it flickers with. */
type Light = Candle & { flicker: 0 | 1 | 2 }
/** A little bell on the counter, cut out of the picture so that it can ring. In pixels of the screen. */
export interface Bell {
  left: number
  top: number
  width: number
  height: number
  pitch: number
  picture: HTMLCanvasElement
}

const pictures = new Map<string, Promise<HTMLImageElement>>()
/** A picture, ready to be painted. Each is fetched once. */
export function pictureOf(path: string): Promise<HTMLImageElement> {
  const known = pictures.get(path)
  if (known) return known
  const picture = new Image()
  picture.src = asset(path)
  const ready = picture.decode().then(() => picture)
  ready.catch(() => pictures.delete(path))
  pictures.set(path, ready)
  return ready
}

/** Everything in squares of the picture. */
function measure({ width, height, shape, pixel, counter, deep, keeper, shelves }: ShopPlaces) {
  const [isUpright, isSideways] = [shape === 'upright', shape === 'sideways']
  const [w, h] = [Math.ceil(width / pixel), Math.ceil(height / pixel)]
  const [middle, edge] = [keeper / pixel, Math.round(counter / pixel)]
  return {
    w, h, middle, edge, isUpright, isSideways,
    /** Where the top of the counter ends and its front begins. */
    front: edge + Math.round(deep / pixel),
    shelves: shelves / pixel,
    /** The opening: how wide half of it is at the bottom, and where it would end at the top. */
    half: isUpright ? w * 0.37 : 72,
    peak: isUpright ? -26 : -12,
    moon: { x: middle + (isUpright ? 16 : 14), y: edge - (isSideways ? 80 : 82), radius: isUpright ? 38 : isSideways ? 34 : 41 },
    /** How far the light of a candle reaches. */
    reach: isUpright ? 84 : isSideways ? 92 : 104,
  }
}
type Sizes = ReturnType<typeof measure>

function lightsFor({ w, middle, front, shelves, isUpright, isSideways }: Sizes) {
  const candles: Light[] = []
  const put = (x: number, y: number, tall: number, wide = 6, power = 0.95, flicker: Light['flicker'] = 0) => {
    if (x > -3 && x < w + 3) candles.push({ x: Math.round(x), y: Math.round(y), tall, wide, power, flicker, phase: x * 1.7 + tall, reach: isUpright ? 15 : 19 })
  }
  const left = middle - 83
  if (isUpright) {
    put(6, front - 4, 22, 7, 1, 0)
    put(15, front - 1, 13, 6, 0.5, 0)
    put(w - 7, front - 4, 19, 7, 1, 1)
    put(w - 16, front - 1, 11, 6, 0.5, 1)
  } else {
    put(Math.max(8, left - 2), front - 5, 25, 8, 1.1, 0)
    put(Math.max(18, left + 9), front - 1, 14, 7, 0.6, 0)
    if (left > 26) put(left - 17, front - 2, 17, 7, 0.7, 0)
    put(shelves + 5, front - 4, isSideways ? 15 : 19, 7, 1.05, 1)
    put(shelves + 14, front - 1, isSideways ? 9 : 12, 6, 0.5, 1)
    put(w - 8, front - 4, isSideways ? 16 : 22, 7, 1.1, 2)
    put(w - 18, front - 1, isSideways ? 10 : 13, 6, 0.55, 2)
    if (!isSideways || w - shelves > 190) put(shelves + (w - shelves) * 0.53, front - 2, isSideways ? 10 : 14, 7, 0.85, 1)
  }
  // One hangs high up, so that the cloth is never quite dark.
  const lantern = isUpright ? null : { x: Math.max(16, middle - (isSideways ? 50 : 70)), y: isSideways ? 3 : 19 }
  const hanging: Light[] = lantern ? [{ x: lantern.x, y: lantern.y + 25, tall: 0, wide: 0, power: 0.9, flicker: 0, phase: lantern.x, reach: 20 }] : []
  return { candles, lantern, hanging }
}

/** What stands on the counter: its name in the sheet, its middle and its foot. The farthest first. */
function thingsFor(game: Game, { w, middle, front, shelves, isUpright, isSideways }: Sizes) {
  type Name = keyof typeof decor
  const [deck, books]: Name[] = game === 'warot' ? ['deckw', 'booksw'] : ['deckt', 'bookst']
  if (isUpright) return [[deck, 26, front + 2], ['bell', w - 27, front + 1]] satisfies [Name, number, number][]
  const row: [Name, number][] = isSideways
    ? [[deck, 0.1], ['violet', 0.24], ['skull', 0.38], ['bell', 0.64], ['coins', 0.8]]
    : [[deck, 0.07], ['red', 0.22], ['violet', 0.3], ['skull', 0.43], ['jar', 0.66], ['coins', 0.8], ['glass', 0.93]]
  const things = row.map(([name, along]): [Name, number, number] => [name, Math.round(shelves + 18 + (w - shelves - 44) * along), front - (name === 'red' || name === 'jar' ? 5 : 2)])
  if (middle > 113) things.push([books, Math.round(middle - 119), front - 1])
  if (middle > 112) things.push(['skull', Math.round(middle - 110), front - 4])
  return [...things, ['bell', Math.round(middle + 70), front + 1] satisfies [Name, number, number]]
}

/** What each pixel is made of, how bright it is by itself, and how much of the three lights falls on it. */
function weave(game: Game, sizes: Sizes, candles: readonly Light[], hanging: readonly Light[]) {
  const { w, h, middle, edge, front, half, peak, moon, reach, isUpright } = sizes
  const all = w * h
  const made = new Uint8Array(all)
  const bright = new Float32Array(all)
  const lights = [new Float32Array(all), new Float32Array(all), new Float32Array(all)]
  const rough = (x: number, y: number) => mottle(x, y) - 0.5
  const opening = (y: number) => half * (0.2 + 0.8 * Math.sqrt(Math.max(0, (y - peak) / (edge - peak))))
  /** Half of how wide the cover over the counter is. */
  const cover = isUpright ? 76 : 84

  // Planks that run away from you, the cloth over the middle of them, and their front below.
  const counter = (x: number, y: number): [number, number] => {
    const far = Math.min(1, (y - edge) / (front - edge))
    const across = x - middle
    const inside = cover + far * 5 - Math.abs(across)
    if (inside > 0) {
      const hangs = y >= front + 4
      const fold = hangs ? Math.sin(across * 0.24 + rough(x * 0.4, 3) * 3) * 0.5 + 0.5 : 0
      let [what, light] = [COVER as number, hangs ? 0.34 + fold * 0.2 - (y - front) * 0.0016 + rough(x * 1.2, y * 1.6) * 0.1 : 0.5 + rough(x * 1.3, y * 2.4) * 0.16]
      if (inside < 1.6 || (inside > 3.2 && inside < 5)) [what, light] = [TRIM, hangs ? 0.5 + fold * 0.2 : 0.62]
      else if (y < edge + 2) [what, light] = [TRIM, 0.5]
      else if (inside > 5 && ((x + y * 2 + 999) % 18 < 1.1 || (x - y * 2 + 9999) % 18 < 1.1)) light -= 0.09
      else if (inside > 8 && inside < 9.4) light += 0.1
      if (y === front + 3 || y === front + 4) light -= 0.2
      return [what, y === front ? light + 0.16 : light]
    }
    if (y < front) {
      const plank = across * (1 + 0.35 * (1 - far)) + 999
      return [WOOD, 0.52 + rough(plank * 0.4, y * 2.2) * 0.3 - (plank % 17 < 1.1 ? 0.26 : 0) + (y < edge + 1 ? 0.2 : 0)]
    }
    if (y < front + 5) return [WOOD, y === front ? 0.95 : y > front + 3 ? 0.14 : 0.6 + rough(x * 0.5, y * 3) * 0.3]
    const panel = (x + 999) % 34
    const down = y - front - 5
    let light = 0.34 + rough(x * 0.5, y * 0.5) * 0.12 + rough(x * 1.8, y * 0.3) * 0.22 - (panel < 1.2 ? 0.24 : panel < 2.2 ? -0.1 : 0) - (y - front) * 0.0012
    if (down < 2) light -= 0.2
    if ((down > 7 && down < 9 && panel > 5 && panel < 30) || (down > 7 && ((panel >= 4.5 && panel < 6) || (panel > 29 && panel < 30.5)))) light -= 0.15
    return [WOOD, down === 9 && panel > 6 && panel < 29 ? light + 0.18 : light]
  }
  const night = (x: number, y: number): [number, number] => {
    const far = Math.hypot(x - moon.x, y - moon.y)
    if (far < moon.radius) {
      const light = 0.66 - (0.12 * ((x - moon.x) * 0.7 + (y - moon.y) * 0.8)) / moon.radius + rough(x * 1.7, y * 1.7) * 0.16
      const crater = CRATERS.reduce((sum, [left, top, size]) => {
        const within = Math.hypot(x - moon.x - left * moon.radius, y - moon.y - top * moon.radius) / (size * moon.radius)
        return within < 1 ? sum - (within > 0.8 ? -0.04 : 0.2) : sum
      }, 0)
      return [MOON, light + crater - (far > moon.radius - 1.4 ? 0.05 : 0)]
    }
    for (const [left, tall] of TENTS) {
      const away = Math.abs(x - middle - left * half)
      if (y > edge - tall && away < (y - edge + tall) * 0.6) return [CLOTH, 0.16 + (away < 1 ? 0.14 : 0) + (y > edge - 7 && away < 1.6 ? 0.55 : 0)]
    }
    if (y > edge - 9 - Math.abs(rough(x * 1.9 + 40, 31)) * 26) return [SKY, 0.05]
    const down = (y - peak) / (edge - peak)
    return [SKY, 0.14 + 0.42 * down ** 2 + rough(x * 1.2, y * 2) * 0.12 + Math.max(0, 1 - (far - moon.radius) / (moon.radius * 0.9)) ** 2 * 0.3]
  }
  /** Stripes that run up to one point, and a golden edge around the opening. */
  const cloth = (x: number, y: number, out: number): [number, number] => {
    const stripe = Math.atan2(x - middle, y + h * 0.3) / 0.1 + 100
    const isBand = Math.floor(stripe) % 2 === 0
    const along = stripe % 1
    const light = (isBand ? 0.42 : 0.4) + Math.sin(along * Math.PI) * 0.17 + rough(x * 0.9, y * 0.8) * 0.18 - (along < 0.07 ? 0.16 : 0)
    if (out < 0 || y <= peak || out >= 13) return [isBand ? BAND : CLOTH, light]
    if (out < 1.3) return [TRIM, 0.92]
    if (out < 3) return [isBand ? BAND : CLOTH, 0.1]
    if (out < 5) return [TRIM, 0.85 - out * 0.05]
    return [isBand ? BAND : CLOTH, light - (0.14 * (13 - out)) / 8]
  }
  const look = (x: number, y: number): [number, number] => {
    if (y >= edge) return counter(x, y)
    const out = Math.abs(x - middle) - opening(y) - rough(y * 3, 7) * 1.5
    if (out >= 0 || y <= peak) return cloth(x, y, out)
    return game === 'taroker' ? night(x, y) : [SKY, Math.min(0.9, 0.8 - (edge - y - 1) * 0.0044 + rough((x - middle) * 0.9 + 40, (edge - y - 1) * 0.9) * 0.14 + glowAbove(x - middle, edge - y - 1) * 0.8)]
  }
  const fold = isUpright ? 34 : 44
  const falls = (x: number, y: number, fromX: number, fromY: number, far: number) => {
    const near = 1 - Math.hypot(x - fromX, (y - fromY) * 1.1) / far
    return near > 0 ? near * Math.sqrt(near) : 0
  }
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      let [what, light] = look(x, y)
      // The cloth hangs down in bows along the top, with a golden hem.
      const along = ((x - middle + fold * 99.5) % fold) / fold
      const hem = (isUpright ? 9 : 13) * Math.sin(along * Math.PI) ** 0.75 + (isUpright ? 3 : 4)
      if (y < hem) {
        what = y > hem - 2.2 ? TRIM : COVER
        light = y < 1 ? 0.1 : what === TRIM ? 0.55 : 0.34 + 0.2 * Math.sin((y / hem) * 9 + Math.abs(along - 0.5) * 6) + rough(x, y * 2) * 0.1
      } else if (y < hem + 2) light -= 0.16
      made[i] = what
      bright[i] = light
      for (const candle of candles) lights[candle.flicker][i] += falls(x, y, candle.x, candle.y - candle.tall - 3, reach * (0.6 + 0.4 * candle.power)) * candle.power * 0.72
      for (const lamp of hanging) lights[lamp.flicker][i] += falls(x, y, lamp.x, lamp.y - 3, reach * 0.95) * lamp.power * 0.8
      if (game === 'warot' && what !== SKY && y < edge) lights[2][i] += (falls(x, y, middle - half, edge - 22, 52) + falls(x, y, middle + half, edge - 22, 52)) * 0.5
      if (y > edge - 4) lights[1][i] += falls(x, y, middle, edge + 6, reach * 0.95) * 0.5
    }
  }
  return { made, bright, lights, opening }
}

/** Puts up the tent, and keeps it alive until it is told to stop. `onBells`: the bells can be rung from now on. */
export function pitchTent(back: HTMLCanvasElement, front: HTMLCanvasElement, game: Game, places: ShopPlaces, onBells: (bells: Bell[]) => void): () => void {
  const sizes = measure(places)
  const { w, h, middle, edge, half, moon, isUpright } = sizes
  const { candles, lantern, hanging } = lightsFor(sizes)
  const { made, bright, lights, opening } = weave(game, sizes, candles, hanging)
  for (const canvas of [back, front]) {
    Object.assign(canvas, { width: w, height: h })
    Object.assign(canvas.style, { width: `${w * places.pixel}px`, height: `${h * places.pixel}px` })
  }
  const [behind, before] = [back.getContext('2d')!, front.getContext('2d')!]
  const picture = behind.createImageData(w, h)
  const colors = new Uint32Array(picture.data.buffer)
  const tones = MADE_OF.map((name) => COLORS[game][name].map(packed))
  const ragged = RAGGED.map((step) => step - 0.5)
  const step = (value: number, x: number, y: number) => Math.max(0, Math.min(6, Math.floor(value * 7 + ragged[(y & 3) * 4 + (x & 3)])))
  const began = performance.now()
  const seconds = () => (performance.now() - began) / 1000
  let sheet: HTMLImageElement | null = null
  const onSheet = (cx: Pen, name: keyof typeof decor, x: number, y: number) => {
    const [from, wide, tall] = decor[name]
    cx.drawImage(sheet!, from, 0, wide, tall, x, y, wide, tall)
  }

  // ---------- The night outside ----------
  const open: number[] = []
  const town = new Int8Array(w * h).fill(-1)
  if (game === 'warot') {
    for (let i = 0; i < made.length; i++) {
      if (made[i] !== SKY) continue
      open.push(i)
      town[i] = townAt((i % w) - middle, edge - Math.floor(i / w) - 1) ?? -1
    }
  }
  const embers = EMBERS.map(packed)
  const ember = (somewhere = false) => ({
    x: middle + (Math.random() - 0.5) * half * 2, y: somewhere ? Math.random() * edge : edge - 6 - Math.random() * 30, speed: edge * (0.06 + Math.random() * 0.2),
    sway: Math.random() * 6.3, wide: 2 + Math.random() * 6, luck: Math.random(), life: edge * (0.35 + Math.random() * 0.65), isLarge: Math.random() < 0.16,
  })
  const rising = game === 'warot' ? Array.from({ length: isUpright ? 46 : 72 }, () => ember(true)) : []
  const stars = game === 'warot' ? [] : Array.from({ length: isUpright ? 40 : 54 }, (_, i) => ({ x: Math.floor(middle + (grain(i, 1) - 0.5) * half * 1.9), y: Math.floor(grain(i, 2) * (edge - 16)), phase: grain(i, 3) * 6 }))
    .filter(({ x, y }) => Math.hypot(x - moon.x, y - moon.y) > moon.radius + 2 && made[y * w + x] === SKY)
  const dot = (x: number, y: number, color: number) => {
    const [left, top] = [Math.trunc(x), Math.trunc(y)]
    if (left < 0 || top < 0 || left >= w || top >= edge) return
    if (made[top * w + left] === SKY) colors[top * w + left] = color
  }
  function burn(t: number, passed: number) {
    const sky = tones[SKY]
    for (const i of open) {
      const [x, y] = [i % w, Math.floor(i / w)]
      const color = town[i]
      if (color >= 0) {
        // The windows flicker.
        colors[i] = sky[color > 4 && Math.sin(t * 5 + i * 0.7) + Math.sin(t * 8.3 + i) > 1.3 ? color - 1 : color]
        continue
      }
      const smoke = Math.max(0, mottle(x * 1.5 - t * 2.2, y * 1.5 + t * 7) - 0.46) * 1.3
      colors[i] = sky[step(bright[i] - smoke * (0.45 + (y / edge) * 0.4) + 0.03 * Math.sin(t * 3 + x * 0.05), x, y)]
    }
    FIRES.forEach(([across, up, size], nth) => {
      const phase = nth * 2.7
      for (let d = -size; d <= size; d++) {
        const tall = size * 2 * (1 - Math.abs(d) / size) ** 0.8 * (0.55 + 0.5 * Math.sin(t * 6 + d * 1.1 + phase) * Math.sin(t * 9.3 + d * 0.6 + phase * 2) + 0.35 * grain(d + phase, Math.floor(t * 9)))
        for (let j = -2; j < tall; j++) {
          const high = (j + 2) / (tall + 2)
          dot(middle + across + d + Math.sin(t * 4 + j * 0.5 + phase) * high * 1.6, edge - up - j, embers[high < 0.3 ? 3 : high < 0.55 ? 2 : high < 0.8 ? 1 : 0])
        }
      }
    })
    siege(dot, middle, edge, t)
    for (const [i, each] of rising.entries()) {
      each.y -= each.speed * passed
      each.sway += passed * 1.7
      each.life -= each.speed * passed
      if (each.y < 0 || each.life < 0) rising[i] = ember()
      if (Math.sin(each.sway * 5 + each.luck * 20) < -0.75) continue
      const heat = each.life / (edge * 0.5)
      const color = embers[heat > 0.8 ? 3 : heat > 0.5 ? 2 : heat > 0.28 ? 1 : 0]
      const x = each.x + Math.sin(each.sway) * each.wide
      for (const [right, down] of each.isLarge ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) dot(x + right, each.y + down, color)
    }
  }
  function arrows(t: number) {
    behind.save()
    behind.beginPath()
    for (let y = 0; y <= edge - 34; y += 6) behind.lineTo(middle - opening(y) + 1, y)
    for (let y = edge - 34; y >= 0; y -= 6) behind.lineTo(middle + opening(y) - 1, y)
    behind.clip()
    behind.translate(Math.round(middle - half), 0)
    volley(behind, Math.round(half * 2), edge - 30, places.shape, t + 5, 11)
    behind.restore()
  }

  // ---------- Nine times a second ----------
  let [lastBack, lastFront] = [0, 0]
  function paintBack() {
    const t = seconds()
    const passed = Math.min(0.1, t - lastBack)
    lastBack = t
    const [a, b, c] = [0, 2.4, 4.1].map((phase) => 0.86 + 0.09 * Math.sin(t * 8 + phase) + 0.07 * Math.sin(t * 13.7 + phase * 2) + 0.05 * Math.sin(t * 21 + phase))
    const [first, second, third] = lights
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const what = made[i]
        const light = first[i] * a + second[i] * b + third[i] * c
        const own = bright[i]
        const value = (what === MOON ? own : what === SKY ? own + light * 0.03 : own * (0.3 + light * 1.25) + light * 0.07) * 7 + ragged[(y & 3) * 4 + (x & 3)]
        colors[i] = tones[what][value < 0 ? 0 : value > 6.99 ? 6 : Math.trunc(value)]
      }
    }
    if (game === 'warot') burn(t, passed)
    behind.putImageData(picture, 0, 0)
    if (game === 'warot') arrows(t)
    behind.fillStyle = '#e0f0ff'
    for (const { x, y, phase } of stars) {
      behind.globalAlpha = 0.4 + 0.5 * Math.sin(t * 1.6 + phase) ** 2
      behind.fillRect(x, y, 1, 1)
    }
    behind.globalAlpha = 1
    if (!lantern || !sheet) return
    const x = Math.round(lantern.x)
    behind.fillStyle = '#07040a'
    behind.fillRect(x, 0, 1, lantern.y + 2)
    behind.fillStyle = '#6d4a1c'
    for (let y = 0; y < lantern.y + 2; y += 2) behind.fillRect(x - 1, y, 1, 1)
    onSheet(behind, 'lantern', Math.round(lantern.x - decor.lantern[1] / 2 + Math.round(Math.sin(t * 0.9) * 1.4)), lantern.y)
  }

  const standing = document.createElement('canvas')
  Object.assign(standing, { width: w, height: h })
  /** What stands on the counter, lit once by what shines on it. */
  function layOut() {
    const cx = standing.getContext('2d')!
    const bells: [number, number, number, number][] = []
    for (const [name, x, foot] of thingsFor(game, sizes)) {
      const [, wide, tall] = decor[name]
      const [left, top] = [x - (wide >> 1), foot - tall]
      cx.globalAlpha = 0.45
      cx.fillStyle = '#000'
      cx.fillRect(left + 1, foot - 1, wide - 1, 2)
      cx.fillRect(left + 4, foot + 1, wide - 7, 1)
      cx.globalAlpha = 1
      onSheet(cx, name, left, top)
      if (name === 'bell') bells.push([left, top, wide, tall])
      const [x0, y0] = [Math.max(0, left), Math.max(0, top)]
      const [x1, y1] = [Math.min(w, left + wide), Math.min(h, top + tall)]
      if (x1 <= x0 || y1 <= y0) continue
      const part = cx.getImageData(x0, y0, x1 - x0, y1 - y0)
      for (let y = y0, i = 0; y < y1; y++) {
        for (let px = x0; px < x1; px++, i += 4) {
          if (!part.data[i + 3]) continue
          const at = y * w + px
          const light = Math.min(1.08, 0.42 + (lights[0][at] + lights[1][at] + lights[2][at]) * 0.62)
          const share = Math.floor(light * 6 + RAGGED[((y - y0) & 3) * 4 + ((px - x0) & 3)]) / 6
          part.data[i] *= share
          part.data[i + 1] *= share * 0.96
          part.data[i + 2] *= share * 0.9
        }
      }
      cx.putImageData(part, x0, y0)
    }
    onBells(bells.map(([left, top, width, height], i) => {
      const own = Object.assign(document.createElement('canvas'), { width, height })
      own.getContext('2d')!.drawImage(standing, left, top, width, height, 0, 0, width, height)
      cx.clearRect(left, top, width, height - 1)
      const size = places.pixel
      return { left: left * size, top: top * size, width: width * size, height: height * size, pitch: i ? 1568 : 1976, picture: own }
    }))
  }
  let loose: { x: number; y: number; speed: number; life: number; phase: number; drift: number }[] = []
  function paintFront() {
    const t = seconds()
    const passed = Math.min(0.1, t - lastFront)
    lastFront = t
    before.clearRect(0, 0, w, h)
    for (const lamp of hanging) glowAt(before, { ...lamp, reach: 20 }, t, 0.8)
    before.drawImage(standing, 0, 0)
    for (const candle of candles) glowAt(before, candle, t, 0.55 + candle.power * 0.4)
    for (const candle of candles) {
      const { x, y, wide } = candle
      const plate = (color: string, top: number, more: number, high: number) => {
        before.fillStyle = color
        before.fillRect(x - (wide >> 1) - 1, top, wide + more, high)
      }
      before.globalAlpha = 0.4
      plate('#000', y - 1, 3, 2)
      before.globalAlpha = 1
      candleAt(before, candle, t, 1)
      plate('#dcc594', y - 2, 2, 2)
      plate('#a07f56', y - 1, 2, 1)
    }
    if (game === 'warot' && loose.length < 34 && Math.random() < 0.5) {
      const side = Math.random() < 0.5 ? -1 : 1
      loose.push({ x: middle + side * half * (0.7 + Math.random() * 0.5), y: edge - 4 - Math.random() * 40, speed: 9 + Math.random() * 16, life: 1.5, phase: Math.random() * 6, drift: (Math.random() - 0.35) * 9 })
    }
    if (loose.length < 14 && Math.random() < 0.2 && candles.length > 0) {
      const { x, y, tall } = candles[Math.floor(Math.random() * candles.length)]
      loose.push({ x, y: y - tall - 6, speed: 3 + Math.random() * 5, life: 1, phase: Math.random() * 6, drift: 0 })
    }
    for (const spark of loose) {
      spark.life -= passed * 0.3
      spark.y -= spark.speed * passed
      spark.x += (Math.sin(t * 2 + spark.phase) * 4 + spark.drift) * passed
      before.globalAlpha = Math.max(0, Math.min(1, spark.life * 1.4))
      before.fillStyle = spark.life > 0.6 ? '#ffe07c' : spark.life > 0.35 ? '#ffb640' : '#ff7a22'
      before.fillRect(Math.trunc(spark.x), Math.trunc(spark.y), 1, 1)
    }
    before.globalAlpha = 1
    loose = loose.filter(({ life }) => life > 0)
  }

  const stops = [living(9, paintBack)]
  let isGone = false
  pictureOf('art/shop/decor.png').then((picture) => {
    if (isGone) return
    sheet = picture
    layOut()
    paintBack()
    stops.push(living(9, paintFront))
  }, () => {})
  return () => {
    isGone = true
    for (const stop of stops) stop()
  }
}
