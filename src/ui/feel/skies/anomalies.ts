import { chance, dot, dust, easeOut, halo, noise, part } from './pen'
import { orb } from './orbs'
import { picture } from './pictures'
import type { Scene } from './spot'

/* The Supernova and the Anomalies. The Aurora and the Invasion are drawn in files of their own. */

export const ANOMALIES = {
  /** A star shrinks, goes dark and bursts into two great arms, tilted and always turning. */
  supernova(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g, since: a } = spot
    const grow = a < 0 ? 0 : spot.where === 'reveal' ? easeOut(Math.min(1, a / 1.5)) : 1
    dust(pen, wide, high, time, strength, '#d8dcff', 1.6)
    if (a < 0) {
      const k = g < 0.7 ? 1 + 0.25 * Math.sin(time * (6 + g * 30)) : Math.max(0, 1 - (g - 0.7) / 0.2)
      const r = R * 0.42 * k * (1 - 0.5 * part(g, 0.2, 0.7))
      if (g < 0.92) {
        halo(pen, cx, cy, r, '#ffe08a', strength, 2.2)
        pen.globalAlpha = strength
        pen.fillStyle = '#fffbe0'
        for (let j = Math.trunc(-r); j <= r; j++) {
          const W = Math.sqrt(Math.max(0, r * r - j * j))
          dot(pen, cx - W, cy + j, W * 2 + 1, 1)
        }
        for (let i = 0; i < R * 2 * k; i++) {
          pen.globalAlpha = strength * (1 - i / (R * 2 * k + 1))
          dot(pen, cx - i, cy)
          dot(pen, cx + i, cy)
          dot(pen, cx, cy - i)
          dot(pen, cx, cy + i)
        }
      } else {
        pen.globalAlpha = strength
        pen.fillStyle = '#fff'
        dot(pen, cx, cy)
      }
      pen.globalAlpha = 1
      return
    }
    // two great arms, tilted, always turning
    const T = -0.62
    const c = Math.cos(T)
    const s = Math.sin(T)
    const RR = R * 2.05 * grow
    for (let i = 0, n = spot.where === 'card' ? 1300 : spot.where === 'table' ? 2300 : 3600; i < n; i++) {
      const u = Math.sqrt(chance(i))
      const arm = i % 3
      const z = chance(i, 1) - 0.5
      const sp = z * Math.abs(z) * 4.6 * (1 - 0.3 * u)
      const A = arm * 2.0944 + u * 5.4 + sp - time * (0.55 - 0.3 * u)
      const r = u * RR
      const X0 = Math.cos(A) * r
      const Y0 = Math.sin(A) * r * 0.52
      pen.globalAlpha = strength * (1 - u * 0.45) * (0.5 + 0.5 * chance(i, 2))
      pen.fillStyle = u < 0.16 ? '#fff' : u < 0.34 ? '#fff0a0' : u < 0.56 ? '#ffd23a' : u < 0.72 ? '#e8a850' : u < 0.86 ? '#6f8cff' : '#7a5af0'
      dot(pen, cx + X0 * c - Y0 * s, cy + X0 * s + Y0 * c, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1)
    }
    for (let i = 0; i < RR * 1.15; i++) {
      const f = 1 - i / (RR * 1.15)
      const W = Math.max(1, f * 4 * (1 + 0.3 * Math.sin(time * 8)))
      pen.globalAlpha = strength * f * 0.95
      pen.fillStyle = f > 0.6 ? '#fff' : '#ffdf8a'
      for (const d of [1, -1]) dot(pen, cx + d * i * 0.72 - W / 2, cy + d * i * 0.7 - W / 2, W, W)
    }
    if (a < 1 && spot.where === 'reveal') {
      for (let q = 0; q < 2; q++) {
        const r = easeOut(Math.min(1, a * (1.2 - 0.3 * q))) * Math.hypot(wide, high) * 0.7
        const n = Math.max(40, Math.trunc(r * 2))
        pen.fillStyle = q ? '#ffb42e' : '#fff'
        for (let j = 0; j < n; j++) {
          const A = j / n * 6.283
          pen.globalAlpha = strength * (1 - a)
          dot(pen, cx + Math.cos(A) * r, cy + Math.sin(A) * r, 3, 3)
        }
      }
    }
    pen.globalAlpha = 1
  },
  /** A star that flickers off and turns out to be a space station. */
  'false-star'(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g, since: a } = spot
    const u = picture('station')
    dust(pen, wide, high, time, strength, '#d0dcf4', 1.7)
    const flare = (x: number, y: number, L: number, k: number) => {
      for (let i = 0; i < L; i++) {
        const f = (1 - i / L) ** 1.3
        pen.globalAlpha = strength * f * k
        pen.fillStyle = f > 0.6 ? '#fff' : '#a8d0ff'
        for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(pen, x + p * i, y + q * i)
        if (i < L * 0.4) {
          for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dot(pen, x + p * i * 0.7, y + q * i * 0.7)
        }
      }
      pen.globalAlpha = strength * k
      pen.fillStyle = '#fff'
      dot(pen, x - 1, y - 2, 3, 5)
      dot(pen, x - 2, y - 1, 5, 3)
      pen.globalAlpha = 1
    }
    if (a < 0) {
      const k = g < 0.7 ? 0.35 + 0.65 * easeOut(g / 0.7) : [1, 0.1, 0.9, 0.05, 0.6, 0, 0.3, 0][Math.min(7, Math.trunc((g - 0.7) / 0.3 * 8))]
      if (k > 0) flare(cx, cy, R * (0.4 + 1.7 * Math.min(1, g / 0.7)) * (1 + 0.1 * Math.sin(time * 5)), k)
      return
    }
    const W = spot.where === 'table' ? R * 2.4 : R * 2.7
    const H = W * 60 / 128
    const x = spot.where === 'table' ? (time * 3.4 + wide * 0.5) % (wide + W * 1.4) - W * 0.7 : cx + Math.sin(time * 0.4) * 2
    const y = cy + Math.sin(time * 0.7) * 2.4
    const vis = spot.where === 'reveal' ? Math.min(1, a * 1.6) : 1
    if (u) {
      pen.imageSmoothingEnabled = false
      pen.globalAlpha = strength * vis
      pen.drawImage(u, Math.round(x - W / 2), Math.round(y - H / 2), Math.round(W), Math.round(H))
    }
    flare(x + W * 0.02, y + H * 0.56, R * (0.42 + 0.1 * Math.sin(time * 2.2)), 0.85 * vis)
    // the lights that give it away
    for (const [p, q, z] of [[-0.46, 0.24, 0], [0.47, -0.34, 0.5], [0.0, -0.46, 0.25]]) {
      const b = (time * 0.8 + z) % 1 < 0.16
      if (!b) continue
      pen.globalAlpha = strength * vis
      pen.fillStyle = '#ff3a4a'
      dot(pen, x + p * W - 1, y + q * H - 1, 3, 3)
      pen.globalAlpha = strength * 0.4 * vis
      dot(pen, x + p * W - 3, y + q * H, 7, 1)
      dot(pen, x + p * W, y + q * H - 3, 1, 7)
    }
    pen.globalAlpha = 1
  },
  /** The moon slides over the sun, until only its fire and one diamond of light are left. */
  eclipse(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g, since: a } = spot
    const k = easeOut(part(g, 0.1, 1))
    const dark = part(g, 0.3, 1)
    const mx = cx + (1 - k) * R * 2.3
    const my = cy - (1 - k) * R * 0.5
    const cor = a < 0 ? 0 : spot.where === 'reveal' ? Math.min(1, a * 1.3) : 1
    if (dark < 1) {
      pen.globalAlpha = strength * 0.5 * (1 - dark)
      pen.fillStyle = '#5a3208'
      pen.fillRect(0, 0, wide, high)
    }
    dust(pen, wide, high, time, strength * dark, '#ffe8c0')
    halo(pen, cx, cy, R, '#ffb02e', strength * (a < 0 ? 1 - 0.5 * dark : 0.95), 1.9)
    pen.globalAlpha = strength
    for (let j = -R; j <= R; j++) {
      const W = Math.sqrt(Math.max(0, R * R - j * j))
      pen.fillStyle = '#fff2b8'
      dot(pen, cx - W, cy + j, W * 2 + 1, 1)
      pen.fillStyle = '#ffd23a'
      dot(pen, cx - W * 0.86, cy + j, W * 1.72, 1)
    }
    if (cor > 0) {
      const n = Math.round(R * 6.283 / 2)
      for (let i = 0; i < n; i++) {
        const A = i / n * 6.283
        const c = Math.cos(A)
        const s = Math.sin(A)
        const v = noise(i * 256 / n, time * 2.4)
        const v2 = noise(i * 3 * 256 / n + time * 5, 33 + time)
        const L = R * (0.06 + 0.55 * v * v + 0.12 * v2) * cor
        for (let r = 0; r < L; r += 2) {
          const q = r / L
          pen.globalAlpha = strength * (1 - q) ** 1.2 * 0.9
          pen.fillStyle = q < 0.2 ? '#fff8e0' : q < 0.5 ? '#ffd27a' : '#e08a2a'
          dot(pen, cx + c * (R + r), cy + s * (R + r), 2, 2)
        }
      }
    }
    pen.globalAlpha = 1
    for (let j = -R; j <= R; j++) {
      const W = Math.sqrt(Math.max(0, (R + 0.4) ** 2 - j * j))
      pen.globalAlpha = strength
      pen.fillStyle = '#020104'
      dot(pen, mx - W, my + j, W * 2 + 1, 1)
    }
    // the diamond on the ring
    if (cor > 0) {
      const A = -0.16
      const x = cx + Math.cos(A) * R
      const y = cy + Math.sin(A) * R
      const b = (1 + 0.2 * Math.sin(time * 2.6)) * cor
      halo(pen, x, y, R * 0.1, '#fff0c0', strength * cor, 3.4)
      pen.globalAlpha = strength * cor
      pen.fillStyle = '#fffdf2'
      for (let q = Math.max(3, Math.round(R * 0.1)), j = -q; j <= q; j++) {
        const W = Math.sqrt(q * q - j * j)
        dot(pen, x - W, y + j, W * 2 + 1, 1)
      }
      for (let i = 0; i < R * 0.6 * b; i++) {
        pen.globalAlpha = strength * (1 - i / (R * 0.6 * b))
        pen.fillStyle = '#fff'
        dot(pen, x - i, y)
        dot(pen, x + i, y)
        dot(pen, x, y - i)
        dot(pen, x, y + i)
      }
      for (let j = -3; j <= 3; j++) dot(pen, x - 3 + Math.abs(j), y + j, 7 - Math.abs(j) * 2, 1)
    }
    pen.globalAlpha = 1
  },
  /** It swells until it fills the sky, with long beams of light. */
  'super-moon'(pen, wide, high, time, strength, spot) {
    const { cx, cy, come: g, since: a } = spot
    const R = Math.max(1, spot.R * (0.05 + 0.95 * part(g, 0, 1) ** 2.4))
    const b = 1 + 0.06 * Math.sin(time * 1.1)
    dust(pen, wide, high, time, strength * 0.8, '#f0f2ff')
    for (let i = 0; i < 14; i++) {
      const A = i / 14 * 6.283 + time * 0.03
      const L = spot.R * (i % 2 ? 1.9 : 2.5) * b
      for (let r = R * 1.05; r < L * g; r += 3) {
        const n = Math.max(1, r * 0.05)
        pen.globalAlpha = strength * 0.16 * (1 - r / L)
        pen.fillStyle = '#dfe6ff'
        dot(pen, cx + Math.cos(A) * r - n / 2, cy + Math.sin(A) * r - n / 2, Math.ceil(n), Math.ceil(n))
      }
    }
    if (g >= 1) halo(pen, cx, cy, R, '#f4f6ff', strength * 0.95, 1.42)
    if (a >= 0) {
      for (let i = 0; i < wide * 0.6; i++) {
        const f = 1 - i / (wide * 0.6)
        pen.globalAlpha = strength * f * 0.75 * Math.min(1, a * 2)
        pen.fillStyle = '#fff'
        dot(pen, cx - i, cy + R * 0.02)
        dot(pen, cx + i, cy + R * 0.02)
      }
    }
    orb(pen, 'moon', cx, cy, R, time * 1.6, strength, { lx: -0.2, ly: -0.2 })
  },
  /** It shrinks away until it is hardly there. */
  'micro-moon'(pen, wide, high, time, strength, spot) {
    const { cx, cy, come: g, since: a } = spot
    const R = Math.max(2, spot.R * (1.5 - 1.31 * easeOut(part(g, 0.08, 1))))
    dust(pen, wide, high, time, strength * 0.7, '#b8c0d8', 0.55)
    if (a >= 0) {
      for (let i = 0; i < 3; i++) {
        const p = (time * 0.07 + i / 3) % 1
        const r = spot.R * (0.25 + 1.7 * p)
        const n = Math.trunc(r * 4)
        for (let j = 0; j < n; j++) {
          const A = j / n * 6.283
          if ((j + i) % 3 === 0) continue
          pen.globalAlpha = strength * 0.42 * Math.sin(p * 3.14)
          pen.fillStyle = '#c8d0e4'
          dot(pen, cx + Math.cos(A) * r, cy + Math.sin(A) * r)
        }
      }
      for (const [k, r] of [[0.55, 0.5], [0.95, 0.28]]) {
        const x = cx + spot.R * k
        const y = cy - spot.R * k * 0.8
        halo(pen, x, y, spot.R * r, '#5a6684', strength * 0.5, 1.15)
      }
    }
    halo(pen, cx, cy, R, '#dfe6ff', strength * 0.85, a < 0 ? 1.35 : 2.1)
    orb(pen, 'moon', cx, cy, R, time * 2, strength)
  },
} satisfies Record<string, Scene>
