import { mix } from '../../feel/run'
import { noise, type Pen } from '../../feel/shapes'
import { mottle, rgbOf, toneAt, type Rgb } from '../../feel/texture'
import { between } from './grounds'
import { box, stroke } from './pens'

/*
 * The Storm: clouds seen from above that turn slowly round an eye, rain, and lightning that runs inside them. From
 * design/feel/warot-storm.js.
 */

/** What a strike does to the weather on the table: how bright it still is from the last flash, and how hard the wind blows. */
export const storm = { flash: 0, wind: 0 }

const FLOOR = ['#070910', '#0b0e19', '#111524', '#181e31', '#212940', '#2d3853'].map(rgbOf)
const LIT = ['#141a34', '#1f2850', '#2f3c70', '#465896', '#6b80c0', '#a8baea'].map(rgbOf)
const INSIDE = ['#4a5a8e', '#7488c4', '#a9bcec', '#e2ebff'].map(rgbOf)
const CLOUDS = [...FLOOR, ...INSIDE]
const SPARKS = ['#ffffff', '#b9caff', '#5b74d8']

/** Lightning far away: a place in the clouds that lights up from behind, flickers two or three times and dies away. */
interface Far {
  x: number
  y: number
  radius: number
  t: number
  flickers: { at: number; bright: number }[]
  end: number
  bright: number
}
function farAway(width: number, height: number, big = 1): Far {
  let at = 0
  const flickers = Array.from({ length: 2 + Math.floor(Math.random() * 2) }, (_, i) => {
    const flicker = { at, bright: i ? 0.45 + Math.random() * 0.55 : 0.8 }
    at += 0.09 + Math.random() * 0.16
    return flicker
  })
  return { x: width * (0.08 + Math.random() * 0.84), y: height * (0.12 + Math.random() * 0.76), radius: height * (0.42 + Math.random() * 0.3) * big, t: 0, flickers, end: at + 0.55, bright: 0 }
}
const brightness = ({ t, flickers }: Far) => Math.max(0, ...flickers.filter(({ at }) => t >= at).map(({ at, bright }) => bright * (t - at < 0.05 ? 1 : Math.exp(-(t - at - 0.05) * 6))))
/** The light comes through where the cloud is thin. */
function shineThrough(flashes: Far[], x: number, y: number, cloud: number) {
  let light = 0
  for (const { x: fx, y: fy, radius, bright } of flashes) {
    if (bright < 0.03) continue
    const near = 1 - Math.hypot((x - fx) * 0.62, y - fy) / radius
    if (near > 0) light += bright * near * Math.min(1.15, Math.max(0.07, 1.9 - cloud * 2.7))
  }
  return light
}

interface Drop {
  x: number
  y: number
  z: number
}
export const drops = (count: number): Drop[] => Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }))
export function rainfall(cx: Pen, width: number, height: number, t: number, falling: Drop[], share: number) {
  const slant = 0.34 + storm.wind * 0.5
  for (const { x, y, z } of falling) {
    const long = (4 + 9 * z) * (1 + storm.wind * 0.7)
    const down = ((y * (height + 30) + t * height * (1.15 + 1.1 * z)) % (height + 30)) - 20
    const across = ((((x * (width + height * slant) - down * slant) % (width + 20)) + width + 20) % (width + 20)) - 10
    cx.globalAlpha = share * (0.25 + 0.6 * z)
    cx.fillStyle = z > 0.75 ? '#c4d4f6' : '#7f95c6'
    for (let i = 0; i < long; i++) cx.fillRect(Math.round(across + i * slant), Math.round(down - i), 1, 1)
  }
  cx.globalAlpha = 1
}

