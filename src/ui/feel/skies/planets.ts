import { chance, dot, dust, easeOut, halo, howMany, kept, noise, part, ragged, sparks, stamp } from './pen'
import { areStill, flatRing, orb } from './orbs'
import { mix } from '../run'
import type { Scene } from './spot'

/* Nine of the Planets. The Black Hole and the Comet have files of their own, and so has the Supernova's arms. */

const SUITS = { cups: ['aaaaa', 'aaaaa', '.aaa.', '..a..', '.aaa.'], swords: ['..a..', '..a..', '..a..', '.aaa.', '..a..'], pentagrams: ['..a..', 'aaaaa', '.aaa.', '.a.a.', 'a...a'], wands: ['...aa', '...aa', '..a..', '.a...', 'a....'] }

/** Uranus rolls in from the right, and its number with it. How far it still has to go. */
export const uranusAway = (wide: number, R: number, come: number) => (1 - easeOut(part(come, 0, 0.96))) * (wide * 0.5 + R * 1.3)

export const PLANETS = {
  /** Rises out of the ground and turns red from the top. Then it drips. */
  'blood-moon'(pen, wide, high, time, strength, spot) {
    const { cx, R, come: g } = spot
    const up = easeOut(part(g, 0, 0.5))
    const cy = spot.cy + (1 - up) * high
    const f = easeOut(part(g, 0.42, 1))
    const beat = 0.85 + 0.15 * Math.sin(time * 2.1)
    dust(pen, wide, high, time, strength * (1 - 0.5 * f), '#ffc0b8')
    if (f > 0) halo(pen, cx, cy, R, '#ff1a24', strength * f * beat, 1.75)
    orb(pen, 'moon', cx, cy, R, time * 2, strength)
    if (f > 0) {
      orb(pen, 'blood-moon', cx, cy, R, time * 2, strength, { cut: [0, f < 1 ? f * 0.96 + 0.02 * Math.sin(time * 9) : 1] })
    }
    if (f < 1 && f > 0) {
      for (let i = 0; i < R * 2; i += 2) {
        const x = i - R
        const q = Math.sqrt(Math.max(0, R * R - x * x))
        const y = -R + f * 2 * R * 0.96
        const L = f > 0.05 ? 2 + 17 * noise(i * 5.3, 7) ** 2.2 : 0
        if (Math.abs(y) > q) continue
        pen.globalAlpha = strength
        pen.fillStyle = i % 6 ? '#a0101a' : '#e0202a'
        dot(pen, cx + x, cy + y, 2, Math.min(L, q - y))
      }
    }
    // it drips
    if (f >= 1) {
      for (let i = 0; i < 11; i++) {
        const P = 3.4 + chance(i) * 3
        const q = (time + chance(i, 1) * 9) % P / P
        const u = (chance(i, 2) - 0.5) * 1.7
        const x = cx + u * R * 0.86
        const y0 = cy + Math.sqrt(Math.max(0, 1 - (u * 0.86) ** 2)) * R
        const L = Math.min(1, q * 2.2) * (6 + R * 0.24 * chance(i, 3))
        const fall = q > 0.55 ? ((q - 0.55) / 0.45) ** 2 * high * 0.8 : 0
        pen.fillStyle = '#c0101c'
        pen.globalAlpha = strength * (q > 0.8 ? (1 - q) * 5 : 0.95)
        if (!fall) dot(pen, x, y0 - 2, 2, L)
        dot(pen, x - 0.5, y0 + L + fall - 2, 3, 3)
        pen.fillStyle = '#ff5a5a'
        dot(pen, x, y0 + L + fall - 2)
      }
    }
    pen.globalAlpha = 1
  },
  /** Rolls in from the side, with streaks of wind racing round it. */
  uranus(pen, wide, high, time, strength, spot) {
    const { cy, R, come: g, since: a } = spot
    const cx = spot.cx + uranusAway(wide, R, g)
    const spin = time * 5 + (a < 0 ? (1 - (1 - g) ** 2) * 640 : 640 + Math.min(1, a) * 20)
    dust(pen, wide, high, time, strength, '#d0ffe0')
    halo(pen, cx, cy, R, '#3fd07a', strength * 0.8, 1.45)
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 9; i++) {
        const r = R * (1.12 + 0.075 * i)
        const q = time * (1.1 - 0.06 * i) + i * 0.8
        const L = 1.5
        for (let j = 0; j < 46; j++) {
          const A = q + j / 46 * L
          const y = Math.sin(A)
          if (y > 0 !== (k === 1)) continue
          pen.globalAlpha = strength * (j / 46) ** 1.6 * 0.85 * (0.5 + 0.5 * easeOut(part(g, 0, 0.96)))
          pen.fillStyle = i % 3 ? '#a8ffca' : '#ffffff'
          dot(pen, cx + Math.cos(A) * r + y * R * 0.2, cy + y * r * 0.3 - Math.cos(A) * R * 0.26, j > 40 ? 2 : 1)
        }
      }
      if (!k) orb(pen, 'uranus', cx, cy, R, spin, strength, { tilt: 0.35 })
    }
    pen.globalAlpha = 1
  },
  /** Rises out of a sea, under slowly falling diamonds. */
  neptune(pen, wide, high, time, strength, spot) {
    const { cx, R, come: g, since: a } = spot
    const e = easeOut(part(g, 0.12, 1))
    const cy = spot.cy + (1 - e) * (high - spot.cy + R * 1.2)
    const sea = high * (spot.where === 'card' ? 0.72 : 0.76)
    dust(pen, wide, high, time, strength, '#c0d4ff')
    halo(pen, cx, cy, R, '#3f6fff', strength * 0.8 * e, 1.5)
    orb(pen, 'neptune', cx, cy, R, time * 4, strength, { tilt: -0.2 })
    // diamonds fall there. Slowly, turning
    for (let i = 0, n = howMany(wide, high, 0.42, 12, 44); i < n; i++) {
      const p = (time * (0.04 + 0.05 * chance(i)) + chance(i, 1)) % 1
      const x = chance(i, 2) * wide + Math.sin(time * 0.7 + i) * 4
      const Y = p * (high + 10) - 5
      const s = Math.abs(Math.sin(time * 1.6 + i * 1.4))
      const q = i % 5 === 0 ? 3 : 2
      pen.globalAlpha = strength * e * Math.min(1, p * 8)
      pen.fillStyle = s > 0.9 ? '#fff' : '#9fd0ff'
      for (let j = -q; j <= q; j++) {
        const W = Math.max(1, Math.round((q - Math.abs(j)) * 2 * s + 1))
        dot(pen, x - W / 2, Y + j, W, 1)
      }
    }
    for (let k = 0; k < 3; k++) {
      for (let x = 0; x < wide; x++) {
        const lift = a < 0 && g > 0.1 && g < 1 ? Math.exp(-(((x - cx) / (R * 1.3)) ** 2)) * R * 0.32 * Math.sin(3.14 * g) : 0
        const sp = a >= 0 && a < 2 ? Math.exp(-(((Math.abs(x - cx) - a * wide * 0.4) / 16) ** 2)) * (2 - a) * 7 : 0
        const y = sea + k * high * 0.07 + Math.sin(x * 0.045 + time * (1 + k * 0.35) + k * 2) * (4 - k) + Math.sin(x * 0.016 - time * 0.7) * 3 - lift - sp
        pen.globalAlpha = strength * (0.55 + 0.15 * k)
        pen.fillStyle = ['#1a2f9a', '#122278', '#0a1658'][k]
        dot(pen, x, y, 1, high - y + 1)
        pen.globalAlpha = strength * 0.9
        pen.fillStyle = k ? '#5f8cff' : '#c8e0ff'
        dot(pen, x, y)
      }
    }
    pen.globalAlpha = 1
  },
  /** Comes from far away and grows. Its four moons go round it, and there are storms on its dark side. */
  jupiter(pen, wide, high, time, strength, spot) {
    const { cx, cy, come: g } = spot
    const R = Math.max(2, spot.R * (0.02 + 0.98 * g ** 3.2))
    const big = spot.R > 70
    dust(pen, wide, high, time, strength, '#ffe0c0')
    if (R >= spot.R * 0.98) halo(pen, cx, cy, R, '#ff8a3a', strength * 0.75, big ? 1.22 : 1.4)
    const moon = (i: number, front: boolean) => {
      const r = R * (big ? 1.12 + 0.1 * i : 1.35 + 0.26 * i)
      const A = time * (0.42 - 0.07 * i) + i * 1.9
      const y = Math.sin(A)
      if (y > 0 !== front) return
      orb(pen, ['mercury', 'mars', 'moon', 'venus'][i], cx + Math.cos(A) * r, cy + y * r * (big ? 0.36 : 0.24) - (big ? R * 0.5 : 0), Math.max(1, Math.min(6, spot.R * 0.07) * (1 + 0.12 * y) * R / spot.R), time * 6, strength, { dim: 1 })
    }
    for (let i = 0; i < 4; i++) moon(i, false)
    orb(pen, 'jupiter', cx, cy, R, time * 3.2, strength, { tilt: -0.06 })
    // storms on the dark side
    for (let i = 0; i < 3; i++) {
      const P = 3.1 + i * 1.3
      const q = (time + i * 1.7) % P
      if (q > 0.22 || g < 1) continue
      const z = Math.floor((time + i * 1.7) / P) + i * 9
      let x = cx + R * (0.1 + 0.55 * chance(z))
      let y = cy + R * (-0.5 + 1 * chance(z, 1)) * (big ? 0.5 : 1)
      pen.globalAlpha = strength * (q % 0.09 < 0.05 ? 1 : 0.35)
      pen.fillStyle = '#fff6d0'
      for (let j = 0; j < 9; j++) {
        dot(pen, x, y, 2, 2)
        x += (chance(z, j + 5) - 0.4) * 5
        y += 2.4
      }
    }
    for (let i = 0; i < 4; i++) moon(i, true)
    pen.globalAlpha = 1
  },
  /** The rings are drawn round it by a light, and dust runs along them. */
  saturn(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g } = spot
    const p = easeOut(part(g, 0, 0.4))
    const sw = part(g, 0.34, 1)
    const T = -0.5
    const F = 0.27
    const q = Math.ceil(R * 2.35)
    const ring = (k: number) => kept('ring' + k, q * 2 + 1, q * 2 + 1, (pen) => {
      const c = Math.cos(T)
      const s = Math.sin(T)
      for (let j = -q; j <= q; j++) {
        for (let i = -q; i <= q; i++) {
          const u = i * c + j * s
          const v = (-i * s + j * c) / F
          const r = Math.hypot(u, v) / R
          if (r < 1.3 || r > 2.3 || v > 0 !== !!k || (r > 1.86 && r < 1.94)) continue
          const n = noise(r * 170, 9)
          const d = ragged(i, j)
          if (n < 0.2 && d > 0.4) continue
          pen.fillStyle = n > 0.72 ? '#ecd8ff' : n > 0.45 ? '#bb93ea' : n > 0.25 ? '#8f62cc' : '#5f3a9c'
          pen.globalAlpha = r > 2.2 ? 0.6 : 0.95
          pen.fillRect(i + q, j + q, 1, 1)
        }
      }
    })
    const put = (k: number) => {
      if (sw <= 0 || (areStill() && !k)) return
      pen.save()
      if (sw < 1) {
        pen.beginPath()
        pen.moveTo(cx, cy)
        pen.arc(cx, cy, q * 1.5, -2.2, -2.2 + 6.2832 * sw)
        pen.closePath()
        pen.clip()
      }
      pen.globalAlpha = strength
      if (areStill()) {
        flatRing(pen, cx, cy, R)
      } else pen.drawImage(ring(k), Math.round(cx) - q, Math.round(cy) - q)
      pen.restore()
    }
    const grains = (k: number) => {
      if (areStill() && !k) return
      const c = Math.cos(T)
      const s = Math.sin(T)
      for (let i = 0; i < 54; i++) {
        const r = R * (1.32 + 0.96 * chance(i))
        const A = time * (0.5 - 0.18 * chance(i)) + chance(i, 1) * 6.283
        const v = Math.sin(A)
        if (v > 0 !== !!k || (sw < 1 && chance(i, 2) > sw)) continue
        const u = Math.cos(A) * r
        const V = v * r * F
        pen.globalAlpha = strength * (0.5 + 0.5 * Math.sin(time * 3 + i))
        pen.fillStyle = i % 4 ? '#ffe9ff' : '#ffd86a'
        dot(pen, cx + u * c - V * s, cy + u * s + V * c, i % 9 ? 1 : 2, i % 9 ? 1 : 2)
      }
    }
    dust(pen, wide, high, time, strength, '#e8d0ff')
    halo(pen, cx, cy, R * p, '#a050e0', strength * 0.7 * p, 1.4)
    put(0)
    grains(0)
    orb(pen, 'saturn', cx, cy, R * p, time * 3, strength, { tilt: T })
    put(1)
    grains(1)
    if (sw > 0 && sw < 1) {
      const A = -2.2 + 6.2832 * sw
      const c = Math.cos(T)
      const s = Math.sin(T)
      for (let i = 0; i < 10; i++) {
        const r = R * (1.35 + 0.09 * i)
        const u = Math.cos(A - T) * r
        const V = Math.sin(A - T) * r * F
        pen.globalAlpha = strength
        pen.fillStyle = '#fff'
        dot(pen, cx + u * c - V * s, cy + u * s + V * c, 2, 2)
      }
    }
    pen.globalAlpha = 1
  },
  /** Shows through a sandstorm, which never quite leaves the ground. */
  mars(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g } = spot
    const st = 1 - part(g, 0.35, 1)
    const lo = spot.where === 'reveal' ? 0.16 : 0.3
    dust(pen, wide, high, time, strength * (1 - st), '#ffd0b0')
    halo(pen, cx, cy, R, '#ff5a2a', strength * 0.8 * (1 - st), 1.45)
    orb(pen, 'mars', cx, cy, R, time * 4, strength, { tilt: 0.12 })
    for (const [i, r] of [[0, 1.42], [1, 1.8]]) {
      const A = time * (0.9 - 0.4 * i) + i * 2.6
      orb(pen, 'mercury', cx + Math.cos(A) * R * r, cy + Math.sin(A) * R * r * 0.2, Math.max(1, R * (0.07 - 0.02 * i)), time * 9, strength * (1 - st), { dim: Math.sin(A) < 0 ? 2 : 1 })
    }
    // the storm that has to blow over first. Some of it never leaves the ground
    for (let y = 0; y < high; y += 3) {
      const u = y / high
      const ground = part(u, 1 - lo, 1)
      if (!st && !ground) continue
      for (let x = -6; x < wide; x += 6) {
        const f = x + time * (60 + 50 * u + 90 * st)
        const v = noise(f * 0.33 + Math.sin(y * 0.08) * 9, y * 0.28 + time * 1.5) * 0.7 + noise(f * 1.15, y * 0.8 + 17) * 0.5 + st * 0.75 + ground * 0.32 - 0.62
        if (v < 0.12) continue
        const k = Math.min(5, Math.trunc(v * 8))
        pen.globalAlpha = strength * Math.min(0.9, v * 1.5) * (st > 0 ? Math.max(ground, Math.min(1, st * 1.6)) : ground)
        pen.fillStyle = ['#3a1010', '#5e1a14', '#8a2c18', '#b8441e', '#de6a2e', '#ffa05a'][k]
        dot(pen, x + y * 7 % 5, y, 8, 3)
      }
    }
    pen.globalAlpha = 1
    sparks(pen, wide, high, time, strength * 0.8, ['#ff9a5a', '#ffcf9a'], howMany(wide, high, 0.4, 10, 40), 0.7)
  },
  /** Splinters of ice come from everywhere and make it. The ones left over never settle. */
  pluto(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g, since: a } = spot
    const on = part(g, 0.86, 1)
    dust(pen, wide, high, time, strength, '#c8f4ff', 1.8)
    if (on > 0) {
      halo(pen, cx, cy, R, '#3fb8ff', strength * on * 0.8, 1.6)
      orb(pen, 'pluto', cx, cy, R, time * 2.4, strength * (on > 0.4 ? 1 : on * 2.4), { tilt: 0.3 })
    }
    // splinters of ice. They come from everywhere and make it, and the ones left over never settle
    for (let i = 0, n = spot.where === 'card' ? 26 : 60; i < n; i++) {
      const A = chance(i) * 6.283 + time * (0.05 + 0.1 * chance(i, 1)) * (i % 2 ? 1 : -1)
      const far = R * (1.25 + 1.6 * chance(i, 2))
      const away = Math.max(wide, high) * (0.7 + 0.5 * chance(i, 3))
      const k = easeOut(part(g, chance(i, 4) * 0.3, 0.9))
      const r = a < 0 ? mix(away, R * 0.8 * chance(i, 5), k) : mix(R * 0.8, far, Math.min(1, a * 1.4))
      const x = cx + Math.cos(A) * r
      const y = cy + Math.sin(A) * r * 0.8
      const s = Math.trunc(2 + 3 * chance(i, 6))
      const q = time * (0.6 + chance(i, 7)) + i
      const cs = Math.cos(q)
      const sn = Math.sin(q)
      for (let j = -s; j <= s; j++) {
        const W = Math.max(1, Math.round((s - Math.abs(j)) * 0.7))
        pen.globalAlpha = strength * 0.92
        pen.fillStyle = j < 0 ? '#e8fbff' : i % 4 ? '#7fd8f8' : '#ff8ab0'
        dot(pen, x + cs * j, y + sn * j, W, W)
      }
    }
    if (on > 0 && on < 1) {
      pen.globalAlpha = strength * (1 - on)
      pen.fillStyle = '#fff'
      pen.fillRect(0, 0, wide, high)
    }
    pen.globalAlpha = 1
  },
  /** The whole sky flips over. On one side it rains, on the other it rains upwards. */
  venus(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g } = spot
    const f = easeOut(part(g, 0.1, 1))
    const fl = -Math.cos(3.1416 * f)
    pen.save()
    if (g < 1) {
      pen.translate(0, cy)
      pen.scale(1, Math.abs(fl) < 0.06 ? 0.06 * Math.sign(fl || 1) : fl)
      pen.translate(0, -cy)
    }
    dust(pen, wide, high, time, strength, '#ffeec0')
    halo(pen, cx, cy, R, '#ffb03a', strength * 0.8, 1.5)
    orb(pen, 'venus', cx, cy, R, -time * 4, strength, { tilt: 0.1 })
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1
      const y = cy + (chance(i) - 0.5) * R * 2.6
      const L = R * (0.8 + chance(i, 1))
      const x = ((time * (6 + 7 * chance(i, 2)) * s + chance(i, 3) * wide * 1.6) % (wide + L * 2) + wide + L * 2) % (wide + L * 2) - L
      for (let j = 0; j < L; j += 2) {
        const v = noise(j * 3 + i * 50, time * 3 + i * 9)
        const q = Math.sin(j / L * 3.14)
        if (v * q < 0.2) continue
        pen.globalAlpha = strength * 0.5 * q
        pen.fillStyle = v > 0.6 ? '#fff0c0' : '#e8a83a'
        dot(pen, x + j, y + Math.sin(j * 0.12 + time + i) * 2.4, 3, v > 0.55 ? 2 : 1)
      }
    }
    // everything the other way round: on one side it rains, on the other it rains upwards
    for (let i = 0, n = howMany(wide, high, 0.6, 16, 60); i < n; i++) {
      const x = chance(i) * wide
      const dn = x > cx
      const p = (time * (0.07 + 0.08 * chance(i, 1)) + chance(i, 2)) % 1
      const Y = (dn ? p : 1 - p) * (high + 8) - 4
      pen.globalAlpha = strength * 0.85 * Math.min(1, p * 6) * Math.min(1, (1 - p) * 6)
      pen.fillStyle = '#ffd86a'
      dot(pen, x, Y, 1, 3)
      pen.fillStyle = '#fff6d8'
      dot(pen, x, dn ? Y + 3 : Y - 1)
    }
    pen.restore()
    pen.globalAlpha = 1
  },
  /** Drops of metal flow together. Suits that will not stay what they are go round it. */
  mercury(pen, wide, high, time, strength, spot) {
    const { cx, cy, R, come: g, since: a } = spot
    const on = part(g, 0.8, 1)
    dust(pen, wide, high, time, strength, '#e8ecf4')
    const x = spot.where === 'card' ? 8 : wide * 0.04
    const y = high * 0.12
    const L = Math.min(wide, high) * 0.5
    for (let i = 0; i < 16; i++) {
      const A = i / 16 * 6.283 + time * 0.05
      for (let r = 4; r < L * (i % 2 ? 0.6 : 1); r += 2) {
        pen.globalAlpha = strength * 0.4 * (1 - r / L)
        pen.fillStyle = '#fff4d0'
        dot(pen, x + Math.cos(A) * r, y + Math.sin(A) * r)
      }
    }
    halo(pen, x, y, 8, '#ffe08a', strength, 3)
    pen.globalAlpha = strength
    pen.fillStyle = '#fffbe8'
    for (let j = -6; j <= 6; j++) {
      const W = Math.sqrt(36 - j * j)
      dot(pen, x - W, y + j, W * 2 + 1, 1)
    }
    const blob = (x: number, y: number, r: number) => {
      for (let j = -r; j <= r; j++) {
        const W = Math.sqrt(Math.max(0, r * r - j * j))
        pen.globalAlpha = strength
        pen.fillStyle = j < -r * 0.3 ? '#f4f6fa' : j < r * 0.4 ? '#b4bcc8' : '#6a7280'
        dot(pen, x - W, y + j, W * 2 + 1, 1)
      }
      pen.fillStyle = '#fff'
      dot(pen, x - r * 0.4, y - r * 0.5, Math.max(1, r * 0.3), 1)
    }
    if (on > 0) {
      halo(pen, cx, cy, R, '#c8d4e8', strength * on * 0.7, 1.4)
      orb(pen, 'mercury', cx, cy, R, time * 7, strength, {})
    }
    if (a < 0) {
      for (let i = 0; i < 30; i++) {
        const k = easeOut(part(g, chance(i) * 0.35, 0.9))
        const A = chance(i, 1) * 6.283 + k * 5
        const r = (1 - k) * Math.max(wide, high) * 0.65
        const s = 2 + R * 0.13 * chance(i, 2) * (1 + k)
        if (r > R * 0.2) blob(cx + Math.cos(A) * r, cy + Math.sin(A) * r * 0.8, Math.trunc(s))
      }
    }
    if (a < 0 && on < 1 && g > 0.3) {
      const r = R * part(g, 0.3, 0.86) * (1 + 0.06 * Math.sin(time * 14))
      if (r > 2) orb(pen, 'mercury', cx, cy, r, time * 30, strength, { dim: -1 })
    }
    // drops that run round it, and the suits that will not stay what they are
    if (a >= 0) {
      for (let i = 0; i < 9; i++) {
        const A = time * (0.8 + 0.3 * chance(i)) + i * 0.7
        const r = R * (1.3 + 0.5 * chance(i, 1))
        if (Math.sin(A) > -0.2) blob(cx + Math.cos(A) * r, cy + Math.sin(A) * r * 0.36, 1 + i % 3)
      }
      const K = Object.values(SUITS)
      const col = ['#e8ecf4', '#a8b4c8']
      for (let i = 0; i < 8; i++) {
        const q = time * 0.9 + i * 0.37
        const k = Math.floor(q)
        const f = q - k
        const A = i / 8 * 6.283 + time * 0.1
        const x = cx + Math.cos(A) * Math.min(wide * 0.42, R * 2.5)
        const y = cy + Math.sin(A) * Math.min(high * 0.42, R * 1.9)
        pen.globalAlpha = strength * Math.min(1, a) * (f < 0.12 || f > 0.9 ? 0.25 : 0.9)
        stamp(pen, K[(k * 7 + i * 3) % 4], x, y, { a: f < 0.2 ? '#fff' : col[i % 2] }, spot.where === 'card' ? 1 : 2)
      }
    }
    pen.globalAlpha = 1
  },
} satisfies Record<string, Scene>
