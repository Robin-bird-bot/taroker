import { dust, pen, px, type Dust } from './pen'

/* The shapes spells are drawn with, in the pixels of the canvas they are drawn on. */

/** The colours of an element, from deep to white, and a dark one. */
export type Glow = readonly string[]
export type Point = [x: number, y: number]
/** A card on the canvas: its middle and its size. */
export interface Area {
  x: number
  y: number
  w: number
  h: number
}

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
/** Starts fast and ends gently. */
export const ease = (k: number) => 1 - (1 - k) ** 3
/** Starts and ends gently. */
export const io = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2)
/** A number between -a and a. */
export const jitter = (a = 1) => (Math.random() - 0.5) * 2 * a
/** The middle of a row of cards. */
export const middleOf = (cards: Area[]): Area => ({ x: (cards[0].x + cards.at(-1)!.x) / 2, y: cards[0].y, w: cards[0].w, h: cards[0].h })

/** A thick line of pixels. */
export const line2 = (a: Point, b: Point, w: number, c: string) => {
  pen.fillStyle = c
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.3) || 1
  for (let i = 0; i <= n; i++) px(a[0] + (b[0] - a[0]) * i / n - w / 2, a[1] + (b[1] - a[1]) * i / n - w / 2, w, w)
}

/** A ring one pixel thick. `p` is how much of it is there. */
export function ring(cx: number, cy: number, r: number, p: number, off: number, c: string, step = 1) {
  pen.fillStyle = c
  const n = Math.ceil(TAU * r * 1.15)
  for (let i = 0; i < n * p; i += step) {
    const a = off + i / n * TAU
    px(cx + Math.cos(a) * r - 0.5, cy + Math.sin(a) * r - 0.5)
  }
}

/** A line. `p` is how much of it is there. */
export function seg(a: Point, b: Point, p: number, c: string, t = 1) {
  pen.fillStyle = c
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))
  for (let i = 0; i <= n * p; i++) px(a[0] + (b[0] - a[0]) * i / n - 0.5, a[1] + (b[1] - a[1]) * i / n - 0.5, t, t)
}

const LETTERS = [[7, 2, 2], [5, 7, 5], [2, 5, 7], [4, 6, 7], [7, 5, 2], [3, 2, 6], [1, 7, 4], [5, 2, 5]]
/** One of the letters that run around a circle. */
export function glyph(n: number, x: number, y: number, c: string) {
  pen.fillStyle = c
  LETTERS[n % 8].forEach((r, j) => {
    for (let i = 0; i < 3; i++) if (r >> 2 - i & 1) px(x + i - 1, y + j - 1)
  })
}

/** Flat rings of light. */
export function disc(x: number, y: number, r: number, c: string, a: number) {
  pen.fillStyle = c
  for (let i = 0; i < 3; i++) {
    pen.globalAlpha = a * (0.5 + i * 0.25)
    const R = Math.round(r * (1 - i * 0.24))
    pen.beginPath()
    for (let j = -R; j < R; j++) {
      const w = Math.round(Math.sqrt(R * R - (j + 0.5) ** 2))
      pen.rect(Math.round(x) - w, Math.round(y) + j, w * 2, 1)
    }
    pen.fill()
  }
  pen.globalAlpha = 1
}

/** The bright star that shows a hit. */
export function star(x: number, y: number, q: number, R: number, g: Glow, n = 8, t = 0) {
  const a = 1 - q
  for (let i = 0; i < n; i++) {
    const A = t + i / n * TAU
    const l = R * (i % 2 ? 0.62 : 1)
    const s = l * (0.15 + 0.85 * ease(q))
    const e = l * ease(Math.min(1, q * 1.9) + 0.05)
    for (let d = s; d < e; d += 0.7) {
      const w = Math.max(1, Math.round(3 * a * (1 - (d - s) / (e - s + 1))))
      pen.fillStyle = w > 1 ? '#fff' : g[3]
      px(x + Math.cos(A) * d - w / 2, y + Math.sin(A) * d - w / 2, w, w)
    }
  }
  if (q < 0.45 && R < 50) disc(x, y, R * 0.42 * (1 - q * 2), '#ffffff', 1.2)
}

