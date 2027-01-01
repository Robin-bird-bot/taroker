import { level } from '../../feel/run'
import { living, mottle, painterFor, type Rgb } from '../../feel/texture'
import { between, GROUNDS, gust, type Mote } from './grounds'
import { drawBolt, jagged, type Path } from './pens'
import { drops, rainfall, storm, stormGround } from './storm'

/* Puts a Battlefield on the table: its ground under the cards, and a little of its air in front of them. */

/** Which part of the table it lies over: all of it, the other player's half, or yours. */
export type Part = 'all' | 'top' | 'low'
export interface Area {
  /** The whole table inside its frame, in pixels, also for a field that covers only half of it. */
  width: number
  height: number
  /** How large one of its squares is. */
  pixel: number
  part: Part
  /** How far down the two halves meet, from 0 to 1. */
  split: number
}

/** Pictures a second, for the ground and for the air. If a phone cannot keep up, lower these first, and then make the squares larger. */
const GROUND_RATE = 13
const AIR_RATE = 16
/** The edge in the middle of the table goes up and down by so many squares. */
const RAGGED_BY = 3
/** So many squares side by side are at the same height. */
const STEP = 4

interface Painter {
  /** Its colours may change from one picture to the next. */
  tones: readonly Rgb[]
  step?: (t: number, dt: number) => void
  light: (x: number, y: number, i: number, t: number) => number
  marks?: (cx: CanvasRenderingContext2D, t: number) => void
}
export function painterOf(id: string, width: number, height: number, onThunder: () => void = () => {}): Painter {
  const ground = GROUNDS[id]
  if (!ground) return stormGround(width, height, onThunder)
  const plan = ground.plan?.(width, height) ?? {}
  return {
    tones: ground.tones,
    light: (x, y, i, t) => ground.light(x, y, height, t, plan, i),
    marks: (cx, t) => ground.marks?.(cx, width, height, t),
  }
}
/** Its frame, its name, and what its name stands on. */
export const colorsOf = (id: string) => GROUNDS[id] ?? { line: '#5a6ca4', name: '#cfdcff', dark: '#0a0d18' }

/** How many squares of the whole table there are, and which rows of them this part has. */
function rowsOf({ width, height, pixel, part, split }: Area) {
  const [across, down] = [Math.max(1, Math.floor(width / pixel)), Math.max(2, Math.floor(height / pixel))]
  const half = Math.round(down * split)
  const from = part === 'low' ? half - RAGGED_BY : 0
  return { across, down, from, rows: (part === 'top' ? half + RAGGED_BY : down) - from }
}
/** Where the canvas of this part lies, in pixels from the top of the whole field. */
export function spanOf(area: Area): { top: number; height: number } {
  const { from, rows } = rowsOf(area)
  return { top: from * area.pixel, height: rows * area.pixel }
}

/** Paints the ground until it is told to stop. */
export function paintGround(canvas: HTMLCanvasElement, id: string, area: Area, onThunder?: () => void): () => void {
  const { across, down, from, rows } = rowsOf(area)
  Object.assign(canvas, { width: across, height: rows })
  const cx = canvas.getContext('2d')
  if (!cx) return () => {}
  const painter = painterOf(id, across, down, onThunder)
  const paint = painterFor(cx, across, rows, painter.tones)
  /** How much of each column is left out at the middle of the table. */
  let edge = RAGGED_BY
  const edges = Array.from({ length: Math.ceil(across / STEP) }, () => (edge = Math.max(0, Math.min(2 * RAGGED_BY, edge + Math.round((Math.random() - 0.5) * 4)))))
  let last = performance.now() / 1000
  return living(GROUND_RATE, () => {
    const t = performance.now() / 1000
    painter.step?.(t, Math.min(0.2, t - last))
    last = t
    paint((x, y, i) => painter.light(x, y + from, i + from * across, t))
    cx.save()
    cx.translate(0, -from)
    painter.marks?.(cx, t)
    cx.restore()
    cx.globalAlpha = 1
    if (area.part !== 'all') edges.forEach((out, i) => cx.clearRect(i * STEP, area.part === 'low' ? 0 : rows - out, STEP, out))
  })
}

/** Something lies there in its half: from and to, across, in pixels from the left edge of the field. */
export type Span = readonly [from: number, to: number]
/** A card that lightning has struck crackles for the rest of the round. Measured from the top left corner of the field's own part. */
export interface Charged {
  left: number
  top: number
  width: number
  height: number
}

/** A short crackle along the edge of a card, in squares of this size. */
export function arcRound({ left, top, width, height }: Charged, pixel: number): Path {
  const from = Math.random() * Math.PI * 2
  const on = (angle: number): [number, number] => {
    const [x, y] = [Math.cos(angle), Math.sin(angle)]
    const far = 1 / Math.max(Math.abs(x), Math.abs(y))
    return [(left + width / 2 + x * far * width * 0.54) / pixel, (top + height / 2 + y * far * height * 0.525) / pixel]
  }
  return jagged(on(from), on(from + 0.5 + Math.random() * 0.7), 4)
}