/** The ground of a field of this size, as the others are. `onThunder` is asked to make a distant rumble. */
export function stormGround(width: number, height: number, onThunder: () => void) {
  const squeeze = Math.max(1, (width / height) * 0.8)
  const angle = new Float32Array(width * height)
  const far = new Float32Array(width * height)
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const [dx, dy] = [(x - width / 2) / squeeze, y - height / 2]
      angle[i] = (Math.atan2(dy, dx) / (Math.PI * 2)) * 256
      far[i] = Math.hypot(dx, dy)
    }
  }
  const corner = Math.hypot(width / 2 / squeeze, height / 2)
  const rings = Array.from({ length: Math.round(Math.min(26, (width * height) / 1900)) }, () => ({ x: Math.random() * width, y: Math.random() * height, t: Math.random() * 1.4 }))
  let sparks: { at: number; speed: number; left: number }[] = []
  let flashes: Far[] = []
  let wait = 1.4
  let turned = 0
  const tones: Rgb[] = [...CLOUDS]
  const edge = 2 * (width + height)
  const onEdge = (share: number): [number, number] => {
    let at = (((share % 1) + 1) % 1) * edge
    if (at < width) return [at, 1]
    at -= width
    if (at < height) return [width - 2, at]
    at -= height
    return at < width ? [width - at, height - 2] : [1, height - (at - width)]
  }
  return {
    tones,
    step(_t: number, dt: number) {
      storm.flash = Math.max(0, storm.flash - dt * 3.4)
      turned += dt * (1 + storm.wind * 3)
      wait -= dt
      if (wait < 0) {
        flashes.push(farAway(width, height))
        if (Math.random() < 0.3) flashes.push({ ...farAway(width, height, 0.7), t: -0.12 - Math.random() * 0.2 })
        wait = 2.2 + Math.random() * 3.6
        onThunder()
      }
      for (const flash of flashes) {
        flash.t += dt
        flash.bright = brightness(flash)
      }
      flashes = flashes.filter(({ t, end }) => t < end)
      const bright = Math.min(1, storm.flash)
      const now = bright > 0.01 ? between(FLOOR, LIT, bright) : FLOOR
      for (let i = 0; i < FLOOR.length; i++) tones[i] = now[i]
      for (const ring of rings) {
        ring.t += dt * 1.5
        if (ring.t > 1) Object.assign(ring, { t: -Math.random() * 0.6, x: Math.random() * width, y: Math.random() * height })
      }
      // Just before a strike, sparks run round the frame.
      if (storm.wind && sparks.length < 6 && Math.random() < storm.wind * 0.5) sparks.push({ at: Math.random(), speed: (Math.random() < 0.5 ? -1 : 1) * (0.16 + Math.random() * 0.2), left: 0.8 + Math.random() })
      for (const spark of sparks) {
        spark.left -= dt
        spark.at += spark.speed * dt
      }
      sparks = sparks.filter(({ left }) => left > 0)
    },
    light(x: number, y: number, i: number) {
      const r = far[i]
      const turn = angle[i] + r * 1.15 - turned * 9
      const cloud = mottle(turn * 2, r * 1.5 - turned * 3) * (0.45 + 0.95 * mottle(turn * 4 + 40, r * 3 + turned * 5))
      const eye = Math.min(1, r / (height * 0.16))
      const light = (0.1 + 0.86 * cloud) * (0.35 + 0.65 * eye) * (0.82 + (0.3 * r) / corner) * 0.6
      return flashes.length > 0 ? light + shineThrough(flashes, x, y, cloud) * 0.92 : light
    },
    marks(cx: Pen) {
      cx.fillStyle = '#8ea4d8'
      for (const { x, y, t } of rings) {
        if (t < 0) continue
        cx.globalAlpha = 0.5 * (1 - t)
        for (let i = 0; i < 10; i++) cx.fillRect(Math.round(x + Math.cos(i * 0.628) * (1 + t * 5)), Math.round(y + Math.sin(i * 0.628) * (1 + t * 5) * 0.5), 1, 1)
      }
      cx.globalAlpha = 1
      for (const { at, speed } of sparks) {
        let last = onEdge(at)
        for (let i = 1; i < 9; i++) {
          const [x, y] = onEdge(at - (Math.sign(speed) * i * 3) / edge)
          const jump = Math.abs(Math.random() - 0.5) * 4
          const next: [number, number] = [x + (x > 2 && x < width - 3 ? 0 : -jump * Math.sign(x - width / 2)), y + (y > 2 && y < height - 3 ? 0 : -jump * Math.sign(y - height / 2))]
          const steps = Math.ceil(Math.max(Math.abs(next[0] - last[0]), Math.abs(next[1] - last[1]))) || 1
          cx.fillStyle = SPARKS[Math.floor(i / 3)]
          if (steps < 12) for (let j = 0; j < steps; j++) cx.fillRect(Math.round(mix(last[0], next[0], j / steps)), Math.round(mix(last[1], next[1], j / steps)), 1, 1)
          last = next
        }
      }
    },
  }
}