/** A slim arrow at any angle, placed to the half pixel so that it glides. */
export function dart(x: number, y: number, a: number, g: Glow) {
  const C = Math.cos(a)
  const S = Math.sin(a)
  const dot = (u: number, v: number, c: string, s = 1) => {
    pen.fillStyle = c
    pen.fillRect(Math.round((x + C * u - S * v - s / 2) * 2) / 2, Math.round((y + S * u + C * v - s / 2) * 2) / 2, s, s)
  }
  for (let u = -21; u <= 0; u += 0.5) dot(u, 0, '#1a0f0a', 2.5)
  for (let u = -19; u <= -4; u += 0.5) dot(u, 0, u % 2 ? '#c98a4a' : '#e6b06a', 1.5)
  for (let u = -6; u <= 1; u += 0.5) {
    const w = (1 - u) * 0.42
    for (let v = -w; v <= w; v += 0.5) dot(u, v, v < 0 ? '#ffffff' : '#c8ccd8', 1)
  }
  for (let i = 0; i < 4; i++) for (let v = 0.5; v <= 3.5; v += 0.5) {
    dot(-20 + i * 2 - v * 0.9, v, g[2])
    dot(-20 + i * 2 - v * 0.9, -v, g[1])
  }
}

/** What an arrow leaves in the air. */
export const streak = (tr: Point[], g: Glow) => {
  for (let i = 1; i < tr.length; i++) {
    const [a, b] = [tr[i - 1], tr[i]]
    const u = i / tr.length
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)
    for (let j = 0; j < n; j++) {
      const w = 0.5 + u * 2.6
      pen.globalAlpha = u * 0.9
      pen.fillStyle = u > 0.75 ? g[3] : u > 0.4 ? g[2] : g[1]
      pen.fillRect(Math.round((a[0] + (b[0] - a[0]) * j / n - w / 2) * 2) / 2, Math.round((a[1] + (b[1] - a[1]) * j / n - w / 2) * 2) / 2, w, w)
    }
  }
  pen.globalAlpha = 1
}

/** A ring seen from the side, for the gates a shot passes through. */
export function gate(x: number, y: number, ang: number, R: number, g: Glow, sq = 0.32, p = 1) {
  const C = Math.cos(ang)
  const S = Math.sin(ang)
  const n = Math.ceil(TAU * R * 1.1)
  for (let i = 0; i < n * p; i++) {
    const a = i / n * TAU
    const u = Math.cos(a) * R * sq
    const v = Math.sin(a) * R
    pen.fillStyle = Math.cos(a) > 0 ? g[3] : g[1]
    px(x + C * u - S * v - 0.5, y + S * u + C * v - 0.5)
    pen.fillStyle = g[1]
    px(x + C * u * 0.8 - S * v * 0.8 - 0.5, y + S * u * 0.8 + C * v * 0.8 - 0.5)
  }
}

/** A ring that lies on the table. */
export const flat = (x: number, y: number, R: number, g: Glow, p = 1) => gate(x, y, -Math.PI / 2, R, g, 0.3, p)

/** A shard of ice or light, from its foot towards `ang`. */
export function crystal(x: number, y: number, h: number, w: number, ang: number, g: Glow, cut = 1) {
  const C = Math.cos(ang)
  const S = Math.sin(ang)
  for (let u = 0; u < h * cut; u += 0.6) {
    const f = u / h
    const hw = w * (f < 0.18 ? 0.7 + f * 1.6 : 1 - (f - 0.18) / 0.82)
    for (let v = -hw; v <= hw; v += 0.6) {
      pen.fillStyle = Math.abs(v) > hw - 0.8 ? v < 0 ? g[3] : g[1] : v < -hw * 0.15 ? g[2] : v < hw * 0.35 ? g[1] : g[0]
      px(x + C * u - S * v - 0.5, y + S * u + C * v - 0.5)
    }
  }
}

/** A card whose picture tears: strips of pink and cyan beside it. */
export function glitch(p: Area, k = 1) {
  for (let i = 0; i < 3; i++) {
    const h = 1 + Math.random() * 4
    const y = p.y + jitter(p.h * 0.5)
    const w = p.w * (0.3 + Math.random() * 0.7)
    const x = p.x - w / 2 + jitter(p.w * 0.34 * k)
    pen.globalAlpha = 0.75 * k
    pen.fillStyle = ['#ff4fb8', '#5cf0e8', '#ffffff', '#2c0826'][Math.random() * 4 | 0]
    px(x, y, w, h)
  }
  pen.globalAlpha = 1
}

