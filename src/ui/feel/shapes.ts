import { asset } from '../assets'
import { canvasSize, fitCanvas, pixel } from './canvas'
import { alive, begin, drop, lasting, level, move, nap, onStop, prop, speed } from './run'
import { shot } from './particles'
import { RAGGED } from './sky'
import type { Spot } from './stage'

/*
 * Things drawn by hand on a low-resolution canvas: lines, small pictures, lights. Every place and size here is in
 * the canvas's own pixels. `within` finds where something on the page is, in those.
 */

export type Pen = CanvasRenderingContext2D

/** A place in an element, by default its middle, and the element's size. */
export function within(element: Element, across = 0.5, down = 0.5) {
  const { left, top, width, height } = element.getBoundingClientRect()
  const p = pixel()
  return { x: (left + width * across) / p, y: (top + height * down) / p, w: width / p, h: height / p }
}
export const onCanvas = ([x, y]: Spot): Spot => [x / pixel(), y / pixel()]

/** Always the same number from 0 to 1 for the same `n`. */
export const noise = (n: number) => {
  const value = Math.sin(n * 127.1) * 43758.5
  return value - Math.floor(value)
}

export function dot(cx: Pen, x: number, y: number, wide: number, color: string) {
  const size = Math.max(1, Math.round(wide))
  cx.fillStyle = color
  cx.fillRect(Math.round(x - wide / 2), Math.round(y - wide / 2), size, size)
}
export function line(cx: Pen, x0: number, y0: number, x1: number, y1: number, wide: number, color: string, apart = 1) {
  const count = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / apart)
  for (let i = 0; i <= count; i++) dot(cx, x0 + ((x1 - x0) * i) / count, y0 + ((y1 - y0) * i) / count, wide, color)
}

/** Small pictures, one string for each row. */
export const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
export const FLOWER = ['..##.##..', '.#######.', '.###.###.', '..#...#..', '.###.###.', '.#######.', '..##.##..']
export const NOTES = [
  ['...##.', '...###', '...#.#', '...#..', '...#..', '.###..', '####..', '.##...'],
  ['..######', '..######', '..#....#', '..#....#', '..#....#', '.##...##', '###..###', '##...##.'],
]
export function sprite(cx: Pen, rows: string[], x: number, y: number, color: string, edge = '#0a0810', size = 1) {
  const left = Math.round(x - (rows[0].length * size) / 2)
  const top = Math.round(y - (rows.length * size) / 2)
  const each = (paint: (x: number, y: number) => void) =>
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') paint(left + i * size, top + j * size)
    })
  cx.fillStyle = edge
  each((a, b) => {
    cx.fillRect(a - 1, b, size + 2, size)
    cx.fillRect(a, b - 1, size, size + 2)
  })
  cx.fillStyle = color
  each((a, b) => cx.fillRect(a, b, size, size))
}

/** A soft light made of a few flat bands with ragged edges. */
const halos = new Map<string, HTMLCanvasElement>()
export function halo(cx: Pen, x: number, y: number, radius: number, color: string, bright: number) {
  // Making one takes a while, so a few sizes are kept and drawn a little smaller.
  const reach = Math.round(3 * 1.25 ** Math.ceil(Math.log(Math.max(6, radius) / 6) / Math.log(1.25))) * 2
  const key = reach + color
  let picture = halos.get(key)
  if (!picture) {
    if (halos.size > 90) halos.clear()
    picture = document.createElement('canvas')
    picture.width = picture.height = reach * 2
    const pen = picture.getContext('2d')!
    const bands = 6
    pen.fillStyle = color
    for (let j = -reach; j < reach; j += 2) {
      for (let i = -reach; i < reach; i += 2) {
        const far = Math.hypot(i, j) / reach
        if (far >= 1) continue
        const strong = (1 - far) ** 1.5 * bands
        const band = Math.floor(strong) + (strong % 1 > RAGGED[((i / 2) & 3) + (((j / 2) & 3) << 2)] ? 1 : 0)
        if (!band) continue
        pen.globalAlpha = band / bands
        pen.fillRect(reach + i, reach + j, 2, 2)
      }
    }
    halos.set(key, picture)
  }
  cx.globalAlpha = Math.max(0, Math.min(1, bright))
  cx.imageSmoothingEnabled = false
  const half = Math.round(radius / 2) * 2
  cx.drawImage(picture, Math.round(x / 2) * 2 - half, Math.round(y / 2) * 2 - half, half * 2, half * 2)
  cx.globalAlpha = 1
}

/** The larger pictures, by their file name, with their size in pixels. */
const PICTURES = { moon: [77, 77], crescent: [58, 41], lion: [68, 86], 'lion-lit': [68, 86], 'hand-open': [41, 74], 'hand-shut': [41, 74], crown: [58, 42] } as const
export type Picture = keyof typeof PICTURES
export const pictureSize = (name: Picture) => PICTURES[name]
export const pictureSource = (name: Picture) => asset(`art/effects/${name}.png`)
const loaded = new Map<Picture, HTMLImageElement>()
/** Fetches the pictures ahead of time, so that none pops in late. */
export function fetchPictures() {
  for (const name of Object.keys(PICTURES) as Picture[]) {
    if (loaded.has(name)) continue
    const image = new Image()
    image.src = pictureSource(name)
    loaded.set(name, image)
  }
}
export function picture(cx: Pen, name: Picture, x: number, y: number, size = 1, bright = 1) {
  const image = loaded.get(name)
  if (!image?.naturalWidth) return
  const [w, h] = PICTURES[name].map((each) => Math.round(each * size))
  cx.imageSmoothingEnabled = false
  cx.globalAlpha = bright
  cx.drawImage(image, Math.round(x - w / 2), Math.round(y - h / 2), w, h)
  cx.globalAlpha = 1
}

