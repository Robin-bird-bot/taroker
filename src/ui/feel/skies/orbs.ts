import { settings } from '../../settings'
import { clamp, kept, newCanvas, ragged, type Pen } from './pen'

/*
 * The planets, drawn point by point from maps of 16 colours made from Wyatt's cards. There are two sets, and the player
 * chooses: balls that turn, with light from the upper left, or his flat pictures as they are. A set is only loaded once
 * something needs it.
 */

interface TurningMap {
  colors: number[]
  /** 160 x 80, two points in each byte. */
  map: string
}
interface StillMap {
  colors: number[]
  /** 160 x 160, and 72 x 72 for when it is drawn small. */
  large: string
  small?: string
  /** How many times as wide as its planet: the rings of Saturn. */
  size?: number
}
type Maps<T> = Record<string, T>
let turning: Maps<TurningMap> | null = null
let still: Maps<StillMap> | null = null
let loading: Promise<void> | null = null

export const areStill = () => settings().planets === 'still'
/** Loads the set of pictures that is needed now. Without it the planets are left out, and everything else is drawn. */
export function loadOrbs(): Promise<void> {
  if (areStill() ? still : turning) return Promise.resolve()
  loading ??= (async () => {
    try {
      if (areStill()) still = (await import('./maps/still.json')).default
      else turning = (await import('./maps/turning.json')).default
    } catch {
      // No connection. It is tried again the next time one is drawn.
    }
    loading = null
  })()
  return loading
}

/** Two points of a map are kept in each byte. */
function unpack(packed: string): Uint8Array {
  const bytes = atob(packed)
  const points = new Uint8Array(bytes.length * 2)
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes.charCodeAt(i)
    points[i * 2] = byte >> 4
    points[i * 2 + 1] = byte & 15
  }
  return points
}

// ---------- Turning ----------

/** How bright each step of light is, from the lit side to the dark one. */
const LIGHT = [1.16, 1, 0.76, 0.5, 0.27, 0.1]
interface Skin {
  points: Uint8Array
  /** The 16 colours for each step of light. */
  shades: number[][]
}
const skins = new Map<string, Skin>()
function skinOf(name: string, { colors, map }: TurningMap): Skin {
  let skin = skins.get(name)
  if (!skin) {
    const shade = (color: number, k: number) => {
      const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * k + (k < 0.6 ? 4 : 0)))
      return ((255 << 24) | (channel(0) << 16) | (channel(8) << 8) | channel(16)) >>> 0
    }
    skin = { points: unpack(map), shades: LIGHT.map((k) => colors.map((color) => shade(color, k))) }
    skins.set(name, skin)
  }
  return skin
}

/** Which point of the map each square of a ball shows, and how much light falls on it. This stays the same while it turns. */
interface Ball {
  size: number
  row: Uint8Array
  column: Int16Array
  light: Int8Array
  canvas: HTMLCanvasElement
  image: ImageData
}
const balls = new Map<string, Ball>()
function ballOf(R: number, tilt: number, lx: number, ly: number): Ball {
  const key = [R, tilt, lx, ly].join()
  let ball = balls.get(key)
  if (ball) return ball
  if (balls.size > 24) balls.clear()
  const size = R * 2 + 1
  const row = new Uint8Array(size * size)
  const column = new Int16Array(size * size)
  const light = new Int8Array(size * size).fill(-1)
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)]
  const lz = Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly))
  for (let y = -R, i = 0; y <= R; y++) {
    for (let x = -R; x <= R; x++, i++) {
      const [nx, ny] = [x / (R + 0.35), y / (R + 0.35)]
      const flat = nx * nx + ny * ny
      if (flat >= 1) continue
      const nz = Math.sqrt(1 - flat)
      row[i] = clamp(Math.trunc((Math.asin(clamp(ny * cos - nx * sin, -1, 1)) / Math.PI + 0.5) * 80), 0, 79)
      column[i] = Math.round((Math.atan2(nx * cos + ny * sin, nz) / Math.PI) * 80)
      const lit = nx * lx + ny * ly + nz * lz
      light[i] = clamp(Math.round((1 - lit) * 3.1 - 0.35 + (ragged(x, y) - 0.5) * 0.55), 0, 5)
    }
  }
  ball = { size, row, column, light, canvas: newCanvas(size, size), image: new ImageData(size, size) }
  balls.set(key, ball)
  return ball
}