/** A tumbling boulder. */
export function rock(x: number, y: number, r: number, rot: number) {
  const C = ['#2a241f', '#4a4038', '#6e6154', '#94846f', '#b8a88e']
  for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) {
    const a = Math.atan2(j, i) - rot
    const d = Math.hypot(i, j)
    const R = r * (0.88 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7))
    if (d > R) continue
    let t = 2.4 - (i + j) / r * 1.15
    const u = Math.cos(a) * d / r
    const v = Math.sin(a) * d / r
    for (const [p, q, z] of [[0.4, 0.2, 0.25], [-0.35, 0.4, 0.2], [-0.1, -0.5, 0.22], [-0.6, -0.2, 0.14]]) if (Math.hypot(u - p, v - q) < z) t -= 1.1
    if (d > R - 1.1) t = 0
    pen.fillStyle = C[clamp(Math.round(t), 0, 4)]
    px(x + i, y + j)
  }
}

/** Lightning. */
export function zigzag(x0: number, y0: number, x1: number, y1: number, g: Glow, w = 3, j = 9) {
  const n = 7
  const ux = x1 - x0
  const uy = y1 - y0
  const l = Math.hypot(ux, uy)
  const P: Point[] = []
  for (let i = 0; i <= n; i++) {
    const o = i && i < n ? jitter(j) : 0
    P.push([x0 + ux * i / n - uy / l * o, y0 + uy * i / n + ux / l * o])
  }
  for (const [W, c] of [[w + 4, g[0]], [w + 2, g[1]], [w, g[2]], [Math.max(1, w - 2), '#fff']] as const) for (let i = 0; i < n; i++) line2(P[i], P[i + 1], W, c)
  for (let i = 2; i < n; i += 2) {
    const a = Math.atan2(uy, ux) + jitter(1.1)
    line2(P[i], [P[i][0] + Math.cos(a) * 14, P[i][1] + Math.sin(a) * 14], 1, g[2])
  }
}

/** Crackling arcs around the edge of a card. */
export const arcs = (p: { x: number; y: number }, w: number, h: number, g: Glow) => {
  const a = Math.random() * TAU
  const d = a + jitter(1.1)
  const k = 1.12 + Math.random() * 0.2
  zigzag(p.x + Math.cos(a) * w * 0.56, p.y + Math.sin(a) * h * 0.55, p.x + Math.cos(d) * w * 0.56 * k, p.y + Math.sin(d) * h * 0.55 * k, g, 1, 4)
}

/** Rays of light around a place. */
export function rays(x: number, y: number, n: number, r0: number, r1: number, rot: number, c: string, a: number) {
  pen.fillStyle = c
  pen.globalAlpha = a
  for (let i = 0; i < n; i++) {
    const A = rot + i / n * TAU
    const w = Math.PI / n * 0.52
    pen.beginPath()
    pen.moveTo(x + Math.cos(A) * r0, y + Math.sin(A) * r0)
    pen.lineTo(x + Math.cos(A - w) * r1, y + Math.sin(A - w) * r1)
    pen.lineTo(x + Math.cos(A + w) * r1, y + Math.sin(A + w) * r1)
    pen.fill()
  }
  pen.globalAlpha = 1
}

/** A column of light that stands on a place. */
export function pillar(x: number, y: number, w: number, q: number, g: Glow, t: number, top = 0) {
  const W = w * q
  for (const [k, c, a] of [[1, g[0], 0.22], [0.78, g[1], 0.3], [0.5, g[2], 0.4], [0.22, '#ffffff', 0.6]] as const) {
    pen.globalAlpha = a
    pen.fillStyle = c
    px(x - W * k / 2, top, W * k, y - top)
  }
  pen.globalAlpha = 0.8
  pen.fillStyle = g[3]
  for (let i = 0; i < 9; i++) {
    const xx = x + Math.sin(i * 7.3) * W * 0.42
    px(xx, top + (i * 0.61 + t / 420) % 1 * (y - top), 1, 5 + i % 3 * 3)
  }
  pen.globalAlpha = 1
}

/** A wavy ribbon of wind, thick in the middle. */
export function ribbon(P: (u: number) => Point, head: number, len: number, w: number, g: Glow) {
  for (let i = 0; i < len; i++) {
    const u = head - i / len * 0.36
    if (u < 0 || u > 1) continue
    const [x, y] = P(u)
    const f = Math.sin(Math.PI * Math.min(1, i / len * 1.02))
    const h = Math.max(1, w * f)
    pen.fillStyle = g[1]
    px(x - 1, y - h / 2, 2, h + 1)
    pen.fillStyle = i < len * 0.4 ? g[3] : g[2]
    px(x - 1, y - h / 2, 2, Math.max(1, h * 0.6))
  }
}

