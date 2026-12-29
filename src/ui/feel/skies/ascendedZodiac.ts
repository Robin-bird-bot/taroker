import { chance, clamp, dot, flames, howMany, kept, noise, ragged, sparks, twinkle } from './pen'
import type { Ascended } from './spot'

/* What moves under the twelve Ascended Constellations of the zodiac. */

export const ZODIAC = {
  /** Fire, all of it. */
  aries(pen, wide, high, time, strength) {
    flames(pen, wide, high, time * 1.15, strength, ['#fff6c8', '#ffd04a', '#ff8a1e', '#f0401a', '#8a1414'], 0.36)
    const c = (time * 0.24 % 1.4 - 0.2) * wide
    for (let i = 0; i < 70; i++) {
      const x = c - i * 1.1
      const H = high * 0.34 * Math.exp(-(((i - 16) / 18) ** 2)) * (0.7 + 0.5 * noise(x * 3, time * 14))
      if (x < 0 || x > wide) continue
      pen.globalAlpha = strength * 0.55
      pen.fillStyle = '#ff7a1e'
      dot(pen, x, high - H * 1.3, 2, H * 1.3)
      pen.globalAlpha = strength * 0.6
      pen.fillStyle = '#ffd86a'
      dot(pen, x, high - H * 0.7, 2, H * 0.7)
    }
    sparks(pen, wide, high, time, strength, ['#ffd04a', '#ff8a1e', '#ff4a2a'], howMany(wide, high, 1.1, 26, 110), 1.6)
  },
  /** Dust at twilight, and the ground beats. */
  taurus(pen, wide, high, time, strength) {
    const b = time * 1.7 % 1
    const hit = Math.exp(-b * 7) + 0.7 * Math.exp(-((b + 0.78) % 1) * 7)
    const dy = Math.round(hit * 1.6)
    pen.save()
    pen.translate(0, dy)
    for (let y = Math.round(high * 0.24); y < high; y += 3) {
      for (let x = -6; x < wide; x += 6) {
        const u = y / high
        const f = x + time * (30 + 44 * u)
        const v = noise(f * 0.34 + Math.sin(y * 0.09) * 9, y * 0.3 + time * 1.1) * 0.7 + noise(f * 1.1, y * 0.8 + 17) * 0.5 - (1 - u) * 0.42
        if (v < 0.3) continue
        const k = Math.min(5, Math.trunc((v - 0.3) * 11))
        pen.globalAlpha = strength * Math.min(0.62, (v - 0.22) * 1.5) * (1 + 0.3 * hit)
        pen.fillStyle = ['#3a2248', '#5a2c4a', '#7e3a3c', '#a04e2e', '#c07038', '#e0a868'][k]
        dot(pen, x + y * 7 % 5 + Math.sin(time * 2 + y) * 1.5, y, 6 + (k > 2 ? 5 : 0), 3)
      }
    }
    for (let i = 0, n = howMany(wide, high, 1.2, 36, 150); i < n; i++) {
      const s = 0.5 + chance(i)
      const x = wide - (chance(i, 1) * wide + time * s * 70) % (wide + 16)
      const y = high * (0.3 + 0.7 * chance(i, 2)) + Math.sin(time * 3 + i) * 2
      pen.globalAlpha = strength * (0.3 + 0.5 * chance(i, 3))
      pen.fillStyle = ['#ffd89a', '#d8904a', '#a85a34'][i % 3]
      dot(pen, x, y, s > 1 ? 4 : 2, 1)
    }
    const k = Math.floor(time * 1.7)
    for (let j = 0; j < 2; j++) {
      const x = wide * (0.12 + 0.76 * chance(k - j, 5))
      const a = clamp(1 - (b + j) * 0.75, 0, 1)
      const r = (b + j) * 13
      pen.globalAlpha = strength * a
      pen.fillStyle = '#ffcf8a'
      for (let i = 0; i < 14; i++) dot(pen, x + (i - 6.5) * r * 0.24, high * 0.93 - Math.sin(i / 13 * 3.14) * r * 0.8 * chance(i, k - j), 2, 2)
      pen.fillStyle = '#2a0f10'
      dot(pen, x - 4, high * 0.94, 3, 2)
      dot(pen, x + 1, high * 0.94, 3, 2)
    }
    pen.restore()
    pen.globalAlpha = 1
  },
  /** One half is dusk, the other is dawn, and each does what the other does. */
  gemini(pen, wide, high, time, strength) {
    const c = wide / 2
    pen.globalAlpha = strength * 0.5
    pen.drawImage(kept('gem', Math.round(wide), Math.round(high), (pen, wide, high) => {
      const L = [['#14143f', '#2a2470', '#4a2f8a', '#7a3a9a', '#a84f9e'], ['#5a2430', '#8a3a3a', '#c05a34', '#e88a3a', '#ffc05a']]
      for (let y = 0; y < high; y++) {
        for (let x = 0; x < wide; x++) {
          const v = y / high * 4.4 + ragged(x, y) * 0.9 - 0.3
          const k = Math.max(0, Math.min(4, Math.trunc(v)))
          pen.globalAlpha = 0.35 + 0.65 * y / high
          pen.fillStyle = L[x < wide / 2 ? 0 : 1][k]
          pen.fillRect(x, y, 1, 1)
        }
      }
    }), 0, 0)
    for (let i = 0, n = howMany(wide, high, 0.55, 14, 46); i < n; i++) {
      const p = (time * (0.05 + 0.05 * chance(i)) + chance(i, 1)) % 1
      const x = chance(i, 2) * c + Math.sin(time + i) * 5
      const Y = high * (1 - p)
      const f = 0.4 + 0.6 * Math.abs(Math.sin(time * 2 + i))
      pen.globalAlpha = strength * f * Math.min(1, p * 6) * Math.min(1, (1 - p) * 6)
      twinkle(pen, c - x, Y, i % 4 ? 0 : 2, '#cfc4ff')
      twinkle(pen, c + x, Y, i % 4 ? 0 : 2, '#fff0b0')
    }
    for (const s of [-1, 1]) {
      const x = c + s * wide * 0.33
      const Y = high * 0.24 + Math.sin(time * 0.6) * 3
      const r = Math.min(wide, high) * 0.075
      const col = s < 0 ? ['#e6dcff', '#8f7bff'] : ['#fff4c0', '#ffb02e']
      for (let a = 0; a < 12; a++) {
        const A = a / 12 * 6.283 + time * 0.25 * s
        for (let d = 0; d < r * 0.7; d += 1) {
          pen.globalAlpha = strength * (1 - d / (r * 0.7)) * 0.8
          pen.fillStyle = col[1]
          dot(pen, x + Math.cos(A) * (r + 2 + d), Y + Math.sin(A) * (r + 2 + d))
        }
      }
      pen.globalAlpha = strength
      for (let y = -r; y <= r; y++) {
        const H = Math.sqrt(r * r - y * y)
        pen.fillStyle = col[0]
        if (s > 0) dot(pen, x - H, Y + y, H * 2, 1)
        else {
          for (let j = -H; j < H; j++) {
            if (Math.hypot(j - r * 0.45, y + r * 0.1) > r * 0.86) dot(pen, x + j, Y + y)
          }
        }
      }
    }
    for (let y = 0; y < high; y++) {
      const v = noise(y * 3, time * 9)
      pen.globalAlpha = strength * (0.35 + 0.6 * v)
      pen.fillStyle = '#fff6e0'
      dot(pen, c + (v > 0.7 ? 1 : 0), y)
      pen.globalAlpha = strength * 0.2 * v
      dot(pen, c - 2, y, 5, 1)
    }
    pen.globalAlpha = 1
  },
  /** The tide comes in, and goes out again. */
  cancer(pen, wide, high, time, strength) {
    const s = Math.sin(time * 0.5)
    const base = high * (0.72 - 0.13 * s)
    for (const [k, c, f, a] of [[0, '#5a1428', '#c85a6a', 0.5], [1, '#7a1c34', '#ff8a8a', 0.62], [2, '#34081a', '#ffd0c4', 0.8]] as const) {
      for (let x = 0; x < wide; x++) {
        const y = base + k * high * 0.055 + Math.sin(x * 0.05 + time * (1.2 + k * 0.4) + k * 2) * (3 - k * 0.5) + Math.sin(x * 0.017 - time * 0.8 + k) * 4
        pen.globalAlpha = strength * a
        pen.fillStyle = c
        dot(pen, x, y, 1, high - y + 1)
        const v = noise(x * 2 + k * 50, time * 5)
        pen.globalAlpha = strength * (0.5 + 0.5 * v)
        pen.fillStyle = f
        dot(pen, x, y, 1, v > 0.6 ? 2 : 1)
        if (v > 0.78) {
          pen.fillStyle = '#fff'
          dot(pen, x, y - 1)
        }
      }
    }
    // light of the moon on the water, and spray when it turns
    for (let i = 0; i < 26; i++) {
      const y = base + 6 + i * (high - base - 6) / 26
      const W = (3 + i * 0.8) * (0.6 + 0.6 * Math.sin(time * 3 + i * 1.7))
      pen.globalAlpha = strength * 0.6
      pen.fillStyle = '#ffb8b0'
      if (W > 0) dot(pen, wide * 0.5 - W / 2 + Math.sin(time * 2 + i) * 3, y, W, 1)
    }
    if (s > 0.55) {
      for (let i = 0; i < 30; i++) {
        const p = (time * 1.1 + chance(i)) % 1
        pen.globalAlpha = strength * (1 - p) * (s - 0.55) * 2.2
        pen.fillStyle = '#fff0ec'
        dot(pen, chance(i, 1) * wide, base - Math.sin(p * 3.14) * 15 * chance(i, 2), i % 4 ? 1 : 2, 1)
      }
    }
    pen.globalAlpha = 1
  },
  /** The sun itself, with flares, and air that shakes. */
  leo(pen, wide, high, time, strength, moon) {
    const [cx, cy, R] = moon || [wide * 0.5, high * 0.62, Math.min(wide, high) * 0.36]
    const n = Math.round(R * 6.283 / 2)
    for (let i = 0; i < n; i++) {
      const A = i / n * 6.283
      const c = Math.cos(A)
      const s = Math.sin(A)
      const v = noise(i * 256 / n, time * 5)
      const v2 = noise(i * 3 * 256 / n + time * 12, 33 + time * 3)
      const L = R * (0.05 + 0.34 * v * v + 0.12 * v2)
      for (let r = 0; r < L; r += 2) {
        const x = cx + c * (R + r)
        const Y = cy + s * (R + r)
        if (x < 0 || Y < 0 || x > wide || Y > high) continue
        const q = r / L
        pen.globalAlpha = strength * (1 - q) ** 0.8
        pen.fillStyle = q < 0.2 ? '#fff2b0' : q < 0.45 ? '#ffc03a' : q < 0.75 ? '#ff7a1e' : '#c8321a'
        dot(pen, x - 1, Y - 1, 2, 2)
      }
    }
    for (let k = 0; k < 3; k++) {
      const q = (time * 0.21 + k / 3) % 1
      const A = k * 2.3 + Math.floor(time * 0.21 + k / 3) * 1.7
      const H = R * 0.5 * Math.sin(q * 3.1416)
      for (let j = 0; j <= 26; j++) {
        const u = j / 26
        const b = A + (u - 0.5) * 0.62
        const r = R + Math.sin(u * 3.1416) * H
        pen.globalAlpha = strength * Math.sin(q * 3.1416)
        pen.fillStyle = j % 3 ? '#ffb02e' : '#fff2b0'
        dot(pen, cx + Math.cos(b) * r, cy + Math.sin(b) * r, 2, 2)
      }
    }
    for (let y = time * 9 % 7; y < high; y += 7) {
      pen.globalAlpha = strength * 0.12
      pen.fillStyle = '#ffd88a'
      for (let x = 0; x < wide; x += 3) dot(pen, x, y + Math.sin(x * 0.08 + time * 5 + y) * 1.6, 3, 1)
    }
    sparks(pen, wide, high, time, strength, ['#ffe08a', '#ff9a2a'], howMany(wide, high, 0.5, 12, 46))
  },
  /** Rings of clean light, and petals. */
  virgo(pen, wide, high, time, strength, moon) {
    const [cx, cy] = moon || [wide * 0.5, high * 0.5]
    const R = Math.hypot(wide, high) * 0.62
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.17 + i / 3) % 1
      const r = R * p
      const n = Math.max(30, Math.trunc(r * 6.283))
      const a = strength * (1 - p) * Math.min(1, p * 6)
      for (let j = 0; j < n; j++) {
        const A = j / n * 6.283
        const x = cx + Math.cos(A) * r
        const y = cy + Math.sin(A) * r * 0.8
        if (x < 0 || y < 0 || x > wide || y > high) continue
        pen.globalAlpha = a * 0.95
        pen.fillStyle = '#fff4fb'
        dot(pen, x, y)
        pen.globalAlpha = a * 0.4
        pen.fillStyle = '#ffa6dc'
        dot(pen, x - Math.cos(A) * 2, y - Math.sin(A) * 2, 2, 2)
        if (j % 3 === 0) {
          pen.globalAlpha = a * 0.2
          dot(pen, x - Math.cos(A) * 7, y - Math.sin(A) * 6, 2, 2)
        }
      }
    }
    for (let i = 0, n = howMany(wide, high, 0.55, 14, 48); i < n; i++) {
      const p = (time * (0.06 + 0.05 * chance(i)) + chance(i, 1)) % 1
      const s = Math.sin(time * 1.6 + i * 1.3)
      const x = (chance(i, 2) * wide + p * 30 + s * 8) % wide
      const y = p * (high + 8) - 4
      pen.globalAlpha = strength * 0.95 * Math.min(1, p * 8) * Math.min(1, (1 - p) * 8)
      pen.fillStyle = i % 3 ? '#ffc4e4' : '#fff'
      if (s > 0.3) {
        dot(pen, x, y, 3, 1)
        dot(pen, x + 1, y + 1, 2, 1)
      } else {
        if (s > -0.3) dot(pen, x, y, 2, 2)
        else {
          dot(pen, x, y, 1, 3)
          dot(pen, x + 1, y + 1, 1, 2)
        }
      }
      pen.fillStyle = '#ff7ac0'
      dot(pen, x + 1, y + 1)
    }
    pen.globalAlpha = 1
  },
  /** Great scales that cannot decide. */
  libra(pen, wide, high, time, strength) {
    const a = 0.2 * Math.sin(time * 0.7) + 0.03 * Math.sin(time * 2.3)
    const cx = wide * 0.5
    const cy = high * 0.1
    const A = Math.min(wide * 0.4, high * 1.5)
    const G = ['#0f5a34', '#3fc07a', '#c8ffd8']
    const line = (X0: number, Y0: number, X1: number, Y1: number, c: string, n = 1) => {
      const L = Math.max(1, Math.trunc(Math.hypot(X1 - X0, Y1 - Y0)))
      pen.fillStyle = c
      for (let i = 0; i <= L; i++) dot(pen, X0 + (X1 - X0) * i / L, Y0 + (Y1 - Y0) * i / L, n, n)
    }
    pen.globalAlpha = strength * 0.95
    const ends = [-1, 1].map((s) => [cx + s * A * Math.cos(a), cy + high * 0.07 + s * A * Math.sin(a) * Math.min(1, high / A)])
    const [[x0, y0], [x1, y1]] = ends
    line(x0, y0, x1, y1, G[0], 4)
    line(x0, y0, x1, y1, G[1], 2)
    pen.fillStyle = G[2]
    dot(pen, cx - 2, cy + high * 0.07 - 3, 6, 6)
    for (let y = 0; y < cy + high * 0.07; y += 1) {
      pen.fillStyle = y % 6 < 3 ? G[1] : G[0]
      dot(pen, cx, y, 2, 1)
    }
    ends.forEach(([x, Y], i) => {
      const D = high * 0.42
      const W = Math.min(wide * 0.1, high * 0.2)
      const sw = Math.sin(time * 1.1 + i * 2) * 2
      const Yb = Y + D
      line(x, Y, x - W + sw, Yb, G[1])
      line(x, Y, x + W + sw, Yb, G[1])
      for (let j = -W; j <= W; j++) {
        const d = Math.sqrt(1 - (j / W) ** 2) * W * 0.42
        pen.fillStyle = G[0]
        dot(pen, x + j + sw, Yb, 1, d + 2)
        pen.fillStyle = G[1]
        dot(pen, x + j + sw, Yb, 1, 2)
        if (d > 3) {
          pen.fillStyle = '#1f8a54'
          dot(pen, x + j + sw, Yb + 2, 1, d * 0.4)
        }
      }
      pen.fillStyle = G[2]
      dot(pen, x - W + sw, Yb, W * 2, 1)
      const n = i ? '#fff0b8' : '#b8d8ff'
      for (let j = 0; j < 9; j++) {
        const q = (time * 0.4 + j / 9) % 1
        pen.globalAlpha = strength * (1 - q)
        pen.fillStyle = n
        dot(pen, x + sw + (chance(j, i) - 0.5) * W * 1.4, Yb - 2 - q * high * 0.12)
      }
      pen.globalAlpha = strength * 0.95
      twinkle(pen, x + sw, Yb - 6, 4 + Math.round(Math.sin(time * 3 + i)), n)
    })
    for (let i = 0; i < 24; i++) {
      pen.globalAlpha = strength * 0.5 * (0.5 + 0.5 * Math.sin(time * 1.8 + i * 2.3))
      pen.fillStyle = '#8ff0b0'
      dot(pen, chance(i, 3) * wide, (chance(i, 4) * high - time * 4 % high + high) % high)
    }
    pen.globalAlpha = 1
  },
  /** Venom, running down. */
  scorpius(pen, wide, high, time, strength) {
    for (let i = 0, n = howMany(wide, high, 0.6, 12, 46); i < n; i++) {
      const p = (time * (0.16 + i * 7 % 5 * 0.05) + i * 0.37) % 1
      const x = Math.round((chance(i, 1) * wide + i * 9) % wide)
      const n_ = 6 + i * 5 % 12
      for (let j = 0; j < n_; j++) {
        const y = Math.round(p * (high + 24)) - j
        pen.globalAlpha = (1 - j / n_) * strength
        pen.fillStyle = j < 2 ? '#ffb0cc' : j < n_ * 0.5 ? '#d82a58' : '#7a0f34'
        dot(pen, x, y, j < 3 ? 3 : 2, 1)
      }
    }
    pen.globalAlpha = 1
  },
  /** Plain arrows, out of the sky, one volley after another. */
  sagittarius(pen, wide, high, time, strength) {
    const V = 2.1
    for (let v = 0; v < 3; v++) {
      const q = time / V + v / 3
      const k = Math.floor(q)
      for (let i = 0, n = howMany(wide, high, 0.3, 9, 30); i < n; i++) {
        const z = v * 131 + k * 17 + i
        const dl = chance(z) * 0.75
        const p = (q - k) * V - dl
        if (p < 0) continue
        const L = Math.round(clamp(high * 0.13, 15, 26))
        const dx = 0.2 + 0.05 * chance(z, 1)
        const gx = wide * (chance(z, 2) * 1.12 - 0.04)
        const gy = high * (0.7 + 0.29 * chance(z, 3))
        const f = Math.min(1, p / 0.4)
        const x = gx - dx * (1 - f) * high * 1.15
        const y = gy - (1 - f) * high * 1.15
        const fade = clamp((V - (q - k) * V) / 0.4, 0, 1)
        const sh = p > 0.4 ? Math.sin((p - 0.4) * 60) * Math.exp(-(p - 0.4) * 9) * 1.6 : 0
        for (let j = 0; j < L; j++) {
          const u = j / L
          if (p > 0.4 && j < 3) continue
          pen.globalAlpha = strength * fade * 0.95
          pen.fillStyle = j < 4 ? '#d8dce8' : u > 0.76 ? j % 2 ? '#efe6ff' : '#a48fe0' : '#a8794a'
          const X1 = x - dx * j + sh * u
          const Y1 = y - j
          dot(pen, X1, Y1)
          if (j === 2 || j === 3) {
            dot(pen, X1 - 1, Y1)
            dot(pen, X1 + 1, Y1)
          }
          if (u > 0.76) {
            dot(pen, X1 - 2, Y1 - 1)
            dot(pen, X1 + 2, Y1 - 1)
            dot(pen, X1 - 1, Y1)
            dot(pen, X1 + 1, Y1)
          }
        }
        if (p < 0.4) {
          for (let j = 0; j < 12; j++) {
            pen.globalAlpha = strength * 0.22 * (1 - j / 12)
            pen.fillStyle = '#cfc4ff'
            dot(pen, x - dx * (L + j), y - L - j)
          }
        } else if (p < 0.62) {
          const r = (p - 0.4) / 0.22
          pen.globalAlpha = strength * (1 - r)
          pen.fillStyle = '#8f84b8'
          for (let j = 0; j < 5; j++) dot(pen, gx + (j - 2) * r * 4, gy - Math.sin(j / 4 * 3.14) * r * 5)
        }
      }
    }
    pen.globalAlpha = 1
  },
  /** The bottom of the sea. Something large is down there too. */
  capricornus(pen, wide, high, time, strength) {
    for (let y = 0; y < high; y += 4) {
      pen.globalAlpha = strength * 0.36 * (y / high)
      pen.fillStyle = '#04143c'
      pen.fillRect(0, y, wide, 4)
    }
    for (let i = 0; i < 6; i++) {
      const x = wide * (i + 0.5) / 6 + Math.sin(time * 0.23 + i * 2) * wide * 0.07
      const a = 0.12 + 0.1 * Math.sin(time * 0.7 + i * 1.7)
      for (let y = 0; y < high * 0.8; y += 3) {
        const n = 4 + y * 0.09
        pen.globalAlpha = strength * a * (1 - y / (high * 0.8))
        pen.fillStyle = '#7fb8ff'
        dot(pen, x - y * 0.24 - n / 2, y, n, 3)
      }
    }
    const W = Math.min(wide * 0.62, 220)
    const q = (time * 11 + W * 1.2) % (wide + W * 2)
    const X0 = wide + W * 0.6 - q
    const Y0 = high * 0.78 + Math.sin(time * 0.5) * 4
    for (let i = 0; i < W; i += 2) {
      const u = i / W
      const H = Math.max(1, high * (u < 0.86 ? 0.115 * Math.min(1, (u + 0.02) * 5.5) ** 0.6 * (1 - Math.max(0, u - 0.16) / 0.72) ** 1.15 + 0.012 : 0.02 + (u - 0.86) * 0.72))
      const Y = Y0 + Math.sin(u * 4.6 - time * 1.5) * high * 0.05 * u * u * 2
      const x = X0 + i
      if (x < -2 || x > wide) continue
      pen.globalAlpha = strength * 0.85
      pen.fillStyle = '#0a1a48'
      dot(pen, x, Y - H, 2, H * 2)
      pen.globalAlpha = strength * 0.8
      pen.fillStyle = '#3f5fd0'
      dot(pen, x, Y - H, 2, 1)
      if (u > 0.3 && u < 0.42) {
        pen.globalAlpha = strength * 0.85
        pen.fillStyle = '#0a1a48'
        dot(pen, x, Y - H - high * 0.05 * (1 - (u - 0.3) / 0.12), 2, high * 0.05 * (1 - (u - 0.3) / 0.12))
        dot(pen, x, Y + H - 1, 2, high * 0.07 * (1 - (u - 0.3) / 0.12))
      }
      if (u > 0.02 && u < 0.05) {
        pen.fillStyle = '#3f5fd0'
        pen.globalAlpha = strength * 0.9
        for (let z = 0; z < high * 0.07; z++) dot(pen, x + z * 0.9, Y - H - z * 0.7 + z * z * 0.02, 2, 1)
      }
      if (i % 14 === 0 && u > 0.1 && u < 0.8) {
        pen.globalAlpha = strength * (0.4 + 0.5 * Math.sin(time * 2 + i))
        pen.fillStyle = '#8ff0ff'
        dot(pen, x, Y + H * 0.3, 1, 1)
      }
    }
    const x = X0 + W * 0.09
    pen.globalAlpha = strength
    pen.fillStyle = '#ffe08a'
    dot(pen, x, Y0 - 3, 3, 2)
    for (let i = 0, n = howMany(wide, high, 0.6, 14, 54); i < n; i++) {
      const p = (time * (0.07 + 0.09 * chance(i)) + chance(i, 1)) % 1
      const x = chance(i, 2) * wide + Math.sin(time * 2 + i) * 3
      const Y = high * (1.02 - p)
      const b = i % 4 === 0
      pen.globalAlpha = strength * 0.8 * Math.min(1, (1 - p) * 5)
      pen.fillStyle = '#bfe4ff'
      if (b) {
        dot(pen, x - 1, Y - 2, 3, 1)
        dot(pen, x - 1, Y + 2, 3, 1)
        dot(pen, x - 2, Y - 1, 1, 3)
        dot(pen, x + 2, Y - 1, 1, 3)
        pen.fillStyle = '#fff'
        dot(pen, x - 1, Y - 1)
      } else dot(pen, x, Y)
    }
    pen.globalAlpha = 1
  },
  /** Water full of stars. It rises very slowly to the top of the table and sinks back. */
  aquarius(pen, wide, high, time, strength) {
    const T = 96
    const lv = high * (0.45 + 0.43 * Math.cos(time / T * 6.2832))
    const wv = (x: number) => lv + Math.sin(x * 0.07 + time * 1.3) * 1.5 + Math.sin(x * 0.023 - time * 0.8) * 2.2
    for (let x = 0; x < wide; x++) {
      const y = wv(x)
      const d = high - y
      pen.globalAlpha = strength * 0.6
      pen.fillStyle = '#0f2f6a'
      dot(pen, x, y, 1, d + 1)
      pen.globalAlpha = strength * 0.5
      pen.fillStyle = '#1f62b8'
      dot(pen, x, y, 1, Math.min(d, high * 0.2))
      pen.globalAlpha = strength * 0.3
      pen.fillStyle = '#3f8fe0'
      dot(pen, x, y, 1, Math.min(d, high * 0.06))
      pen.globalAlpha = strength * 0.95
      pen.fillStyle = (x + Math.trunc(time * 3)) % 11 < 2 ? '#fff' : '#9fe0ff'
      dot(pen, x, y, 1, 1)
    }
    // light that wanders through it
    for (let i = 0; i < 5; i++) {
      const x = wide * (i + 0.5) / 5 + Math.sin(time * 0.17 + i * 2) * wide * 0.08
      const a = 0.1 + 0.08 * Math.sin(time * 0.5 + i * 1.9)
      for (let y = lv + 3; y < high; y += 3) {
        const n = 3 + (y - lv) * 0.08
        pen.globalAlpha = strength * a * (1 - (y - lv) / (high - lv + 1))
        pen.fillStyle = '#8fd0ff'
        dot(pen, x - (y - lv) * 0.2 - n / 2, y, n, 3)
      }
    }
    // the stars it carries, and a few bubbles
    for (let i = 0, n = howMany(wide, high, 1.5, 34, 150); i < n; i++) {
      const x = (chance(i) * wide + time * (1.2 + 2.4 * chance(i, 1))) % wide
      const Y = chance(i, 2) * high + Math.sin(time * 0.6 + i) * 2
      if (Y < lv + 4) continue
      const f = 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.7 + i * 1.9))
      pen.globalAlpha = strength * f
      if (i % 5) {
        pen.fillStyle = i % 3 ? '#fff' : '#a8dcff'
        dot(pen, x, Y)
      } else twinkle(pen, x, Y, 2)
    }
    for (let i = 0; i < 14; i++) {
      const p = (time * (0.05 + 0.05 * chance(i, 6)) + chance(i, 7)) % 1
      const Y = high - p * (high - lv)
      pen.globalAlpha = strength * 0.6 * (1 - p)
      pen.fillStyle = '#cfeeff'
      dot(pen, chance(i, 8) * wide + Math.sin(time + i) * 3, Y, i % 3 ? 1 : 2, i % 3 ? 1 : 2)
    }
    pen.globalAlpha = 1
  },
  /** Two fish follow each other for ever, in a mist you can only dream. */
  pisces(pen, wide, high, time, strength) {
    for (let k = 0; k < 4; k++) {
      const y0 = high * (0.3 + 0.2 * k)
      for (let x = 0; x < wide; x += 3) {
        const v = noise(x * 0.9 + time * (k % 2 ? 7 : -6) + k * 60, k * 13 + time * 1.2)
        const H = high * 0.17 * v
        pen.globalAlpha = strength * 0.17 * v
        pen.fillStyle = k % 2 ? '#7fc8ff' : '#a99bff'
        dot(pen, x, y0 - H / 2 + Math.sin(x * 0.03 + time * 0.5 + k) * 5, 3, Math.ceil(H))
      }
    }
    const cx = wide * 0.5
    const cy = high * 0.5
    const rx = Math.min(wide * 0.36, high * 0.62)
    const ry = high * 0.3
    for (const s of [0, 1]) {
      const P = (a: number) => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
      const a0 = time * 0.55 + s * 3.1416
      const B = Math.min(high * 0.075, wide * 0.05, 12)
      const N = 26
      const SW = Math.ceil(rx * 0.034) + 1
      const col = s ? ['#d9a8dc', '#9a66cc', '#5f36a0'] : ['#a8d4e8', '#4f9cd0', '#2560ac']
      for (let j = N + 8; j >= 0; j--) {
        const a = a0 - j * 0.032
        const [x, y] = P(a + Math.sin(time * 5 - j * 0.35) * 0.012 * j / 9)
        const u = j / N
        const H = u <= 1 ? B * Math.sin(3.1416 * Math.min(1, u * 0.86 + 0.12)) ** 0.8 : B * (0.25 + (u - 1) * 4.2)
        pen.globalAlpha = strength * (u > 1 ? 0.55 : 0.72)
        pen.fillStyle = u > 1 ? j % 2 ? col[1] : col[2] : j % 4 === 0 ? col[0] : u > 0.7 ? col[2] : col[1]
        if (u > 1) {
          const a2 = a0 - j * 0.032 - 1.5708
          for (let q = -H; q <= H; q++) {
            dot(pen, x + Math.cos(a2 + 1.5708) * q * 0.9 - Math.sin(a2) * Math.abs(q) * 0.0, y + Math.sin(a2 + 1.5708) * q, 2, 2)
          }
        } else dot(pen, x - SW / 2, y - H, SW, H * 2)
        if (u < 0.8) {
          pen.fillStyle = col[0]
          dot(pen, x - 1, y - H * 0.4, 2, 2)
        }
      }
      const [x, y] = P(a0 - 0.05)
      pen.globalAlpha = strength
      pen.fillStyle = '#fff'
      dot(pen, x - 1, y - 2, 3, 3)
      pen.fillStyle = '#10204a'
      dot(pen, x, y - 1)
      for (let j = 0; j < 7; j++) {
        const q = (time * 0.5 + j / 7 + s * 0.4) % 1
        const [A, C] = P(a0 - 0.9 - j * 0.14)
        pen.globalAlpha = strength * (1 - q) * 0.8
        pen.fillStyle = col[0]
        dot(pen, A + Math.sin(j * 9) * 5, C - q * 14)
      }
    }
    pen.globalAlpha = 1
  },
} satisfies Record<string, Ascended>