interface OrbLook {
  tilt?: number
  /** Where the light comes from. */
  lx?: number
  ly?: number
  /** Steps darker. */
  dim?: number
  /** Only this part of it, from the top, 0 to 1. */
  cut?: [number, number] | null
}
/** A planet with its middle at (cx, cy). `turned` counts points of its map: 160 is once round. */
export function orb(pen: Pen, name: string, cx: number, cy: number, radius: number, turned: number, strength = 1, { tilt = 0, lx = -0.52, ly = -0.46, dim = 0, cut = null }: OrbLook = {}) {
  const R = Math.round(radius)
  if (R < 1) return
  const maps = areStill() ? still : turning
  if (!maps) return void loadOrbs()
  if (areStill()) return drawFlat(pen, name, cx, cy, R, strength, cut)
  const { points, shades } = skinOf(name, turning![name])
  const { size, row, column, light, canvas, image } = ballOf(R, tilt, lx, ly)
  const colors = new Uint32Array(image.data.buffer)
  const from = ((Math.round(turned) % 160) + 160) % 160
  for (let i = 0; i < colors.length; i++) {
    colors[i] = light[i] < 0 ? 0 : shades[clamp(light[i] + dim, 0, 5)][points[row[i] * 160 + ((column[i] + from + 160) % 160)]]
  }
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  drawCut(pen, canvas, Math.round(cx) - R, Math.round(cy) - R, size, strength, cut)
}

function drawCut(pen: Pen, canvas: HTMLCanvasElement, x: number, y: number, size: number, strength: number, cut: [number, number] | null) {
  const [from, to] = cut ?? [0, 1]
  const [top, tall] = [Math.trunc(from * size), Math.ceil((to - from) * size)]
  pen.globalAlpha = strength
  if (tall > 0) pen.drawImage(canvas, 0, top, size, tall, x, y + top, size, tall)
  pen.globalAlpha = 1
}

// ---------- Lying still ----------

const red = (color: number) => color >> 16
const green = (color: number) => (color >> 8) & 255
const blue = (color: number) => color & 255

const unpacked = new Map<string, Uint8Array>()
/** One of Wyatt's flat planets, `size` squares across. */
function flatPicture(name: string, { colors, large, small }: StillMap, size: number): HTMLCanvasElement {
  return kept(`flat ${name}`, size, size, (pen) => {
    const isRing = name === 'ring'
    const isSmall = !isRing && small !== undefined && size < 60
    const key = `${name} ${isSmall}`
    if (!unpacked.has(key)) unpacked.set(key, unpack(isSmall ? small : large))
    const points = unpacked.get(key)!
    const across = Math.round(Math.sqrt(points.length))
    const step = across / size
    const pointAt = (x: number, y: number) => points[Math.min(across - 1, Math.trunc(y)) * across + Math.min(across - 1, Math.trunc(x))]
    /** Drawn much smaller than it is: the colour closest to the middle of nine points. */
    const closest = (i: number, j: number) => {
      const near = Array.from({ length: 9 }, (_, t) => colors[pointAt((i + ((t % 3) + 0.5) / 3) * step, (j + (Math.trunc(t / 3) + 0.5) / 3) * step)])
      const [r, g, b] = [red, green, blue].map((channel) => near.reduce((sum, color) => sum + channel(color), 0) / 9)
      const far = colors.map((color) => (red(color) - r) ** 2 + (green(color) - g) ** 2 * 1.6 + (blue(color) - b) ** 2)
      return far.indexOf(Math.min(...far))
    }
    const image = pen.createImageData(size, size)
    for (let j = 0, at = 0; j < size; j++) {
      for (let i = 0; i < size; i++, at += 4) {
        if (!isRing && (i + 0.5 - size / 2) ** 2 + (j + 0.5 - size / 2) ** 2 >= (size / 2) ** 2) continue
        const point = step > 1.15 && !isRing ? closest(i, j) : pointAt((i + 0.5) * step, (j + 0.5) * step)
        // Between the rings there is nothing.
        if (isRing && !point) continue
        const color = colors[point]
        image.data.set([red(color), green(color), blue(color), 255], at)
      }
    }
    pen.putImageData(image, 0, 0)
  })
}
function drawFlat(pen: Pen, name: string, cx: number, cy: number, R: number, strength: number, cut: [number, number] | null) {
  const size = Math.max(2, Math.round(R * 2) + 1)
  drawCut(pen, flatPicture(name, still![name], size), Math.round(cx - size / 2), Math.round(cy - size / 2), size, strength, cut)
}
/** The rings of Saturn from the still set, round a planet of this radius. */
export function flatRing(pen: Pen, cx: number, cy: number, R: number) {
  if (!still) return
  const size = Math.round(R * 2 * still.ring.size!)
  pen.drawImage(flatPicture('ring', still.ring, size), Math.round(cx - size / 2), Math.round(cy - size / 2))
}
