import { alive, isSkipping, nap, onSkip, onStop, speed } from '../../feel/run'

/*
 * The canvas a spell is drawn on, over the whole screen, and the specks of light that fly about on it. One of its pixels is
 * several of the screen's. There is only ever one spell to be seen, so there is one canvas.
 */

/** Everything is drawn with this. Each of its pixels can still be halved, so that things glide. */
export let pen: CanvasRenderingContext2D
let canvas: HTMLCanvasElement | null = null
/** The size of the canvas, and how many pixels of the screen one of its pixels covers. */
export let WIDE = 0
export let HIGH = 0
export let SCALE = 1

/** Puts the canvas over everything, between the cards that fly below it and those above. */
export function openCanvas(parent: HTMLElement, scale: number) {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.className = 'spell-canvas px'
    pen = canvas.getContext('2d')!
  }
  const fine = window.devicePixelRatio || 1
  SCALE = Math.max(1, Math.floor(scale * fine) / fine)
  WIDE = Math.ceil(window.innerWidth / SCALE)
  HIGH = Math.ceil(window.innerHeight / SCALE)
  canvas.width = WIDE * 2
  canvas.height = HIGH * 2
  canvas.style.width = `${WIDE * SCALE}px`
  canvas.style.height = `${HIGH * SCALE}px`
  pen.setTransform(2, 0, 0, 2, 0, 0)
  pen.imageSmoothingEnabled = false
  specks = []
  parent.append(canvas)
}
export const closeCanvas = () => canvas?.remove()
onStop(closeCanvas)

export const px = (x: number, y: number, w = 1, h = 1) => pen.fillRect(Math.round(x), Math.round(y), w, h)
/** Where something on the page is on the canvas: its middle and its size. */
export const spot = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: (left + width / 2) / SCALE, y: (top + height / 2) / SCALE, w: width / SCALE, h: height / SCALE }
}

// ---------- Specks of light ----------

/** `a` is where they fly, give or take `w`, `v` how fast, `g` how they fall, `l` how long they last, `r` how far apart they begin, `s` their size, `k` how soon they slow down. */
export interface Dust {
  a?: number
  w?: number
  v?: number
  g?: number
  l?: number
  r?: number
  s?: number
  k?: number
  c: readonly string[]
}
interface Speck {
  x: number
  y: number
  vx: number
  vy: number
  fall: number
  age: number
  life: number
  colors: readonly string[]
  size: number
  drag: number
}
let specks: Speck[] = []
export function dust(x: number, y: number, n: number, o: Dust) {
  for (let i = 0; i < n; i++) {
    const a = o.a === undefined ? Math.random() * Math.PI * 2 : o.a + (Math.random() - 0.5) * (o.w ?? 1)
    const v = (o.v ?? 40) * (0.35 + Math.random())
    specks.push({
      x: x + (Math.random() - 0.5) * (o.r ?? 2), y: y + (Math.random() - 0.5) * (o.r ?? 2), vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      fall: o.g ?? 40, age: 0, life: (o.l ?? 0.6) * (0.5 + Math.random()), colors: o.c, size: o.s ?? (Math.random() < 0.35 ? 2 : 1), drag: o.k ?? 1.5,
    })
  }
}
function drawDust(dt: number) {
  for (const speck of specks) {
    speck.age += dt
    speck.vy += speck.fall * dt
    const slower = Math.exp(-speck.drag * dt)
    speck.vx *= slower
    speck.vy *= slower
    speck.x += speck.vx * dt
    speck.y += speck.vy * dt
    const q = speck.age / speck.life
    if (q >= 1) continue
    pen.fillStyle = speck.colors[Math.min(speck.colors.length - 1, Math.floor(q * speck.colors.length))]
    const size = q > 0.7 ? 1 : speck.size
    px(speck.x, speck.y, size, size)
  }
  specks = specks.filter(({ age, life }) => age < life)
}

// ---------- Time ----------

/** Draws one picture: how far it is from 0 to 1, how long the one before was ago in seconds, and the time. */
export type Draw = (q: number, dt: number, t: number) => void
/** Lets what is being drawn end now. */
let hurryUp: (() => void) | null = null
onStop(() => hurryUp?.())
onSkip(() => hurryUp?.())

/** Draws for so many milliseconds, a picture for every frame. When the player skips it is over at once, and when the show is stopped it throws. */
export async function step(ms: number, draw: Draw): Promise<void> {
  const going = alive()
  if (!isSkipping()) {
    await new Promise<void>((done) => {
      const start = performance.now()
      let last = start
      let next = 0
      const end = () => {
        cancelAnimationFrame(next)
        hurryUp = null
        done()
      }
      hurryUp = end
      const frame = (t: number) => {
        const dt = Math.min(0.05, Math.max(0, (t - last) / 1000))
        const k = Math.min(1, Math.max(0, ((t - start) * speed()) / ms))
        last = t
        pen.clearRect(0, 0, WIDE, HIGH)
        draw(k, dt, t)
        drawDust(dt)
        if (k < 1) next = requestAnimationFrame(frame)
        else end()
      }
      next = requestAnimationFrame(frame)
    })
  }
  // Throws if the show has been stopped.
  if (!going()) await nap(0)
}
