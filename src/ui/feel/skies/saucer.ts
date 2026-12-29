import { mix } from '../run'
import { dot, type Pen } from './pen'

/* The Invasion: the beam under the saucer, and the ground it searches. The saucer itself is a picture. */

/** Three layers of the beam: how wide, which colour, how strong. */
const LAYERS = [[1, '#1fa598', 0.5], [0.72, '#4fe0d0', 0.5], [0.4, '#c8fff8', 0.55]] as const
/** From (x, top), `narrow` to each side, down to `bottom`, where it is `broad` to each side. */
export function drawBeam(pen: Pen, x: number, top: number, narrow: number, bottom: number, broad: number, time: number, strength: number) {
  const tall = bottom - top
  for (let i = 0; i < tall; i++) {
    const down = i / tall
    for (const [wide, color, light] of LAYERS) {
      const half = Math.round(mix(narrow, broad, down) * wide)
      pen.globalAlpha = Math.min(1, strength * light * (1 - down * 0.55) * (0.82 + 0.18 * Math.sin(i * 0.33 - time * 9)))
      pen.fillStyle = color
      pen.fillRect(Math.round(x) - half, Math.round(top + i), half * 2, 1)
    }
  }
  // Three lines of light run up it.
  pen.globalAlpha = Math.min(1, strength * 0.7)
  pen.fillStyle = '#e8fffb'
  for (let i = 0; i < 3; i++) {
    const down = 1 - ((time * 0.6 + i / 3) % 1)
    const half = Math.round(mix(narrow, broad, down))
    pen.fillRect(Math.round(x) - half, Math.round(top + tall * down), half * 2, 1)
  }
  pen.globalAlpha = 1
}

/** A net of lines that runs away to the horizon. */
export function drawGround(pen: Pen, wide: number, high: number, time: number) {
  const horizon = high * 0.36
  const deep = high - horizon
  pen.fillStyle = '#0d4a47'
  for (let i = 0; i < 9; i++) dot(pen, 0, horizon + deep * ((i / 9 + time * 0.03) % 1) ** 2, wide, 1)
  for (let i = -9; i <= 9; i++) {
    for (let j = 0; j < deep; j++) dot(pen, wide / 2 + i * wide * (0.045 + 0.09 * (j / deep)), horizon + j)
  }
}
