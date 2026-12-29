import { chance, dust, easeOut, kept } from './pen'
import type { Scene } from './spot'

const CLD = [{ h: 0.44, k: 0, c: [[0.4, 0.27, 0.13], [0.24, 0.13, 0.11, 1.15], [0.58, 0.31, 0.13, 1.1], [0.13, 0.06, 0.07, 1.3], [0.46, 0.12, 0.14, 1.25], [0.7, 0.13, 0.13, 1.2], [0.87, 0.06, 0.075, 1.25]] }, { h: 0.42, k: 1, c: [[0.5, 0.27, 0.145, 1.05], [0.28, 0.21, 0.12, 1.15], [0.73, 0.21, 0.12, 1.1], [0.13, 0.12, 0.075, 1.6], [0.88, 0.12, 0.075, 1.5], [0.5, 0.13, 0.13, 2.7]] }, { h: 0.4, k: 2, c: [[0.66, 0.25, 0.145, 1.1], [0.38, 0.12, 0.1, 1.15], [0.18, 0.06, 0.06, 1.2], [0.54, 0.1, 0.11, 1.2], [0.82, 0.1, 0.1, 1.15]] }, { h: 0.29, k: 0, c: [[0.24, 0.11, 0.09, 1.2], [0.52, 0.15, 0.12, 1.15], [0.09, 0.04, 0.055, 1.4], [0.38, 0.07, 0.08, 1.3], [0.76, 0.11, 0.09, 1.25], [0.65, 0.06, 0.07, 1.2], [0.9, 0.05, 0.06, 1.3]] }, { h: 0.52, k: 0, c: [[0.45, 0.36, 0.14, 1.05], [0.28, 0.2, 0.13, 1.1], [0.64, 0.25, 0.14, 1.15], [0.13, 0.07, 0.085, 1.3], [0.43, 0.13, 0.13, 1.2], [0.72, 0.1, 0.11, 1.2], [0.88, 0.06, 0.07, 1.3]] }, { h: 0.3, k: 1, c: [[0.36, 0.16, 0.11, 1.25], [0.62, 0.18, 0.1, 1.2], [0.16, 0.1, 0.065, 1.7], [0.85, 0.1, 0.07, 1.7], [0.5, 0.1, 0.09, 3.6]] }, { h: 0.36, k: 2, c: [[0.3, 0.2, 0.13, 1.1], [0.68, 0.13, 0.115, 1.2], [0.14, 0.06, 0.07, 1.2], [0.47, 0.09, 0.1, 1.3], [0.87, 0.05, 0.055, 1.4]] }]
const GREY = [['#fbfbfd', '#cfd2d8', '#a0a4ae'], ['#b9bcc4', '#8f939c', '#6b6f79'], ['#7b7f89', '#5b5f69', '#43464f'], ['#535761', '#3e414a', '#2e3038']]
const cloud = (n: number, g: number, W: number) => kept(`cld${n},${g},${W}`, W, Math.round(W * CLD[n].h) + 1, (pen, wide, high) => {
  const { k, c } = CLD[n]
  const B = high - 1
  const G = GREY[g]
  const P = c.map(([a, b, r, sx = 1]) => [a * wide, B - b * wide, r * wide * sx, r * wide])
  // how deep inside puff i a point lies: below 1 is in. The rim is a little lumpy, never a perfect ball
  const D = (i: number, x: number, y: number, gx = 0, gy = 0, f = 1) => {
    const p = P[i]
    const a = (x - p[0]) / p[2] - gx
    const b = (y - p[1]) / p[3] - gy
    return Math.hypot(a, b) / (f * (1 + 0.055 * Math.sin(Math.atan2(b, a) * 5 + i * 2 + n)))
  }
  const own = (x: number, y: number) => {
    for (let i = P.length - 1; i >= 0; i--) {
      if (D(i, x, y) < 1) return i
    }
    return -1
  }
  const x0 = Math.max(0, Math.round(P.reduce((m, p) => Math.min(m, p[0] - p[2]), wide)))
  const x1 = Math.min(wide, Math.round(P.reduce((m, p) => Math.max(m, p[0] + p[2]), 0)))
  const foot = Math.max(1, Math.round(wide * 0.03))
  const roof = Array.from({ length: wide }, (_, x) => {
    for (let y = 0; y < high; y++) {
      if (own(x, y) >= 0) return y
    }
    return high
  })
  const inside = (x: number, y: number) => x >= x0 && x < x1 && y <= B && (own(x, y) >= 0 || (k !== 1 && x > x0 + foot && x < x1 - foot && (y > B - foot * 2 || y > roof[x])))
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      if (!inside(x, y)) continue
      const i = own(x, y)
      let q: number
      if (k === 1) {
        const dp = (v: number) => !inside(x - v * 0.35, y + v)
        let l = false
        for (let u = 0; u < P.length; u++) {
          if (u < P.length - 1 ? D(u, x, y, 0.14, -0.2, 0.72) < 1 : D(u, x, y, 0.05, -0.5, 0.42) < 1) l = true
        }
        q = dp(wide * 0.065) ? 2 : l && !dp(wide * 0.12) ? 0 : 1
      } else if (i < 0 || y > B - foot) q = 1
      else {
        q = D(i, x, y, 0.24, -0.2, 0.9) < 1 ? 0 : 1
        const p = P[i]
        if (p[3] > wide * 0.105 && p[3] > 5) {
          const a = (x - p[0]) / p[2]
          const b = (y - p[1]) / p[3]
          const e = Math.hypot(a - 0.14, b + 0.1)
          const A = Math.atan2(b + 0.1, a - 0.14)
          if (Math.abs(e - 0.42) < 0.5 / p[3] + 0.02 && A > -0.5 && A < 1.15) q = 1
        }
        if (k === 0) {
          let back = false
          for (const [u, v] of [[-1, 0], [0, -1], [-1, -1]]) {
            const z = own(x + u, y + v)
            if (z >= 0 && z < i) back = true
          }
          if (back && (x - P[i][0]) / P[i][2] < 0.45) q = 2
        }
      }
      if (k === 0 && y === B) q = 2
      pen.fillStyle = G[q]
      pen.fillRect(x, y, 1, 1)
    }
  }
})
// a wall of them: rows from far and dark to near and white, each row overlapping the last, so hardly any sky is left
const CROW = [[3, 2, 3, 2, 3], [2, 3, 1, 2, 1], [1, 0, 2, 1, 0], [0, 1, 0, 0, 1]]
const CSHAPE = [0, 4, 1, 6, 2, 4, 0, 1, 2, 6]
/** A wall of clouds that slides in from both sides and then drifts. */
export const cloudySky: Scene = (pen, wide, high, time, strength, spot) => {
  const e = easeOut(spot.come)
  const cd = spot.where === 'card'
  const rv = spot.where === 'reveal'
  const U = cd ? wide * 1.55 : high > wide ? wide * 1.9 : wide
  const W0 = U * (rv ? 0.44 : 0.46)
  const y0 = cd ? high * 0.33 : W0 * 0.36
  const y1 = cd ? high * 0.69 : rv ? high * 0.72 : high * 1.07
  const n = Math.max(3, Math.round((y1 - y0) / (W0 * 0.25)) + 1)
  dust(pen, wide, high, time, strength, '#d8d8dc', cd ? 1 : 1.3)
  pen.imageSmoothingEnabled = false
  pen.globalAlpha = strength
  for (let j = 0; j < n; j++) {
    const d = j / (n - 1)
    const N = Math.round(W0 * (0.86 + 0.2 * d) / 2)
    const W = N * 2
    const step = W * 0.62
    const m = Math.ceil((wide + W) / step) + 1
    const tot = m * step
    const row = CROW[Math.min(3, Math.trunc(d * 4))]
    for (let q = 0; q < m; q++) {
      const i = j * 3 + q
      const c = cloud(CSHAPE[i % 10], row[(q + j) % 5], N)
      const x = (q * step + j * step * 0.43 + time * (0.8 + 1.9 * d) * (cd ? 0.6 : 1)) % tot - W
      const mid_ = x + W / 2 < wide / 2 ? -1 : 1
      pen.drawImage(c, Math.round(x + (1 - e) * mid_ * wide * (0.75 + 0.3 * chance(i, 3))), Math.round(y0 + (y1 - y0) * d + (chance(i, 5) - 0.5) * W * 0.06 - c.height * 2), W, c.height * 2)
    }
  }
  pen.globalAlpha = 1
}
