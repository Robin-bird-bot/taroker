import { stage } from './stage'
import './feel.css'

/*
 * One low-resolution canvas over the whole screen, for everything drawn in loose pixels. It only runs while
 * something is on it.
 */

/** Draws one frame. `step` is 1 at 60 frames a second. Gives back false when it is done. */
export type Painter = (cx: CanvasRenderingContext2D, now: number, step: number) => boolean

let canvas: HTMLCanvasElement | null = null
let cx: CanvasRenderingContext2D | null = null
let running = false
const painters = new Set<Painter>()

/** How many screen pixels one of the canvas's pixels covers. */
let size = 3
export const pixel = () => size
export const canvasSize = () => ({ width: canvas?.width ?? 0, height: canvas?.height ?? 0 })

/** Makes the canvas fit the screen. Call it before working out where to draw. */
export function fitCanvas() {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.className = 'fx'
    canvas.setAttribute('aria-hidden', 'true')
    cx = canvas.getContext('2d')
  }
  if (!canvas.isConnected) document.body.append(canvas)
  const next = Math.max(2, Math.round(stage.u * 0.3))
  const width = Math.ceil(window.innerWidth / next)
  const height = Math.ceil(window.innerHeight / next)
  if (next === size && canvas.width === width && canvas.height === height) return
  size = next
  canvas.width = width
  canvas.height = height
  canvas.style.width = `${width * next}px`
  canvas.style.height = `${height * next}px`
}

export function paint(painter: Painter) {
  painters.add(painter)
  if (running) return
  running = true
  let last = performance.now()
  const frame = (now: number) => {
    const step = Math.min(3, (now - last) / 16.7)
    last = now
    if (!cx || !canvas) return
    cx.clearRect(0, 0, canvas.width, canvas.height)
    for (const each of painters) if (!each(cx, now, step)) painters.delete(each)
    if (painters.size > 0) requestAnimationFrame(frame)
    else {
      running = false
      cx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }
  requestAnimationFrame(frame)
}