/**
 * Draws behind the cards of a show, on a canvas of its own, until the function it gives back is called.
 * `draw` gets the seconds since it began, at the chosen speed.
 */
export function behind(draw: (cx: Pen, seconds: number) => void): (isAtOnce?: boolean) => void {
  if (!level()) return () => {}
  fitCanvas()
  const canvas = prop('behind', document.body, 'canvas') as HTMLCanvasElement
  Object.assign(canvas, canvasSize())
  const cx = canvas.getContext('2d')!
  const since = performance.now()
  const going = alive()
  const frame = () => {
    if (!going() || !canvas.isConnected) return
    cx.clearRect(0, 0, canvas.width, canvas.height)
    draw(cx, ((performance.now() - since) * speed()) / 1000)
    requestAnimationFrame(frame)
  }
  frame()
  return (isAtOnce = false) => (isAtOnce ? drop(canvas) : begin(fadeOut(canvas, 240)))
}
/** Something fades away in steps and is gone. */
export async function fadeOut(element: HTMLElement, ms: number) {
  move(element, [{ opacity: 1 }, { opacity: 0 }], ms, { easing: 'steps(6)', fill: 'forwards' })
  await nap(ms)
  drop(element)
}

/** The whole table goes dark behind a show. Gives back a way to light it again. */
export function darken(isThere = false): () => void {
  const dark = prop(isThere ? 'scene' : 'scene comes')
  return () => begin(fadeOut(dark, 200))
}

// ---------- Weather ----------

/** Lightning from the sky to a spot. */
export function bolt(to: Spot) {
  fitCanvas()
  const [x1, y1] = onCanvas(to)
  const path = (x: number, y: number, toX: number, toY: number, ragged: number): Spot[] => {
    const count = Math.max(4, Math.ceil(Math.hypot(toX - x, toY - y) / 9))
    const between = Array.from({ length: count - 1 }, (_, i): Spot => {
      const k = (i + 1) / count
      return [x + (toX - x) * k + (Math.random() - 0.5) * ragged, y + (toY - y) * k + (Math.random() - 0.5) * 4]
    })
    return [[x, y], ...between, [toX, toY]]
  }
  const x0 = x1 + (canvasSize().width / 2 - x1) * 0.5 + 30
  let arms: [Spot[], number][] = []
  let last = -1
  shot(300, (cx, k) => {
    const step = Math.floor(k * 5)
    if (step !== last) {
      last = step
      const main = path(x0, -4, x1, y1, 22)
      const [a, b] = [main[Math.floor(main.length * 0.4)], main[Math.floor(main.length * 0.65)]]
      arms = [[main, 3], [path(...a, a[0] + 46, a[1] + 40, 14), 1], [path(...b, b[0] - 36, b[1] + 26, 12), 1]]
    }
    if (step === 2) return
    for (const [spots, wide] of arms) {
      for (const [extra, color] of [[3, 'rgb(253 0 62 / 50%)'], [1, '#f2b632'], [0, '#fffbe8']] as const) {
        for (let i = 1; i < spots.length; i++) line(cx, ...spots[i - 1], ...spots[i], wide + extra, color)
      }
    }
  })
  zap()
}
/** The whole screen lights up: one soft fade, never a blink. */
export function zap() {
  if (level() < 2) return
  const light = prop('zap')
  move(light, [{ opacity: 0.4 }, { opacity: 0 }], 300, { easing: 'steps(4)', fill: 'forwards' }).onfinish = () => drop(light)
}

/** A blade sweeps across the whole screen. */
export function slash(light: string, dark: string) {
  fitCanvas()
  const { width, height } = canvasSize()
  const [cx0, cy0, radius] = [width / 2, height * 1.15, height * 0.82]
  shot(430, (cx, k) => {
    const start = -2.75 + (1 - (1 - k) ** 3) * 2.5
    for (let i = 0; i < 150; i++) {
      const q = i / 150
      const angle = start - q * 1.05 * Math.min(1, k * 3)
      const thick = Math.sin(Math.PI * Math.min(1, q * 1.02)) * height * 0.05 * (1 - k * 0.75)
      for (let t = -thick; t <= thick; t += 1.4) dot(cx, cx0 + Math.cos(angle) * (radius + t) * 1.25, cy0 + Math.sin(angle) * (radius + t), 2, t > thick * 0.45 ? dark : light)
    }
  })
}

/** Something bright falls from one place to another with a tail behind it. */
export function comet(from: Spot, to: Spot, color: string, ms: number) {
  fitCanvas()
  const [[x0, y0], [x1, y1]] = [onCanvas(from), onCanvas(to)]
  shot(ms, (cx, k) => {
    for (let i = 0; i < 16; i++) {
      const q = Math.max(0, k * k - i * 0.022)
      dot(cx, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, i < 2 ? 5 : Math.max(1, 4 - i * 0.24), i < 2 ? '#fffbe8' : color)
    }
  })
}

/** Fire burns at a spot until the function it gives back is called. */
export function flame(burn: () => void): () => void {
  const going = alive()
  let on = true
  const again = () => {
    if (!on || !going()) return
    burn()
    setTimeout(again, lasting(55))
  }
  again()
  return () => void (on = false)
}
onStop(() => halos.clear())