/** Its picture on a card: a castle under the clouds, rain, and a bolt every few seconds. */
export function stormCard({ cx, image }: { cx: Pen; image: ImageData }, seconds: number) {
  const { width, height, data } = image
  const beat = seconds % 5.2
  const bright = beat < 0.09 || (beat > 0.16 && beat < 0.24) ? 1 : beat < 0.6 ? 1 - beat / 0.6 : 0
  const isFar = (seconds * 0.61) % 1 < 0.09 || (seconds * 0.37 + 0.4) % 1 < 0.05
  const farLeft = ((Math.floor(seconds * 0.61) * 37) % 70) + 15
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const [dx, dy] = [x - 50, (y - 44) * 1.5]
      const r = Math.hypot(dx, dy)
      const turn = (Math.atan2(dy, dx) / (Math.PI * 2)) * 256 + r * 1.15 - seconds * 9
      const cloud = mottle(turn * 2, r * 1.5 - seconds * 3) * (0.45 + 0.95 * mottle(turn * 4 + 40, r * 3 + seconds * 5))
      let light = y > 112 ? 0.12 + (y - 112) * 0.002 : (0.1 + 0.86 * cloud) * (0.4 + 0.6 * Math.min(1, r / 16)) * 0.62 * (1 - Math.max(0, y - 84) * 0.009)
      if (isFar) light += Math.max(0, 1 - Math.hypot(x - farLeft, (y - 36) * 1.3) / 42) * 0.42 * (1.5 - cloud)
      if (bright) light += bright * (0.1 + 0.3 * Math.max(0, 1 - Math.abs(x - 62) / 46))
      const color = toneAt(CLOUDS, light, x, y)
      data[i] = color[0]
      data[i + 1] = color[1]
      data[i + 2] = color[2]
      data[i + 3] = 255
    }
  }
  cx.putImageData(image, 0, 0)
  for (let x = 0; x < width; x++) {
    const tower = x > 68 && x < 82 ? (x % 5 < 3 ? 15 : 12) : 0
    const tall = 5 + 4 * Math.sin(x * 0.09 + 1) + 3 * Math.sin(x * 0.23) + tower + (x > 74 && x < 78 ? 9 : 0)
    box(cx, x, 113 - tall, 1, tall + 30, bright > 0.5 ? '#0d1230' : '#05070f')
  }
  if (beat < 0.42) {
    const flicker = Math.floor(beat / 0.09)
    const path: [number, number][] = [[62, 0]]
    while (path.at(-1)![1] < 106) path.push([path.at(-1)![0] + (noise(flicker * 13.1 + path.at(-1)![1] + 9) - 0.5) * 13, path.at(-1)![1] + 9])
    for (const [wide, color] of [[5, '#2b3f9e'], [3, '#6f8cff'], [1, '#ffffff']] as const) for (let i = 1; i < path.length; i++) stroke(cx, [path[i - 1][0] - wide / 2, path[i - 1][1]], [path[i][0] - wide / 2, path[i][1]], color, wide)
    const [end] = path.at(-1)!
    box(cx, end - 7, 106, 14, 2, '#a9bcec')
    box(cx, end - 3, 104, 6, 3, '#ffffff')
  }
  for (let i = 0; i < 34; i++) {
    const down = (noise(i * 3.7) + seconds * (1.1 + noise(i) * 0.7)) % 1
    const x = ((noise(i * 9.1) * 130 - down * 34 + 130) % 118) - 6
    cx.globalAlpha = 0.3 + 0.4 * noise(i * 5)
    for (let j = 0; j < 4 + noise(i) * 4; j++) box(cx, x - j * 0.26, down * 132 + j, 1, 1, '#a9bfec')
  }
  cx.globalAlpha = 1
}