/** A block of ice around a card. */
export function cube(x: number, y: number, w: number, h: number, p: number, g: Glow, a = 1) {
  const W = w + 12
  const H = h + 10
  const x0 = x - W / 2
  const y0 = y - H / 2
  const hh = H * p
  const b = y0 + H
  pen.globalAlpha = 0.42 * a
  pen.fillStyle = g[1]
  px(x0, b - hh, W, hh)
  pen.globalAlpha = 0.3 * a
  pen.fillStyle = g[3]
  px(x0, b - hh, 5, hh)
  pen.globalAlpha = 0.4 * a
  pen.fillStyle = g[0]
  px(x0 + W - 5, b - hh, 5, hh)
  pen.globalAlpha = a
  pen.fillStyle = g[3]
  px(x0, b - hh, 1, hh)
  px(x0, b - hh, W, 1)
  pen.fillStyle = g[2]
  px(x0 + W - 1, b - hh, 1, hh)
  px(x0, b - 1, W, 1)
  if (p >= 1) {
    pen.fillStyle = g[2]
    for (let i = 0; i < 6; i++) {
      px(x0 + 1 + i, y0 - 1 - i, W - 1, 1)
    }
    pen.fillStyle = g[3]
    px(x0 + 6, y0 - 6, W, 1)
    pen.fillStyle = g[0]
    for (let i = 0; i < 6; i++) px(x0 + W + i, y0 - i, 1, H - 6 + i)
    pen.fillStyle = '#fff'
    for (const [u, v, l] of [
      [0.16, 0.2, 16],
      [0.24, 0.2, 9],
      [0.68, 0.62, 14],
      [0.76, 0.66, 7]
   ]) for (let i = 0; i < l; i++) px(x0 + W * u + i * 0.7, y0 + H * v + l - i, 1, 1)
  }
  pen.globalAlpha = 1
}

/** A turning door of light: spiral arms inside a bright rim. */
export function portal(x: number, y: number, r: number, t: number, g: Glow) {
  r = Math.round(r)
  if (r < 2) return
  const h = Math.round(r * 1.12)
  for (let j = -h; j <= h; j++) for (let i = -r; i <= r; i++) {
    const u = i / r
    const v = j / h
    const d = Math.hypot(u, v)
    if (d > 1) continue
    const a = Math.atan2(v, u)
    const s = Math.sin(a * 3 + d * 9 - t / 110)
    const b = d > 0.93 ? '#fff' : d > 0.84 ? g[2] : s > 0.55 ? g[2] : s > 0.1 ? g[1] : s > -0.5 ? g[0] : g[4]
    pen.fillStyle = d < 0.16 ? '#fff' : b
    px(x + i, y + j)
  }
}

/** A whirlwind: rows of turning wind, narrow at the foot and wide at the head. */
export const funnel = (x: number, foot: number, h: number, wide: number, t: number, p: number, g: Glow) => {
  const st = wide > 45 ? 4 : 3
  for (let b = 0; b < 2; b++) for (let i = 0; i < h; i += st) {
    const u = i / h
    const R = 4 + wide * u ** 1.25
    const yy = foot - i
    const sx = x + Math.sin(t / 110 + u * 4) * 5 * (1 - u * 0.4) * (0.3 + u)
    const sp = t / (46 + u * 40) + i * 0.55
    for (let m = 0; m < 2; m++) {
      const n = R * 2.1 * p
      for (let j = 0; j < n; j++) {
        const A = sp + m * Math.PI + j / R
        const s_ = Math.sin(A)
        if (s_ > 0 !== (b === 1)) continue
        const f = j / n
        pen.fillStyle = b ? f > 0.7 ? g[3] : f > 0.3 ? g[2] : g[1] : f > 0.6 ? g[1] : g[0]
        px(sx + Math.cos(A) * R, yy + s_ * R * 0.26, b && f > 0.3 ? 2 : 1, b && f > 0.55 ? 2 : 1)
      }
    }
  }
}

/** Splinters fly apart. */
export const shatter = (x: number, y: number, n: number, g: Glow, more: Partial<Dust> = {}) => dust(x, y, n, { v: 150, g: 240, l: 0.7, k: 1.8, s: 2, r: 14, c: ['#fff', g[3], g[2], g[1]], ...more })
