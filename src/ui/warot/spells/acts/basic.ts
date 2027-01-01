import { sounds } from '../../../feel/spellSounds'
import type { Acts, Stuck } from '../cast'
import { flames, heat, mist } from '../heat'
import { dust, pen, px, spot } from '../pen'
import { TAU, dart, ease, jitter, line2, ring, rock, star, streak, type Point } from '../shapes'

export const BASIC: Acts = {
  arrow: {
    async run(c) {
      const { to, ux, uy, aim, g } = c
      c.gates([[0.46, 17], [0.62, 13], [0.77, 9]])
      dust(c.ox, c.oy, 14, { v: 60, g: 0, l: 0.3, c: [g[3], g[2]] })
      sounds.draw()
      await c.step(c.full ? 300 : 190, (q, dt) => {
        c.back(dt, 5)
        c.open(q)
        const p = 13 * ease(q)
        dart(c.ox - ux * p + (q > 0.6 ? jitter(0.4) : 0), c.oy - uy * p, aim, g)
      })
      c.fire(7, 1.2)
      sounds.shoot('arrow')
      const p0 = [c.ox - ux * 13, c.oy - uy * 13]
      const bend = (to.x >= c.cx ? 1 : -1) * 5
      const at = (a: number): Point => {
        const b = 4 * a * (1 - a) * bend
        return [p0[0] + (to.x - p0[0]) * a - uy * b, p0[1] + (to.y - p0[1]) * a + ux * b]
      }
      const tr: Point[] = []
      await c.step(130, (q, dt) => {
        c.back(dt)
        const a = q ** 1.5
        c.pass(a)
        const [x, y] = at(a)
        const b = at(Math.min(1, a + 0.02))
        const d = at(Math.max(0, a - 0.02))
        tr.push([x, y])
        streak(tr, g)
        dart(x + ux * 4, y + uy * 4, Math.atan2(b[1] - d[1], b[0] - d[0]), g)
      })
      sounds.hit('arrow')
      c.table.knock(c.el, aim, 0.24, 55)
      c.table.pop(c.el)
      c.table.shake(4.5)
      await c.freeze(55)
      dust(to.x, to.y, 26, { a: aim + Math.PI, w: 2.6, v: 150, g: 180, l: 0.5, k: 2.5, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(520, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        tr.shift()
        if (tr.length > 1) streak(tr, g)
        pen.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1
        dart(n.x + ux * 4, n.y + uy * 4, aim + (q < 0.4 ? Math.sin(q * 110) * (1 - q / 0.4) * 0.07 : 0), g)
        pen.globalAlpha = 1
        if (q < 0.34) {
          star(to.x, to.y, q / 0.34, 34, g, 8, aim)
          ring(to.x, to.y, 8 + q * 110, 1, 0, g[3])
          ring(to.x, to.y, 7 + q * 110, 1, 0, g[2])
        }
      })
    },
  },
  arrows: {
    async run(c) {
      const { g } = c
      const E = c.table.foes()
      const P = E.map(spot)
      const N = 18
      const F = 420
      const L = Array.from({ length: N }, (_, i) => {
        const l = i % P.length
        const b = P[l]
        return { l, t0: i * 24, x0: c.cx + jitter(26), y0: c.oy + jitter(8), x1: b.x + jitter(b.w * 0.34), y1: b.y + jitter(b.h * 0.32), isShot: false, isIn: false }
      })
      const stuck: Stuck[] = []
      const seen = new Set<number>()
      sounds.draw()
      await c.step(c.full ? 240 : 150, (q, dt) => {
        c.back(dt, 6)
        L.slice(0, 9).forEach((d, i) => dart(d.x0, d.y0 + 14 * ease(q), -Math.PI / 2 + (i - 4) * 0.05, g))
      })
      c.fire(10, 2)
      const total = N * 24 + F + 60
      await c.step(total, (q, dt) => {
        c.back(dt, 3)
        const t = q * total
        L.forEach((d, i) => {
          const a = (t - d.t0) / F
          if (a < 0) return
          if (!d.isShot) {
            d.isShot = true
            if (i % 2 === 0) sounds.shoot('arrow')
          }
          if (a >= 1) {
            if (!d.isIn) {
              d.isIn = true
              stuck.push({ copy: E[d.l], x: d.x1, y: d.y1 })
              dust(d.x1, d.y1, 8, { v: 110, g: 160, l: 0.4, c: ['#fff', g[3], g[2]] })
              sounds.tick()
              c.table.knock(E[d.l], Math.PI / 2, seen.has(d.l) ? 0.05 : 0.2, seen.has(d.l) ? 0 : 40)
              if (!seen.has(d.l)) {
                seen.add(d.l)
                c.table.pop(E[d.l])
                c.table.shake(3.5)
              }
            }
            return
          }
          /** High over the screen, and down on the card. */
          const at = (u: number): Point => [d.x0 + (d.x1 - d.x0) * u, (1 - u) ** 2 * d.y0 - 140 * u * (1 - u) + u * u * d.y1]
          const u = a < 0.5 ? 0.5 * (2 * a) ** 0.8 : 1 - 0.5 * (2 - 2 * a) ** 0.75
          const p = at(u)
          const n = at(Math.min(1, u + 0.01))
          for (let j = 0; j < 6; j++) {
            const e = at(Math.max(0, u - 0.09 * j / 6))
            pen.globalAlpha = 0.75 * (1 - j / 6)
            pen.fillStyle = j < 2 ? g[3] : g[2]
            px(e[0] - 0.5, e[1] - 0.5, j < 3 ? 2 : 1, j < 3 ? 2 : 1)
          }
          pen.globalAlpha = 1
          dart(p[0], p[1], Math.atan2(n[1] - p[1], n[0] - p[0]), g)
        })
        c.stick(stuck)
      })
      await c.step(420, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        pen.globalAlpha = q > 0.6 ? (1 - q) / 0.4 : 1
        c.stick(stuck)
        pen.globalAlpha = 1
      })
    },
  },
  catapult: {
    gather(_, q, x, y) {
      if (q > 0.45) rock(x, y, Math.round(3 + 11 * ease((q - 0.45) / 0.55)), q * 3)
    },
    async run(c) {
      const { to, g } = c
      sounds.creak()
      await c.step(c.full ? 260 : 170, (q, dt) => {
        c.back(dt, 6)
        rock(c.ox + jitter(q), c.oy + 16 * ease(q), 14, 3 + q)
      })
      c.fire(16, 4)
      sounds.shoot('catapult')
      const x0 = c.ox
      const y0 = c.oy + 16
      const F = 430
      await c.step(F, (q, dt) => {
        c.back(dt)
        const a = q
        const x = x0 + (to.x - x0) * a
        const h = Math.sin(Math.PI * a ** 0.8)
        const y = y0 + (to.y - y0) * a - h * Math.min(70, to.y + 30)
        const r = Math.round(13 + 8 * h - (a > 0.8 ? (a - 0.8) * 8 : 0))
        pen.globalAlpha = 0.35
        pen.fillStyle = '#000'
        pen.beginPath()
        pen.ellipse(to.x + (x - to.x) * 0.6, to.y + (y0 - to.y) * (1 - a) * 0.4 + 6, r * (0.4 + 0.6 * a), r * 0.4, 0, 0, TAU)
        pen.fill()
        pen.globalAlpha = 1
        if (Math.random() < 0.9) mist('dirt', x, y + r * 0.5, { r: 5, m: 0.4, v: 0.5 })
        flames(dt, ['dirt'])
        rock(x, y, r, 3 + q * 9)
      })
      sounds.hit('rock')
      c.table.knock(c.el, Math.PI / 2, 0.12, 90, 0.72)
      c.table.pop(c.el)
      c.table.shake(11)
      c.table.others(c.el, 0.15)
      rock(to.x, to.y, 12, 1)
      await c.freeze(80)
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * TAU
        const v = 60 + Math.random() * 150
        heat('dirt', to.x, to.y + 8, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.6,
          r: 8 + Math.random() * 9,
          v: 0.8,
          m: 0.45 + Math.random() * 0.5,
          g: -25,
          k: 4,
          grow: 0.5
        })
      }
      const bits = Array.from({ length: 12 }, () => ({
        x: to.x,
        y: to.y,
        vx: jitter(130),
        vy: -60 - Math.random() * 150,
        r: 2 + Math.random() * 3 | 0,
        o: Math.random() * 6
      }))
      const cr = Array.from({ length: 9 }, (_, i) => {
        const P: Point[] = [[to.x, to.y + 4]]
        let a = i / 9 * TAU + jitter(0.2)
        for (let j = 0; j < 4; j++) {
          a += jitter(0.5)
          const p = P[j]
          P.push([p[0] + Math.cos(a) * (8 + Math.random() * 7), p[1] + Math.sin(a) * (6 + Math.random() * 5)])
        }
        return P
      })
      await c.step(760, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        pen.globalAlpha = q > 0.6 ? (1 - q) / 0.4 : 1
        cr.forEach((P) => {
          for (let j = 0; j < 4; j++) if (q * 14 > j) {
            line2(P[j], P[j + 1], j < 2 ? 3 : 2, '#0a0608')
            line2(P[j], P[j + 1], 1, j < 2 ? '#5a4a3c' : '#3a3029')
          }
        })
        pen.globalAlpha = 1
        flames(dt, ['dirt'])
        if (q < 0.25) star(to.x, to.y, q / 0.25, 52, g, 10, 0.3)
        bits.forEach((b) => {
          b.vy += 420 * dt
          b.x += b.vx * dt
          b.y += b.vy * dt
          if (q < 0.85) rock(b.x, b.y, b.r, b.o + q * 12)
        })
      })
    },
  },
}
