import { newCanvas, noise, ragged, type Pen } from './pen'

/* The Black Hole, drawn point by point. What never changes about each point is worked out once for a place and a size. */

/** From nothing to white hot. */
const FIRE = [[0, 0, 0], [26, 6, 2], [74, 18, 4], [154, 44, 8], [224, 96, 15], [255, 154, 42], [255, 208, 112], [255, 246, 220]].map(([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0)
const BLACK = 0xff000000
/** How the bright disc in front of the hole lies. */
const LEANS = -0.58
const [COS, SIN] = [Math.cos(LEANS), Math.sin(LEANS)]
/** The light that is bent round the hole begins here, in times its radius. */
const EDGE = 1.09

export interface Hole {
  R: number
  wide: number
  high: number
  isInside: Uint8Array
  /** The way round the hole, once round is 768. */
  round: Uint8Array
  /** How fast the light turns here: faster further in. */
  speed: Float32Array
  /** Which row of the noise it reads. */
  row: Uint8Array
  /** Light that is always there, and light that flickers with the noise. */
  steady: Float32Array
  swirl: Float32Array
  /** The disc in front, and where in it a point lies. */
  disc: Float32Array
  along: Float32Array
  across: Float32Array
  canvas: HTMLCanvasElement
  image: ImageData
}

export function makeHole(wide: number, high: number, cx: number, cy: number, R: number): Hole {
  const size = wide * high
  const floats = () => new Float32Array(size)
  const hole: Hole = {
    R, wide, high, isInside: new Uint8Array(size), round: new Uint8Array(size), speed: floats(), row: new Uint8Array(size),
    steady: floats(), swirl: floats(), disc: floats(), along: floats(), across: floats(),
    canvas: newCanvas(wide, high), image: new ImageData(wide, high),
  }
  for (let y = 0, i = 0; y < high; y++) {
    for (let x = 0; x < wide; x++, i++) {
      const [dx, dy] = [(x - cx) / R, (y - cy) / R]
      const r = Math.hypot(dx, dy)
      const u = dx * COS + dy * SIN
      const v = dy * COS - dx * SIN
      const isInside = r < EDGE
      hole.isInside[i] = isInside ? 1 : 0
      hole.round[i] = ((Math.atan2(dy, dx) / 6.2832 + 1) * 768) & 255
      hole.row[i] = (r * 17) & 63
      hole.speed[i] = 0.55 / Math.max(r, 0.9) ** 1.4
      // A thin ring inside the edge, and outside it two rings that melt into the glow.
      if (isInside) hole.steady[i] = Math.abs(r - 0.93) < 0.028 ? 0.42 : 0
      else {
        hole.steady[i] = 0.62 * Math.exp(-(((r - 1.2) / 0.1) ** 2)) + 0.3 * Math.exp(-(((r - 1.34) / 0.2) ** 2))
        hole.swirl[i] = 0.86 * Math.exp(-(r - 1.15) / 0.66)
      }
      const thick = 0.085 + 0.075 * Math.exp(-Math.abs(u) * 0.8)
      hole.disc[i] = 1.35 * Math.exp(-((v / thick) ** 2)) * Math.exp(-Math.max(0, Math.abs(u) - 0.8) / 3.4)
      hole.along[i] = u * 26
      hole.across[i] = v * R
    }
  }
  return hole
}

/**
 * The light turns faster further in, so it winds itself into rings. Left alone it would wind for ever, until nothing but
 * grains were left. So there are two of them, each wound from this many seconds on for this long, and one fades in while
 * the other starts again.
 */
const [WOUND, WINDS_FOR] = [26, 30]

/** `strength` above 1 makes it blaze. Points without light are left empty, except inside the hole. */
export function drawHole(pen: Pen, hole: Hole, time: number, strength = 1) {
  const colors = new Uint32Array(hole.image.data.buffer)
  const [now, other] = [(time / WINDS_FOR) % 1, (time / WINDS_FOR + 0.5) % 1]
  const weight = 1 - Math.abs(2 * now - 1)
  const [turned, turnedToo] = [now, other].map((k) => (WOUND + k * WINDS_FOR) * 42)
  for (let y = 0, i = 0; y < hole.high; y++) {
    for (let x = 0; x < hole.wide; x++, i++) {
      const isInside = hole.isInside[i] === 1
      let light = hole.steady[i]
      if (hole.swirl[i] > 0.01) {
        const one = noise((hole.round[i] - turned * hole.speed[i]) & 255, hole.row[i])
        const two = noise((hole.round[i] - turnedToo * hole.speed[i]) & 255, hole.row[i])
        light += hole.swirl[i] * (0.12 + one * weight + two * (1 - weight))
      }
      if (hole.disc[i] > 0.02) {
        light = Math.max(light, Math.min(1.7, hole.disc[i]) * (0.72 + 0.5 * noise((hole.along[i] - time * 30) & 255, hole.across[i] & 63)))
      }
      const step = Math.min(7, Math.trunc(light * strength * 7 + ragged(x, y) * 0.8 - 0.12))
      colors[i] = step > 0 ? FIRE[step] : isInside ? BLACK : 0
    }
  }
  hole.canvas.getContext('2d')!.putImageData(hole.image, 0, 0)
  pen.drawImage(hole.canvas, 0, 0)
}