/** What floats in front of the cards, until it is told to stop. */
export function paintAir(canvas: HTMLCanvasElement, id: string, { width, height, pixel, part, split }: Area, { cards, charged }: { cards: () => Span[]; charged: () => Charged[] }): () => void {
  const tall = height * (part === 'all' ? 1 : part === 'top' ? split : 1 - split)
  const [across, down] = [Math.max(1, Math.ceil(width / pixel)), Math.max(1, Math.ceil(tall / pixel))]
  Object.assign(canvas, { width: across, height: down })
  const cx = canvas.getContext('2d')
  if (!cx) return () => {}
  const ground = GROUNDS[id]
  const seconds = () => performance.now() / 1000
  const begin = () => {
    cx.globalAlpha = 1
    cx.clearRect(0, 0, across, down)
  }
  if (!ground) {
    const falling = drops(Math.round(Math.min(70, (across * down) / 1200)))
    let arcs: { until: number; path: Path }[] = []
    return living(AIR_RATE, () => {
      const t = seconds()
      begin()
      rainfall(cx, across, down, t, falling, 0.42)
      for (const card of charged()) if (Math.random() < 0.14) arcs.push({ until: t + 0.13, path: arcRound(card, pixel) })
      arcs = arcs.filter(({ until }) => until > t)
      for (const { path } of arcs) drawBolt(cx, path, 0, 0.6)
    })
  }
  const { count, speed: [slow, fast], at, draw, edge } = ground.air
  const motes = Array.from({ length: count }, (): Mote => ({ x: Math.random(), y: Math.random(), z: Math.random(), speed: slow + Math.random() * (fast - slow) }))
  const heart = [across / 2, part === 'low' ? 0 : part === 'top' ? down : down * split] as const
  return living(AIR_RATE, () => {
    const t = seconds()
    begin()
    for (const mote of motes) {
      const [x, y] = at(mote, across, down, t, heart)
      draw(cx, Math.round(x), Math.round(y), mote, t)
      cx.globalAlpha = 1
    }
    if (!edge) return
    const taken = cards().map(([from, to]) => [from / pixel - 3, to / pixel + 3])
    edge(cx, across, down, t, (x) => taken.some(([from, to]) => x > from && x < to))
    cx.globalAlpha = 1
  })
}

/** Two banks of it close over its part of the table, and then it stays. `flash` lights it up. Gives a way to end it. */
export function paintArrival(canvas: HTMLCanvasElement, id: string, area: Area, { speed, onFrame }: { speed: number; onFrame?: (cx: CanvasRenderingContext2D, t: number, size: [number, number]) => void }): { stop: () => void; flash: (bright: number) => void } {
  const { across, down, from, rows } = rowsOf(area)
  Object.assign(canvas, { width: across, height: rows })
  const cx = canvas.getContext('2d', { willReadFrequently: true })
  const nothing = { stop: () => {}, flash: () => {} }
  if (!cx) return nothing
  const painter = painterOf(id, across, down)
  const dark = painter.tones
  const light = dark.map((_, i) => dark[Math.min(dark.length - 1, i + 2)])
  const tones = [...dark]
  const paint = painterFor(cx, across, rows, tones)
  const start = performance.now()
  let bright = 0
  let last = 0
  const stop = living(24, () => {
    const t = (performance.now() - start) / 1000
    painter.step?.(t, Math.min(0.2, t - last))
    last = t
    bright = Math.max(0, bright - 0.07)
    between(dark, light, Math.min(1, bright)).forEach((color, i) => void (tones[i] = color))
    const closed = 1 - (1 - Math.min(1, (t * speed) / 0.9)) ** 3
    paint((x, y, i) => painter.light(x, y + from, i + from * across, t * 1.6) * 1.12)
    cx.save()
    cx.translate(0, -from)
    painter.marks?.(cx, t)
    cx.restore()
    cx.globalAlpha = 1
    onFrame?.(cx, t, [across, rows])
    if (closed >= 1) return
    // Torn edges, drawn closer and closer together.
    const picture = cx.getImageData(0, 0, across, rows)
    for (let y = 0, i = 3; y < rows; y++) {
      for (let x = 0; x < across; x++, i += 4) {
        if (Math.abs(x - across / 2) / (across / 2) + (mottle(x * 1.6, y * 2.4) - 0.5) * 0.5 < 1 - closed * 1.32) picture.data[i] = 0
      }
    }
    cx.putImageData(picture, 0, 0)
  })
  return { stop, flash: (now) => void (bright = now) }
}

/** The wind blows over a Windy field for about a second. */
export const blow = () => void (gust.left = level() ? 1 : 0)
export { storm }
