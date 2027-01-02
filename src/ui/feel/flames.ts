/* Fire in small squares: the candles and braziers around an auction, the lots that are fought over, and the candles in the shop. */

type Pen = CanvasRenderingContext2D
const FIRE = [[1, '#c23a0e'], [0.72, '#f58a22'], [0.45, '#ffd35a'], [0.2, '#fffbe0']] as const

/** One flame that stands on `x`, `y`. `phase` keeps two of them from moving alike. */
export function flameAt(cx: Pen, x: number, y: number, seconds: number, size: number, phase: number) {
  const tall = 9 * size
  for (let row = 0; row < tall; row++) {
    const up = row / tall
    const wide = (1 - up) ** 0.75 * 3.6 * size * (0.62 + 0.38 * Math.sin(Math.min(1, up * 3 + 0.35) * 1.57)) * (0.9 + 0.1 * Math.sin(seconds * 10 + row + phase))
    const sway = Math.sin(seconds * 6 + row * 0.55 + phase) * up * 1.5 * size
    for (const [share, color] of FIRE) {
      const across = Math.round(wide * share * (1 - up * (1 - share) * 1.2))
      if (across <= 0) continue
      cx.fillStyle = color
      cx.fillRect(Math.round(x + sway - across / 2), Math.round(y - row), across, 1)
    }
  }
}

export interface Candle {
  x: number
  /** What it stands on. */
  y: number
  wide: number
  tall: number
  /** How long the iron under it is, if it has any. */
  stand?: number
  phase: number
  /** How far its glow reaches, and how much light it gives. */
  reach: number
  power: number
}

/** `on`: how far it is lit, from 0 to 1. */
export function candleAt(cx: Pen, { x, y, wide, tall, stand = 0, phase }: Candle, seconds: number, on: number) {
  const box = (color: string, left: number, top: number, w: number, h: number) => {
    cx.fillStyle = color
    cx.fillRect(left, top, w, h)
  }
  const [left, top, foot] = [Math.round(x - wide / 2), Math.round(y - tall), Math.round(y)]
  if (stand) {
    const pole = Math.round(x - 1.5)
    const plate = Math.round(x - wide / 2 - 3)
    const ground = foot + Math.round(stand)
    box('#07040a', pole, foot, 3, stand)
    box('#3a2c3a', pole, foot, 1, stand)
    box('#07040a', plate, foot, wide + 6, 3)
    box('#5a4650', plate, foot, wide + 6, 1)
    for (const side of [-1, 0, 1]) {
      box('#07040a', Math.round(x - 1 + side * 5), ground - (side ? 0 : 2), 3, side ? 3 : 4)
      if (side) box('#07040a', Math.round(x - 1 + side * 2.5), ground - 2, 3, 3)
    }
  }
  for (let i = 0; i < wide; i++) {
    const across = i / (wide - 1)
    const dip = i % 3 === 1 ? 0 : 1
    box(across < 0.18 ? '#cbb07e' : across < 0.5 ? '#fbeecb' : across < 0.78 ? '#dcc594' : '#a07f56', left + i, top + dip, 1, foot - top - dip)
  }
  box('#fbeecb', left + 1, top + 2, 1, Math.round(tall * 0.5))
  box('#a07f56', left + wide - 2, top + 3, 1, Math.round(tall * 0.35))
  box('#2a1a14', Math.round(x), top - 2, 1, 2)
  if (on > 0) flameAt(cx, x, top - 1, seconds, (wide / 7 + 0.35) * Math.min(1, on), phase)
}

/** The light round a candle, in four rings. */
export function glowAt(cx: Pen, { x, y, tall, reach, phase }: Candle, seconds: number, on: number) {
  const radius = reach * on * (1 + 0.05 * Math.sin(seconds * 7 + phase) + 0.04 * Math.sin(seconds * 12.7 + phase * 2))
  const middle = y - tall - 3
  for (const [share, bright] of [[1, 0.055], [0.74, 0.07], [0.5, 0.09], [0.28, 0.13]]) {
    cx.fillStyle = `rgba(255,${Math.floor(170 - share * 40)},60,${bright})`
    const ring = Math.round(radius * share)
    for (let row = -ring; row <= ring; row += 2) {
      const half = Math.round(Math.sqrt(ring * ring - row * row) / 2) * 2
      cx.fillRect(Math.round(x - half), Math.round(middle + row), half * 2, 2)
    }
  }
}
