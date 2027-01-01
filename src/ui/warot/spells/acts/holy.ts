import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { dust, pen, px, spot } from '../pen'
import { emblem } from '../pictures'
import { TAU, clamp, ease, flat, io, jitter, line2, pillar, ring, star, type Point } from '../shapes'

export const HOLY: Acts = {
  holylight: {
    pre: () => sounds.choir(),
    async run(c) {
      const { to, g } = c
      c.fire(9, 2)
      sounds.shoot('holy')
      await c.step(230, (q, dt, t) => {
        c.back(dt, 5)
        const y = c.oy * (1 - io(q))
        pillar(c.ox, c.oy, 44, 1, g, t, y)
      })
      await c.step(200, (q, dt, t) => {
        c.back(dt, 4)
        pillar(c.ox, c.oy, 44 * (1 - q), 1, g, t)
        const y = (to.y + to.h * 0.55) * q * q
        pillar(to.x, y, to.w * 1.35, 1, g, t)
      })
      sounds.hit('holy')
      c.table.cleanse(c.el)
      c.table.shake(6)
      c.table.flash('#fff6d0', 0.45)
      dust(to.x, to.y, 40, { a: -1.57, w: 2.4, v: 170, g: -30, l: 0.8, r: 20, c: ['#ff8a7a', '#e8302a', '#a81e2c', '#5e1010'] })
      dust(to.x, to.y + to.h * 0.5, 36, { a: -1.57, w: 3, v: 150, g: 60, l: 0.7, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(1e3, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const w = q < 0.65 ? 1 : 1 - (q - 0.65) / 0.35
        pillar(to.x, to.y + to.h * 0.55, to.w * 1.35 * (1 + 0.05 * Math.sin(t / 60)), w, g, t)
        pen.globalAlpha = clamp(1 - q * 1.6)
        flat(to.x, to.y + to.h * 0.5, to.w * (0.7 + q * 1.5), g)
        pen.globalAlpha = 1
        flat(to.x, to.y + to.h * 0.5, to.w * 0.75 * w, g)
        if (q < 0.8 && Math.random() < 0.7) dust(to.x + jitter(to.w * 0.6), Math.random() * to.y, 1, {
          a: 1.57,
          w: 0.3,
          v: 40,
          g: 20,
          l: 0.8,
          c: ['#fff', g[3], g[2]]
        })
        if (q < 0.7) {
          const u = q / 0.7
          emblem('holylight', to.x, to.y, Math.max(1, Math.round(to.w / 34)), u < 0.2 ? u * 5 : u > 0.6 ? (1 - u) / 0.4 : 1)
        }
      })
    },
  },
  holybolt: {
    pre: () => sounds.choir(),
    hide: 0.7,
    async run(c) {
      const { to, ux, uy, g } = c
      c.gates([[0.46, 20], [0.62, 15], [0.77, 11]])
      const spark = (x: number, y: number, R: number, t: number) => {
        for (let i = 0; i < 8; i++) {
          const A = t / 300 + i / 8 * TAU
          const l = R * (i % 2 ? 0.5 : 1)
          for (let d = 0; d < l; d += 0.7) {
            const w = Math.max(1, Math.round((1 - d / l) * 4))
            pen.fillStyle = d < l * 0.45 ? '#fff' : d < l * 0.75 ? g[2] : g[1]
            px(x + Math.cos(A) * d - w / 2, y + Math.sin(A) * d - w / 2, w, w)
          }
        }
      }
      await c.step(c.full ? 280 : 180, (q, dt, t) => {
        c.back(dt, 5)
        c.open(q)
        spark(c.ox - ux * 8 * q, c.oy - uy * 8 * q, 6 + 22 * ease(q), t)
      })
      c.fire(12, 3)
      sounds.shoot('holy')
      const beam = (p: Point, k: number) => {
        for (const [w, cl, a] of [[15, g[0], 0.3], [10, g[1], 0.45], [6, g[2], 0.8], [2, '#ffffff', 1]] as const) {
          pen.globalAlpha = a * k
          line2([c.ox, c.oy], p, Math.max(1, Math.round(w * k)), cl)
        }
        pen.globalAlpha = 1
      }
      await c.step(150, (q, dt, t) => {
        c.back(dt)
        const a = q ** 1.4
        const p: Point = [c.ox + (to.x - c.ox) * a, c.oy + (to.y - c.oy) * a]
        c.pass(a)
        beam(p, 1)
        spark(p[0], p[1], 26, t)
        dust(p[0], p[1], 3, { v: 80, g: 0, l: 0.5, c: ['#fff', g[2], g[1]] })
      })
      sounds.hit('holy')
      c.table.shake(7)
      c.table.others(c.el, 0.06)
      c.table.flash('#fff6d0', 0.35)
      c.table.flip(c.el)
      dust(to.x, to.y, 50, { v: 210, g: 120, l: 0.7, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(1050, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.2) beam([to.x, to.y], 1 - q / 0.2)
        const n = spot(c.el)
        const f = q > 0.75 ? (1 - q) / 0.25 : 1
        const R = to.h * 0.62
        for (let i = 0; i < 14; i++) {
          const A = t / 1500 + i / 14 * TAU
          const r1 = R * 1.5 * ease(clamp(q * 5)) * f
          for (let d = R * 0.86; d < r1; d += 1) {
            pen.fillStyle = d < R * 1.1 ? g[3] : d < R * 1.3 ? g[2] : g[1]
            const w = i % 2 ? 1 : 2
            px(n.x + Math.cos(A) * d * 0.86, n.y + Math.sin(A) * d, w, w)
          }
        }
        if (q < 0.18) {
          star(to.x, to.y, q / 0.18, 60, g, 12, 0.1)
          ring(to.x, to.y, 12 + q * 260, 1, 0, g[3])
        }
      })
    },
  },
  ward: {
    pre: () => sounds.choir(),
    async run(c) {
      const { to, g } = c
      const z = Math.max(2, Math.round(to.h * 1.12 / 28))
      /** The sign of the spell, dot by dot: its edge, and more faintly what is inside. */
      const { dots } = c
      const M = dots.flatMap((row, j) => [...row].flatMap((dot, i) => {
        const isEdge = dot === '#'
        if (!isEdge && !(row.includes('#') && i > row.indexOf('#') && i < row.lastIndexOf('#'))) return []
        const a = Math.random() * TAU
        return [{
          x: to.x + (i - 13.5) * z,
          y: to.y + (j - 13.5) * z,
          sx: c.ox + Math.cos(a) * 50,
          sy: c.oy + Math.sin(a) * 50,
          isEdge,
          d: Math.random() * 0.35 + (27 - j) / 27 * 0.2,
          isLit: isEdge && (dots[j - 1]?.[i] !== '#' || row[i - 1] !== '#'),
        }]
      }))
      c.fire(6, 1.5)
      sounds.shoot('holy')
      await c.step(520, (q, dt) => {
        c.back(dt, 4)
        M.forEach((m) => {
          const a = clamp((q - m.d) / (1 - 0.55))
          if (a <= 0) return
          const u = io(a)
          const x = m.sx + (m.x - m.sx) * u + Math.sin(u * Math.PI) * 14 * (m.sx > c.ox ? 1 : -1)
          const y = m.sy + (m.y - m.sy) * u
          pen.globalAlpha = m.isEdge ? 1 : 0.32
          pen.fillStyle = m.isEdge ? m.isLit ? '#fff' : g[2] : g[2]
          px(x - z / 2, y - z / 2, z, z)
        })
        pen.globalAlpha = 1
      })
      sounds.hit('ward')
      c.table.pulse(c.el)
      c.table.pop(c.el)
      c.table.shake(5)
      c.table.flash('#fff6d0', 0.3)
      dust(to.x, to.y, 36, { v: 170, g: 0, l: 0.6, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(1e3, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const a = q > 0.72 ? (1 - q) / 0.28 : 1
        const sh = (q - 0.12) / 0.3
        M.forEach((m) => {
          pen.globalAlpha = a * (m.isEdge ? 1 : 0.32)
          const gl = sh > 0 && sh < 1 && Math.abs((m.x - to.x + m.y - to.y) / (to.h * 1.1) - (sh * 2.4 - 1.2)) < 0.16
          pen.fillStyle = q < 0.06 || gl ? '#fff' : m.isEdge ? m.isLit ? g[3] : g[2] : g[2]
          px(m.x - z / 2, m.y - z / 2, z, z)
        })
        pen.globalAlpha = 1
        if (q < 0.3) {
          ring(to.x, to.y, to.h * 0.6 + q * 110, 1, 0, g[3])
          ring(to.x, to.y, to.h * 0.6 + q * 110 - 1, 1, 0, g[2])
        }
      })
    },
  },
}
