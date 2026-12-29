import { clamp, newCanvas, noise, type Pen } from './pen'
import { picture } from './pictures'

/* The Aurora: curtains of light over the whole sky, and the shape from Wyatt's card. */

const TALL = 56
/** Colours of each curtain from its foot to its top: the colour, and from how far down it is used. */
const CURTAINS: [string, number][][] = [
  [['#8effc0', 0.86], ['#35e07c', 0.8], ['#1c9c62', 0.62], ['#1b5f86', 0.4], ['#2f2a78', 0.18], ['#2a1452', 0.04]],
  [['#9fe8ff', 0.86], ['#3fa0e0', 0.78], ['#2f5fc0', 0.58], ['#4a35a0', 0.34], ['#341a66', 0.1]],
  [['#7affd0', 0.86], ['#22b488', 0.78], ['#1a6a86', 0.5], ['#26306e', 0.2]],
]
/** One column of each curtain, which is stretched to every height it needs. */
let columns: HTMLCanvasElement[] | null = null
const columnOf = (colors: [string, number][]) => {
  const canvas = newCanvas(1, TALL)
  const pen = canvas.getContext('2d')!
  for (let y = 0; y < TALL; y++) {
    const down = y / (TALL - 1)
    const [color] = colors.find(([, from]) => down >= from) ?? colors[colors.length - 1]
    if (down < 0.04) continue
    pen.globalAlpha = Math.ceil((down > 0.9 ? (1 - down) * 10 : Math.min(1, down * 1.25 + 0.04)) * 7) / 7
    pen.fillStyle = color
    pen.fillRect(0, y, 1, 1)
  }
  return canvas
}

/** From the back to the front: which curtain, where its foot hangs, how tall, how bright, how it waves, and which way. */
const HANGING = [
  { curtain: 2, foot: 0.42, tall: 0.44, bright: 0.5, waves: 1.3, way: -1 },
  { curtain: 1, foot: 0.6, tall: 0.5, bright: 0.7, waves: 2.1, way: 1 },
  { curtain: 0, foot: 0.72, tall: 0.6, bright: 1, waves: 0.9, way: -1 },
]
/** `opened` is how far each curtain has been drawn, from 0 to 1. */
export function drawCurtains(pen: Pen, wide: number, high: number, time: number, strength = 1, opened = [1, 1, 1]) {
  columns ??= CURTAINS.map(columnOf)
  pen.globalCompositeOperation = 'lighter'
  pen.imageSmoothingEnabled = false
  HANGING.forEach(({ curtain, foot, tall, bright, waves, way }, n) => {
    if (opened[n] <= 0) return
    for (let x = 0; x < wide; x += 2) {
      const u = x / wide
      const on = clamp(opened[n] * 1.4 - (way < 0 ? u : 1 - u) * 1.1, 0, 1) * Math.min(1, u * 9, (1 - u) * 9)
      if (on <= 0) continue
      const q = u * 6.283 * waves
      const bottom = high * (foot + 0.1 * Math.sin(q + time * 0.31 * way + n) + 0.045 * Math.sin(q * 2.7 - time * 0.47))
      const slow = noise(u * 170 + time * 9 * way, n * 19 + 5)
      const quick = noise(u * 420 - time * 23 * way, n * 11 + 30)
      const up = high * tall * (0.45 + 0.8 * slow) * (0.6 + 0.4 * on)
      const light = Math.round(strength * bright * on * (0.18 + 0.75 * slow + 0.35 * quick * quick) * 9) / 9
      if (light <= 0) continue
      pen.globalAlpha = Math.min(1, light)
      pen.drawImage(columns![curtain], 0, 0, 1, TALL, x, Math.round(bottom - up * 0.9), 2, Math.round(up))
    }
  })
  pen.globalAlpha = 1
  pen.globalCompositeOperation = 'source-over'
}

/** The stars behind the curtains. */
export function drawAuroraStars(pen: Pen, wide: number, high: number, time: number, strength: number, count: number) {
  pen.fillStyle = '#d8f4ff'
  for (let i = 0; i < count; i++) {
    if (Math.sin(time * 1.5 + i * 2.1) < -0.6) continue
    pen.globalAlpha = strength * (0.2 + (i % 5) * 0.13)
    pen.fillRect(Math.trunc((i * 97.3 + i * i * 11) % wide), Math.trunc((i * 53.9 + i * i * 5) % (high * 0.8)), i % 17 ? 1 : 2, 1)
  }
  pen.globalAlpha = 1
}

/** The lights on the card, each column of them breathing on its own. `opened` draws them from left to right. */
export function drawLights(pen: Pen, left: number, top: number, time: number, strength = 1, opened = 1) {
  const image = picture('aurora')
  if (!image) return
  for (let x = 0; x < image.width; x++) {
    const on = clamp(opened * 1.5 - x / image.width, 0, 1)
    if (!on) continue
    pen.globalAlpha = Math.min(1, strength * on * (0.62 + 0.55 * noise(x * 1.7 + time * 13, 9)))
    pen.drawImage(image, x, 0, 1, image.height, left + x, top + Math.round(Math.sin(x * 0.085 + time * 1.2) * 1.9 + Math.sin(x * 0.2 - time * 0.8) * 0.8), 1, image.height)
  }
  pen.globalAlpha = 1
}
