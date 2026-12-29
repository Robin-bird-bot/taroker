import { level } from '../run'

/** How fast time goes for a picture that keeps moving when effects are calm. */
const CALM = 0.4
/** Between two pictures of a background, in milliseconds: about 12 a second. */
export const SLOW_FRAMES = 82

/** Draws again and again until the answer is called. `time` counts the seconds it has been seen. Nothing happens while the page is hidden. */
export function keepDrawing(every: number, draw: (time: number) => void): () => void {
  let last: number | null = null
  let time = 0
  const step = (now: number) => {
    frame = requestAnimationFrame(step)
    if (last !== null && now - last < every) return
    // After a pause it goes on from where it was.
    time += (Math.min(now - (last ?? now), 400) / 1000) * (level() === 1 ? CALM : 1)
    last = now
    draw(time)
  }
  let frame = requestAnimationFrame(step)
  return () => cancelAnimationFrame(frame)
}
