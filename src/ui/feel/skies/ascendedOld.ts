import { chance, clamp, dot, flames, howMany, kept, noise, sparks, stamp, twinkle } from './pen'
import type { Ascended } from './spot'

/* What moves under the Ascended Constellations that are not in the zodiac. */

const PAW = ['.a.a.', 'a.a.a', '.....', '.aaa.', 'aaaaa', '.a.a.']
const LAMB = ['...w...', '..www..', 'wwwwwww', '.wwwww.', '.ww.ww.', '.l...l.']
const FEATHER = ['...aa', '..aab', '.aabb', '.aabb', 'aabb.', 'aabb.', '.bb..', '.c...', 'c....']
const RUNES = [['a.a', 'aaa', 'a..', 'a..'], ['.a.', 'a.a', '.a.', '.a.'], ['aa.', '.a.', '.aa', '.a.'], ['a.a', '.a.', '.a.', 'a.a'], ['a..', 'aa.', 'a.a', 'a..'], ['.a.', 'aaa', '.a.', 'a.a']]

export const OLD = {
  /** Snow that takes its time, and frost that creeps in from the edges. */
  'ursa-major'(pen, wide, high, time, strength) {
    const f = kept('frost', wide, high, (pen, wide, high) => {
      pen.fillStyle = '#d8f4ff'
      const side = (n: number, at: (i: number, d: number) => void) => {
        for (let i = 0; i < n; i++) {
          const L = Math.min(wide, high) * (0.03 + 0.15 * noise(i * 2.3, 3) * noise(i * 7.1, 9) + 0.05 * chance(i))
          for (let d = 0; d < L; d++) {
            const q = d / L
            if ((i * 3 + d * 5) % 4 / 4 > 1 - q * 0.9 && d > 1) continue
            pen.globalAlpha = 0.85 * (1 - q) ** 1.1
            at(i, d)
          }
        }
      }
      side(wide, (i, d) => {
        dot(pen, i, d)
        dot(pen, i * 7 % wide, high - 1 - d)
      })
      side(high, (i, d) => {
        dot(pen, d, i)
        dot(pen, wide - 1 - d, i * 5 % high)
      })
    })
    const g = 0.62 + 0.38 * Math.sin(time * 0.35)
    pen.globalAlpha = strength * g
    pen.drawImage(f, 0, 0)
    // snow that has all night: every flake sinks slowly and sways a little, the near ones larger
    for (let i = 0, n = howMany(wide, high, 1.7, 46, 230); i < n; i++) {
      const z = chance(i)
      const sp = 3.4 + 7 * z
      const sw = 2 + 5 * chance(i, 4)
      const x = chance(i, 1) * (wide + 12) - 6 + Math.sin(time * (0.35 + 0.4 * chance(i, 5)) + i * 1.7) * sw
      const Y = (chance(i, 2) * (high + 8) + time * sp) % (high + 8) - 4
      const b = z > 0.72
      pen.globalAlpha = strength * (0.3 + 0.6 * z) * (0.8 + 0.2 * Math.sin(time * 1.1 + i))
      pen.fillStyle = b ? '#ffffff' : z > 0.4 ? '#d8f0fc' : '#9cc8e0'
      if (b) {
        dot(pen, x, Y - 1, 1, 3)
        dot(pen, x - 1, Y, 3, 1)
      } else dot(pen, x, Y, z > 0.55 ? 2 : 1, z > 0.55 ? 2 : 1)
    }
    pen.globalAlpha = 1
  },
  /** Polaris burns in one place and the whole sky turns round it. */
  'ursa-minor'(pen, wide, high, time, strength) {
    const cx = wide * 0.5
    const cy = high * 0.27
    const R = Math.hypot(wide, high) * 0.62
    const n = howMany(wide, high, 3.2, 60, 260)
    for (let i = 0; i < n; i++) {
      const r = 9 + R * chance(i) ** 0.8
      const a = chance(i, 1) * 6.283 - time * 0.11
      const L = 0.22 + 0.3 * chance(i, 2)
      const k = Math.max(5, Math.trunc(r * L))
      pen.fillStyle = ['#7fa8ff', '#cfe0ff', '#8f8aff'][i % 3]
      for (let j = 0; j < k; j += 1.4) {
        const A = a + L * j / k
        const x = cx + Math.cos(A) * r
        const y = cy + Math.sin(A) * r
        if (x < 0 || y < 0 || x > wide || y > high) continue
        pen.globalAlpha = strength * 0.9 * (1 - j / k)
        dot(pen, x, y)
      }
    }
    const b = 1 + 0.18 * Math.sin(time * 3.1) + 0.1 * Math.sin(time * 7.7)
    const L = Math.min(wide, high) * 0.26 * b
    for (let i = 0; i < L; i++) {
      pen.globalAlpha = strength * (1 - i / L) ** 1.4
      pen.fillStyle = i < L * 0.3 ? '#fff' : '#9fc0ff'
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(pen, cx + a * i, cy + c * i)
      if (i < L * 0.45) {
        for (const [a, c] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) dot(pen, cx + a * i * 0.7, cy + c * i * 0.7)
      }
    }
    pen.globalAlpha = strength
    pen.fillStyle = '#fff'
    dot(pen, cx - 1, cy - 2, 3, 5)
    dot(pen, cx - 2, cy - 1, 5, 3)
    pen.globalAlpha = 1
  },
  /** Arrows of light that cross the sky like shooting stars. */
  orion(pen, wide, high, time, strength) {
    for (let i = 0, n = howMany(wide, high, 0.16, 6, 14); i < n; i++) {
      const P = 2.4 + chance(i) * 2
      const q = time / P + chance(i, 1)
      const k = Math.floor(q)
      const p = (q - k) / 0.42
      if (p > 1) continue
      const z = i * 31 + k
      const dy = 0.2 + 0.26 * chance(z)
      const L = Math.min(wide * 0.6, 60 + 80 * chance(z, 1))
      const x = -20 + (wide + L + 30) * p
      const y = high * (-0.12 + 0.86 * chance(z, 2)) + x * dy * 0.62
      const m = 1 / Math.hypot(1, dy * 0.62)
      const dx = m
      const dy_ = dy * 0.62 * m
      const big = chance(z, 3) > 0.45
      for (let j = 0; j < L; j++) {
        const f = 1 - j / L
        const X1 = x - dx * j
        const Y1 = y - dy_ * j
        if (X1 < 0 || X1 > wide) continue
        pen.globalAlpha = strength * f ** 1.3
        pen.fillStyle = f > 0.72 ? '#fff' : f > 0.4 ? '#a8e4ff' : '#4a90e8'
        dot(pen, X1, Y1, 1, big && f > 0.5 ? 2 : 1)
        if (j % 7 === 3 && f > 0.2) {
          pen.globalAlpha = strength * f * 0.5
          dot(pen, X1 + 2 * chance(z, j), Y1 + (j % 2 ? 3 : -3) * (1.3 - f))
        }
      }
      // the arrowhead and its feathers, all light
      pen.globalAlpha = strength
      pen.fillStyle = '#fff'
      for (let j = 0; j < (big ? 6 : 4); j++) {
        dot(pen, x - dx * j - dy_ * j * 0.7, y - dy_ * j + dx * j * 0.7)
        dot(pen, x - dx * j + dy_ * j * 0.7, y - dy_ * j - dx * j * 0.7)
      }
      dot(pen, x - 1, y - 1, 3, 3)
      pen.globalAlpha = strength * 0.7
      pen.fillStyle = '#c8f0ff'
      twinkle(pen, x + 1, y, big ? 4 : 2, '#e8faff')
    }
    pen.globalAlpha = 1
  },
  /** The cold blue fire of Sirius, and the tracks of a hound. */
  'canis-major'(pen, wide, high, time, strength) {
    flames(pen, wide, high, time, strength * 0.9, ['#ffffff', '#b8ecff', '#58b4ff', '#2f62f0', '#1c2a9a'], 0.27)
    sparks(pen, wide, high, time, strength, ['#cfeeff', '#58b4ff'], howMany(wide, high, 0.5, 12, 46))
    const n = 9
    const step = wide / 8
    for (let i = 0; i < n; i++) {
      const q = (time * 0.55 + i / n) % 1
      const k = Math.floor(time * 0.55 + i / n)
      const x = (i + 0.5) * step - step * 0.3
      const y = high * (0.62 + 0.1 * Math.sin(i * 1.1 + k)) + (i % 2 ? 5 : -5)
      const a = Math.min(1, q * 7) * (1 - q)
      pen.globalAlpha = strength * a
      stamp(pen, PAW, x, y, { a: '#9fdcff' }, wide > 220 ? 2 : 1)
      pen.globalAlpha = strength * a * 0.35
      pen.fillStyle = '#58b4ff'
      dot(pen, x - 6, y + 4, 12, 2)
    }
    pen.globalAlpha = 1
  },
  /** Spears tipped with stars come down and stay standing in the ground. */
  centaurus(pen, wide, high, time, strength) {
    for (let i = 0, n = howMany(wide, high, 0.2, 7, 15); i < n; i++) {
      const P = 3.6 + chance(i) * 1.6
      const q = time / P + chance(i, 1)
      const k = Math.floor(q)
      const p = (q - k) * P
      const z = i * 17 + k
      const L = Math.round(Math.min(high * 0.36, 30 + 24 * chance(z, 1)))
      const gx = wide * (i + 0.2 + 0.6 * chance(z, 2)) / n
      const gy = high * (0.76 + 0.2 * chance(z, 3))
      const dx = (chance(z, 4) - 0.5) * 0.34
      const fall = 0.42
      const f = Math.min(1, p / fall)
      const out = clamp((P - p) / 0.7, 0, 1)
      const sh = p > fall ? Math.sin((p - fall) * 46) * Math.exp(-(p - fall) * 6) * 2.4 : 0
      const x = gx - dx * (1 - f) * high * 1.1
      const y = gy - (1 - f * f) * high * 1.1
      for (let j = 0; j < L; j++) {
        const u = j / L
        pen.globalAlpha = strength * out * 0.95
        pen.fillStyle = j < 3 ? '#2c5a44' : j % 9 === 8 ? '#ffe08a' : u < 0.8 ? '#8fdcb0' : '#d8ffe6'
        dot(pen, x - dx * j + sh * u * u, y - j, u < 0.86 ? 1 : 1, 1)
      }
      const hx = x - dx * L + sh
      const hy = y - L
      if (p < fall) {
        for (let j = 0; j < 26; j++) {
          pen.globalAlpha = strength * (1 - j / 26) * 0.6
          pen.fillStyle = '#c8ffe0'
          dot(pen, hx - dx * j, hy - j)
        }
      }
      // the star it carries
      const b = 0.7 + 0.3 * Math.sin(time * 5 + i)
      pen.globalAlpha = strength * out * b
      twinkle(pen, hx, hy, 4, '#e8fff2')
      pen.globalAlpha = strength * out
      pen.fillStyle = '#fff'
      dot(pen, hx - 1, hy - 1, 3, 3)
      if (p > fall && p < fall + 0.45) {
        const r = (p - fall) / 0.45
        pen.globalAlpha = strength * (1 - r)
        pen.fillStyle = '#fff0b8'
        for (let j = 0; j < 10; j++) dot(pen, gx + (j - 4.5) * r * 4, gy - Math.sin(j / 9 * 3.14) * r * 9)
      }
    }
    pen.globalAlpha = 1
  },
  /** The strings of a harp across the whole sky. One after another they are plucked. */
  lyra(pen, wide, high, time, strength) {
    const n = Math.max(6, Math.min(13, Math.round(wide / 30)))
    for (let i = 0; i < n; i++) {
      const x = wide * (i + 0.5) / n
      const P = n * 0.34
      const q = ((time - i * 0.34) % P + P) % P
      const A = 5.5 * Math.exp(-q * 1.5)
      const c = ['#b7a0ff', '#e6dcff', '#8f7bff', '#ffd6ff'][i % 4]
      pen.fillStyle = c
      const lit = Math.exp(-q * 1.1)
      for (let y = 0; y < high; y++) {
        const u = y / high
        const d = A * Math.sin(3.1416 * u) * Math.sin(time * 34 + i) + A * 0.35 * Math.sin(6.283 * u) * Math.sin(time * 51)
        pen.globalAlpha = strength * (0.2 + 0.75 * lit) * (0.45 + 0.55 * Math.sin(3.1416 * u))
        dot(pen, x + d, y)
      }
      if (q < 1.1) {
        const y = high * (0.3 + 0.4 * chance(i, Math.floor((time - i * 0.34) / P)))
        for (let j = 0; j < 7; j++) {
          const a = j * 0.9 + i
          const r = q * 24
          pen.globalAlpha = strength * (1 - q / 1.1)
          dot(pen, x + Math.cos(a) * r, y - q * 14 + Math.sin(a) * r * 0.7, j % 2 ? 1 : 2, j % 2 ? 1 : 2)
        }
      }
    }
    pen.globalAlpha = 1
  },
  /** A flock of little stars, always a few of them on their way somewhere. One bright star leads. */
  bootes(pen, wide, high, time, strength) {
    const n = howMany(wide, high, 0.5, 14, 34)
    const W = wide + 40
    const s = wide > 300 ? 2 : 1
    const lead = time * 13 % W - 20
    for (let i = 0; i < n; i++) {
      const lag = 14 + i * (W * 0.34 / n) + chance(i) * 16 + s * 8
      const x = ((time * 13 - lag + Math.sin(time * 0.4 + i) * 6) % W + W) % W - 20
      const row = chance(i, 1)
      const y = high * (0.66 + 0.26 * row) + Math.sin(x * 0.03 + row * 4) * 5
      const hop = Math.abs(Math.sin(time * 4.2 + i * 1.7)) * 2.6
      const stop = Math.sin(time * 0.5 + i * 2.2) > 0.75
      pen.globalAlpha = strength * (0.6 + 0.4 * chance(i, 2))
      stamp(pen, LAMB, x, y - (stop ? 0 : hop), { w: i % 5 ? '#dfe6ff' : '#fff6d0', a: '#5a68b8', l: '#8f9ce8' }, s)
      if ((time * 1.3 + i) % 5 < 0.3) twinkle(pen, x, y - 6, 2)
    }
    const y = high * 0.58 + Math.sin(lead * 0.03) * 5
    pen.globalAlpha = strength
    twinkle(pen, lead, y, 5, '#fff0b8')
    pen.fillStyle = '#fff'
    dot(pen, lead - 1, y - 1, 3, 3)
    pen.fillStyle = '#ffe08a'
    for (let j = 0; j < 12; j++) dot(pen, lead + 5, y - 6 + j)
    dot(pen, lead + 4, y - 8, 1, 2)
    dot(pen, lead + 2, y - 9, 3, 1)
    dot(pen, lead + 1, y - 8)
    for (let i = 0; i < 20; i++) {
      pen.globalAlpha = strength * 0.4 * (Math.sin(time * 2 + i * 2.1) * 0.5 + 0.5)
      pen.fillStyle = '#b8c4ff'
      dot(pen, chance(i, 5) * wide, chance(i, 6) * high * 0.6)
    }
    pen.globalAlpha = 1
  },
  /** Gold dust, and a crown that turns. */
  cassiopeia(pen, wide, high, time, strength) {
    for (let i = 0, n = howMany(wide, high, 1.1, 34, 150); i < n; i++) {
      const p = (time * (0.05 + 0.07 * chance(i)) + chance(i, 1)) % 1
      const x = chance(i, 2) * wide + Math.sin(time * 1.1 + i * 1.9) * 7
      const Y = p * high * 1.05 - 3
      const f = Math.sin(time * 6 + i * 2.4)
      pen.globalAlpha = strength * (f > 0.1 ? 0.95 : 0.4) * Math.min(1, p * 9) * Math.min(1, (1 - p) * 9)
      pen.fillStyle = f > 0.82 ? '#fff' : ['#ffd24a', '#ffb42e', '#ffe9a0'][i % 3]
      dot(pen, x, Y, i % 7 ? 1 : 2, i % 7 ? 1 : 2)
      if (f > 0.9 && i % 5 === 0) twinkle(pen, x, Y, 2, '#fff6d0')
    }
    const cx = wide * 0.5
    const R = Math.min(wide * 0.17, high * 0.13)
    const cy = Math.max(R * 1.5, high * 0.17) + Math.sin(time * 1.2) * 2
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < R * 7; i++) {
        const a = i / (R * 7) * 6.283
        const z = Math.sin(a)
        if (z > 0 !== (pass === 1)) continue
        const x = cx + Math.cos(a) * R
        const Y = cy + z * R * 0.26
        const u = (a + time * 0.9) * 5 / 6.283
        const f = Math.abs((u % 1 + 1) % 1 - 0.5) * 2
        const H = R * (0.34 + 0.66 * f ** 1.6)
        pen.globalAlpha = strength * (pass ? 1 : 0.75)
        for (let y = 0; y < H; y++) {
          pen.fillStyle = y < 2 ? '#8a5a1a' : f > 0.93 && y > H - 3 ? '#ff5ab8' : (u % 1 + 1) % 1 < 0.12 ? '#fff6d0' : pass ? '#ffc83a' : '#a8741e'
          dot(pen, x, Y - y)
        }
        if (!pass) continue
        pen.fillStyle = '#fff0b8'
        dot(pen, x, Y - 2)
      }
    }
    pen.globalAlpha = 1
  },
  /** Chains. They strain, and now and then one breaks. */
  andromeda(pen, wide, high, time, strength) {
    const C = [[-0.04, 0.12, 1.04, 0.5], [-0.04, 0.78, 1.04, 0.34], [0.18, -0.05, 0.42, 1.05], [0.86, -0.05, 0.62, 1.05]]
    C.forEach(([a, b, c, d], i) => {
      const P = 7.5
      const q = (time + i * 1.9) % P / P
      const br = q > 0.62 ? clamp((q - 0.62) / 0.2, 0, 1) : 0
      const back = q > 0.9 ? (q - 0.9) / 0.1 : 0
      const al = br > 0 ? back > 0 ? back : 1 - br : 1
      const pull = q > 0.42 && q < 0.62 ? (q - 0.42) / 0.2 : 0
      const X0 = a * wide
      const Y0 = b * high
      const X1 = c * wide
      const Y1 = d * high
      const L = Math.hypot(X1 - X0, Y1 - Y0)
      const n = Math.trunc(L / 6)
      const ux = (X1 - X0) / L
      const uy = (Y1 - Y0) / L
      const k0 = back > 0 ? 0 : br
      for (let j = 0; j < n; j++) {
        const u = j / n
        const sag = Math.sin(3.1416 * u) * high * 0.05 * (1 - pull * 0.9)
        const sh = pull * Math.sin(time * 60 + j) * 1.3
        const side = u < 0.5 ? -1 : 1
        const m = 1 - Math.abs(u - 0.5) * 2
        const x = X0 + (X1 - X0) * u + uy * sh + side * k0 * m * wide * 0.12 * Math.abs(ux)
        const y = Y0 + (Y1 - Y0) * u + sag + ux * sh + k0 * k0 * m * high * 0.5 + side * k0 * m * high * 0.1 * Math.abs(uy)
        pen.globalAlpha = strength * al * 0.95
        const flat = j % 2
        pen.fillStyle = flat ? '#7d5a74' : '#caa0b8'
        if (flat) {
          for (let r = 0; r < 5; r++) dot(pen, x + ux * (r - 2), y + uy * (r - 2), 1, 1)
        } else {
          for (let r = -3; r <= 3; r++) {
            const e = Math.abs(r) === 3 ? 0 : 2
            dot(pen, x + ux * r - uy * e, y + uy * r + ux * e)
            dot(pen, x + ux * r + uy * e, y + uy * r - ux * e)
          }
          pen.fillStyle = '#ffe0f0'
          dot(pen, x - uy * 2, y + ux * 2)
        }
      }
      if (br > 0 && br < 0.6 && !back) {
        const x = (X0 + X1) / 2
        const y = (Y0 + Y1) / 2
        for (let j = 0; j < 14; j++) {
          const A = j * 0.449 + i
          const r = br * 44
          pen.globalAlpha = strength * (1 - br / 0.6)
          pen.fillStyle = j % 2 ? '#fff' : '#ff8ac0'
          dot(pen, x + Math.cos(A) * r, y + Math.sin(A) * r + br * br * 20, j % 3 ? 1 : 2, j % 3 ? 1 : 2)
        }
      }
    })
    pen.globalAlpha = 1
  },
  /** White feathers that take their time. */
  pegasus(pen, wide, high, time, strength) {
    for (let i = 0, n = howMany(wide, high, 0.34, 10, 24); i < n; i++) {
      const p = (time * (0.045 + 0.04 * chance(i)) + chance(i, 1)) % 1
      const s = Math.sin(time * 1.3 + i * 2.1)
      const x = chance(i, 2) * (wide + 20) - 10 + s * 13
      const y = p * (high + 26) - 13 + Math.abs(s) * -4
      const big = wide > 220 && i % 3 === 0 ? 2 : 1
      pen.globalAlpha = strength * Math.min(1, p * 8) * Math.min(1, (1 - p) * 8) * (0.65 + 0.35 * chance(i, 3))
      stamp(pen, FEATHER, x, y, { a: '#ffffff', b: '#bfe6e4', c: '#7fb0b0' }, big, s < 0)
    }
    for (let i = 0; i < 16; i++) {
      const f = Math.sin(time * 2.2 + i * 1.7)
      if (f < 0.3) continue
      pen.globalAlpha = strength * (f - 0.3)
      twinkle(pen, chance(i, 7) * wide, chance(i, 8) * high, i % 3 ? 1 : 2, '#dffcf8')
    }
    pen.globalAlpha = 1
  },
  /** A cross of light, and slow beams that turn round its middle. */
  crux(pen, wide, high, time, strength) {
    const cx = wide * 0.5
    const cy = high * 0.42
    const R = Math.hypot(wide, high) * 0.6
    for (let a = 0; a < 8; a++) {
      const A = a / 8 * 6.283 + time * 0.07
      const W = 0.05 + 0.03 * Math.sin(time * 0.6 + a)
      for (let r = 10; r < R; r += 3) {
        const n = Math.max(1, r * W)
        pen.globalAlpha = strength * 0.2 * (1 - r / R)
        pen.fillStyle = a % 2 ? '#ff9a4a' : '#ffd89a'
        dot(pen, cx + Math.cos(A) * r - n / 2, cy + Math.sin(A) * r - n / 2, Math.ceil(n), Math.ceil(n))
      }
    }
    const b = 1 + 0.1 * Math.sin(time * 1.4)
    const arm = (n: number, f: (i: number, q: number) => void) => {
      for (let i = 0; i < n; i++) {
        const q = i / n
        f(i, 1 - q)
      }
    }
    for (const [c, k, a] of [['#ff8a3a', 3.2, 0.22], ['#ffc070', 1.9, 0.4], ['#fff2d8', 0.8, 0.95]] as const) {
      pen.fillStyle = c
      arm(high, (i, q) => {
        const n = Math.max(1, Math.round(k * b * (0.6 + q * 2.2)))
        pen.globalAlpha = strength * a * q ** 0.8
        if (i < cy) dot(pen, cx - n / 2, cy - i, n, 1)
        dot(pen, cx - n / 2, cy + i, n, 1)
      })
      arm(Math.min(wide * 0.5, high * 0.62), (i, q) => {
        const n = Math.max(1, Math.round(k * b * (0.6 + q * 2.2)))
        pen.globalAlpha = strength * a * q ** 0.8
        dot(pen, cx - i, cy - n / 2, 1, n)
        dot(pen, cx + i, cy - n / 2, 1, n)
      })
    }
    sparks(pen, wide, high, time, strength * 0.8, ['#ffd89a', '#ff9a4a'], howMany(wide, high, 0.3, 8, 26), 0.5)
  },
  /** Something very long goes by behind the table. */
  hydrus(pen, wide, high, time, strength) {
    const B = Math.min(high * 0.11, 20)
    const L = Math.max(wide * 1.5, high * 1.7)
    const W = wide + L + 60
    const hd = (time * 24 + wide * 0.3) % W - 10
    const y_ = (x: number) => high * (0.5 + 0.24 * Math.sin(x * 4.4 / Math.max(wide, 170) + time * 0.35))
    const st = 2
    for (let d = L; d >= 0; d -= st) {
      const x = hd - d
      if (x < -B || x > wide + B) continue
      const u = d / L
      const k = d < B * 1.6 ? 0.35 + 0.8 * Math.sin(Math.min(1, d / (B * 1.6)) * 2.1) : d < B * 2.4 ? 0.92 : (1 - u) ** 0.55 * 1.02
      const H = B * k
      const y = y_(x)
      for (let j = -H; j <= H; j += st) {
        const e = Math.abs(j) / H
        const s = (Math.trunc((d + j * 0.9) / 5) + Math.trunc((d - j * 0.9) / 5)) % 2
        const belly = j > H * 0.45
        pen.globalAlpha = strength * (e > 0.86 ? 0.95 : 0.8)
        pen.fillStyle = e > 0.86 ? '#0c3a1e' : belly ? d % 8 < 4 ? '#c8e08a' : '#9ab85a' : s ? '#2f9a4c' : '#1d6a34'
        dot(pen, x, y + j, st, st)
      }
      if (d % 16 < st && d > 18) {
        pen.globalAlpha = strength
        pen.fillStyle = '#8ff0a0'
        dot(pen, x, y - H - 1, 2, 2)
      }
    }
    const y = y_(hd)
    if (hd < wide + 30) {
      pen.globalAlpha = strength
      pen.fillStyle = '#ffe04a'
      dot(pen, hd - B * 0.75, y - B * 0.42, 3, 3)
      pen.fillStyle = '#0a1408'
      dot(pen, hd - B * 0.75 + 1, y - B * 0.42, 1, 3)
      if (time * 1.4 % 2 < 0.7) {
        pen.fillStyle = '#ff4a6a'
        dot(pen, hd + 1, y + 1, 7, 1)
        dot(pen, hd + 8, y)
        dot(pen, hd + 8, y + 2)
      }
    }
    pen.globalAlpha = 1
  },
  /** Stones older than anything rise out of the ground, and their signs begin to glow. */
  monoceros(pen, wide, high, time, strength) {
    const n = Math.max(4, Math.min(8, Math.round(wide / 52)))
    for (let i = 0; i < n; i++) {
      const W = Math.round(clamp(wide / n * 0.42, 11, 24))
      const H = Math.round(high * (0.34 + 0.3 * chance(i, 1)))
      const q = 0.5 + 0.5 * Math.sin(time * 0.32 + i * 1.9)
      const up = Math.round(H * (0.35 + 0.65 * q))
      const x = Math.round(wide * (i + 0.5) / n - W / 2 + (chance(i, 2) - 0.5) * 8)
      const sh = q > 0.05 && Math.cos(time * 0.32 + i * 1.9) > 0.3 ? Math.round(Math.sin(time * 40 + i) * 0.6) : 0
      const s = kept('mono' + i, W, H, (pen, wide, high) => {
        for (let j = 0; j < high; j++) {
          for (let k = 0; k < wide; k++) {
            if (j < 3 && (k < 3 - j || k > wide - 4 + j)) continue
            const g = noise(k * 5 + i * 40, j * 2) + (k < 3 ? 0.35 : 0) - (k > wide - 4 ? 0.35 : 0)
            pen.fillStyle = k < 1 || j < 1 ? '#8494bc' : g > 0.9 ? '#5f70a0' : g > 0.4 ? '#46547c' : '#39456a'
            dot(pen, k, j)
          }
        }
      })
      pen.globalAlpha = strength * 0.95
      pen.drawImage(s, 0, 0, W, up, x + sh, high - up, W, up)
      const m = Math.floor((H - 10) / 11)
      for (let j = 0; j < m; j++) {
        const Y = high - up + 10 + j * 11
        if (Y > high - 6) break
        const f = 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.5 - j * 0.8 + i))
        pen.globalAlpha = strength * f
        stamp(pen, RUNES[(i * 3 + j) % 6], x + sh + W / 2, Y, { a: f > 0.8 ? '#eafaff' : '#5fc4ff' }, W > 16 ? 2 : 1)
      }
      if (sh) {
        for (let j = 0; j < 5; j++) {
          pen.globalAlpha = strength * 0.5 * chance(j, Math.trunc(time * 9))
          pen.fillStyle = '#8f9cc0'
          dot(pen, x + chance(j, Math.trunc(time * 7)) * W * 1.4 - 3, high - 2 - chance(j, Math.trunc(time * 5)) * 6)
        }
      }
    }
    pen.globalAlpha = 1
  },
} satisfies Record<string, Ascended>
