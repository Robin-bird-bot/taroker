import { chance, clamp, dot, dust, easeOut, kept, noise, part, ragged, type Pen } from './pen'
import type { Scene } from './spot'

const TAIL = [['#2e0a06', '#6e2010', '#c8481e', '#ff8038', '#ffb066', '#ffdca0', '#fff6e0'], ['#300618', '#7c1244', '#e02e86', '#ff50b0', '#ff82cc', '#ffb8e4', '#fff0fa'], ['#2a0436', '#760c86', '#cc1ad4', '#f436f4', '#ff70ff', '#ffa8ff', '#ffe4ff'], ['#1c0640', '#4c1096', '#8a1ee4', '#b03cff', '#cc70ff', '#e2a6ff', '#f6e2ff'], ['#0e0830', '#2a147e', '#4a22cc', '#6c3cf8', '#9470ff', '#bca4ff', '#e8deff']]
const cglow = (R: number, L: number, dx: number, dy: number) => kept(`cmt${R},${L},${dx},${dy}`, Math.ceil(Math.abs(dx) * L + R * 5), Math.ceil(Math.abs(dy) * L + R * 5), (pen, W, H) => {
  const ox = R * 2.5
  const oy = R * 2.5
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = x - ox
      const b = y - oy
      const u = -(a * dx + b * dy)
      const s = -a * dy + b * dx
      const B = ragged(x, y)
      const v = u / L
      if (v > 1) continue
      const w = R * (0.62 + 0.42 * Math.min(1, Math.max(0, u) / (R * 3)) + 0.12 * v)
      const q = u < 0 ? Math.hypot(u * 1.15, s) / w : Math.abs(s) / w
      const ray = noise(s / R * 15 + 60, u / L * 2.2 + 9) * 0.6 + noise(s / R * 34 + 20, u / L * 3 + 40) * 0.4
      let I = Math.exp(-q * q * 1.55) * 1.18 * (0.72 + 0.56 * ray) + 0.2 * Math.exp(-q * 0.95)
      I *= u < 0 ? 1 : (1 - v) ** 0.55
      const l = I * 6.3 - 0.75 + (B - 0.5) * 0.95
      if (l < 0) continue
      const k = clamp(Math.trunc(v * 5.3 + 0.1 - q * 0.28 + (u < 0 ? -0.4 : 0) + (B - 0.5) * 0.55 + 0.12), 0, 4)
      pen.fillStyle = TAIL[k][Math.min(6, Math.trunc(l))]
      pen.fillRect(x, y, 1, 1)
    }
  }
})
const rock = (R: number) => kept('rock' + R, R * 2 + 3, R * 2 + 3, (pen) => {
  const c = R + 1
  const shape = (p: number[][], f: (a: number, b: number, d: number) => string) => {
    for (let j = -c; j <= c; j++) {
      for (let i = -c; i <= c; i++) {
        let ok = true
        for (let n = 0; n < p.length; n++) {
          const [a, b] = p[n]
          const [e, g] = p[(n + 1) % p.length]
          if ((e - a) * (j / R - b) - (g - b) * (i / R - a) < 0) {
            ok = false
            break
          }
        }
        if (ok) {
          pen.fillStyle = f(i / R, j / R, ragged(i, j) - 0.5)
          pen.fillRect(i + c, j + c, 1, 1)
        }
      }
    }
  }
  // two broken pieces, as on the card: a pale one in front, an amber one behind it
  shape([[-0.02, -0.28], [0.5, -0.2], [0.95, 0.62], [0.86, 0.86], [-0.3, 0.52], [-0.42, 0.3]], (a, b, d) => a - b + d * 0.3 > 0.42 ? '#e07a2a' : a + b * 0.6 + d * 0.3 < 0.08 ? '#ffc86e' : '#f7a04a')
  shape([[-0.95, -0.02], [-0.72, -0.4], [-0.1, -0.56], [0.04, -0.12], [-0.12, 0.16], [-0.6, 0.12]], (a, b, d) => b + d * 0.2 < -0.3 ? '#fff4e4' : a + b * 0.4 + d * 0.2 < -0.5 ? '#ffd9c4' : '#f2ab96')
})
function drawComet(pen: Pen, x: number, y: number, R: number, L: number, dx: number, dy: number, time: number, strength: number, wide: number, high: number) {
  const step = (v: number) => Math.max(4, Math.round(1.22 ** Math.round(Math.log(v) / Math.log(1.22))))
  const Q = step(R)
  const k = R / Q
  const LL = step(L / k)
  const g = cglow(Q, LL, dx, dy)
  const e = Q * 2.5 * k
  const nx = -dy
  const ny = dx
  const D = L * 0.98
  pen.imageSmoothingEnabled = false
  pen.globalAlpha = strength
  pen.save()
  pen.translate(Math.round(x - (dx < 0 ? e : g.width * k - e)), Math.round(y - (dy < 0 ? e : g.height * k - e)))
  pen.scale(k, k)
  pen.drawImage(g, 0, 0)
  pen.restore()
  // threads of light racing down the tail
  for (let i = 0, n = Math.round(R * 1.7) + 8; i < n; i++) {
    const P = 0.5 + 0.9 * chance(i)
    const z = (time * P * 0.62 + chance(i, 1)) % 1
    const s = (chance(i, 2) + chance(i, 3) - 1) * R * 0.86
    const len = L * (0.07 + 0.14 * chance(i, 4))
    const u = z * D
    const K = TAIL[clamp(Math.trunc(z * 4.4), 0, 4)]
    const m = Math.max(3, Math.trunc(len / 1.6))
    for (let j = 0; j < m; j++) {
      const p = u + j * 1.6
      if (p > D) break
      const A = x - dx * p + nx * s * (1 + p / L * 0.18)
      const C = y - dy * p + ny * s * (1 + p / L * 0.18)
      if (A < 0 || C < 0 || A > wide || C > high) continue
      pen.globalAlpha = strength * Math.sin(j / m * 3.14) * (1 - z) ** 0.5 * 0.8
      pen.fillStyle = K[i % 3 ? 5 : 4]
      dot(pen, A, C, 2, 1)
    }
  }
  pen.globalAlpha = strength
  const rk_ = Math.max(3, Math.round(R * 0.62))
  const c = rock(rk_)
  pen.drawImage(c, Math.round(x - rk_ - 1), Math.round(y - rk_ - 1))
  // the light runs over the rock too, and splinters break off it
  for (let i = 0; i < 9; i++) {
    const z = (time * (0.9 + chance(i)) + chance(i, 5)) % 1
    const s = (chance(i, 6) - 0.5) * R * 1.1
    const p = (z * 1.6 - 0.5) * R
    for (let j = 0; j < R * 0.5; j++) {
      pen.globalAlpha = strength * 0.55 * (1 - j / (R * 0.5))
      pen.fillStyle = i % 2 ? '#ff9ad8' : '#ffe0a8'
      dot(pen, x - dx * (p + j) + nx * s, y - dy * (p + j) + ny * s)
    }
  }
  for (let i = 0, n = Math.min(46, Math.trunc(14 + R)); i < n; i++) {
    const z = (time * (0.07 + 0.12 * chance(i, 7)) + chance(i, 8)) % 1
    const far = chance(i, 9) ** 2
    const p = -R * 0.7 + z * z * L * (0.35 + 0.6 * far)
    const s = (chance(i, 10) - 0.5) * R * (1.5 + 1.3 * z)
    const q = Math.max(1, Math.round(R * (0.04 + 0.1 * chance(i, 11)) * (1 - z * 0.6)))
    const A = x - dx * p + nx * s
    const C = y - dy * p + ny * s
    pen.globalAlpha = strength * Math.min(1, z * 9) * (1 - z) ** 0.4
    pen.fillStyle = ['#b01e6e', '#e0408e', '#8a1a5a', '#ff7a5a', '#d026b0'][i % 5]
    dot(pen, A, C, q + i % 2, q)
    if (q > 1) dot(pen, A + (i % 3 - 1), C - 1, q, 1)
  }
  for (let i = 0; i < 9; i++) {
    const f = Math.sin(time * (1.6 + chance(i, 12)) + i * 2)
    if (f < 0.25) continue
    const p = chance(i, 13) * L * 0.55 - R * 0.4
    const s = (chance(i, 14) - 0.5) * R * 2.2
    const A = x - dx * p + nx * s
    const C = y - dy * p + ny * s
    pen.globalAlpha = strength * f
    pen.fillStyle = '#fff'
    dot(pen, A, C)
    if (f > 0.75) {
      dot(pen, A - 1, C, 3, 1)
      dot(pen, A, C - 1, 1, 3)
    }
  }
  pen.globalAlpha = 1
}
/** Flies past twice and comes back a third time, much closer. Over the table it hangs still, with its tail right across. */
export const comet: Scene = (pen, wide, high, time, strength, spot) => {
  const { cx, cy, R, come: g, since: a } = spot
  const dx = -0.83
  const dy = -0.56
  const D = Math.hypot(wide, high)
  dust(pen, wide, high, time, strength, '#ffd8f0', 1.6)
  if (spot.where === 'table') {
    const isWide = wide > high
    const ux = isWide ? -0.98 : -0.83
    const uy = isWide ? -0.2 : -0.56
    const x = wide * (isWide ? 0.2 : 0.27) + Math.sin(time * 0.5) * 3
    const y = high * (isWide ? 0.5 : 0.4) + Math.sin(time * 0.8) * 2
    drawComet(pen, x, y, Math.trunc(Math.max(6, R * (isWide ? 0.62 : 0.6))), isWide ? wide * 0.92 : D * 0.86, ux, uy, time, strength, wide, high)
    return
  }
  if (a < 0) {
    for (const [s, e, y, r] of [[0.08, 0.34, 0.3, 0.2], [0.34, 0.62, 0.62, 0.32]]) {
      const p = part(g, s, e)
      if (p > 0 && p < 1) {
        drawComet(pen, wide * (1.2 - p * 1.9), high * (y + 0.35) - p * high * 0.72, Math.trunc(Math.max(4, R * r)), D * 0.36, dx, dy, time, strength, wide, high)
      }
    }
    const p = part(g, 0.66, 1)
    if (p > 0) {
      const k = 1 - easeOut(p)
      drawComet(pen, cx - R * 0.75 + k * wide * 0.8, cy - R * 0.35 + k * wide * 0.54, Math.trunc(Math.max(5, R * 0.62 * (1 + k * 0.8))), D * 0.8, dx, dy, time, strength, wide, high)
    }
  } else {
    const s = spot.where === 'reveal' && a < 0.5 ? (1 - a * 2) * 5 : 0
    drawComet(pen, cx - R * 0.75 + Math.sin(time * 3) * 1.3 + Math.sin(time * 40) * s, cy - R * 0.35 + Math.cos(time * 2.3) * 1.3, Math.trunc(Math.max(5, R * 0.62)), D * 0.8, dx, dy, time, strength, wide, high)
  }
}
