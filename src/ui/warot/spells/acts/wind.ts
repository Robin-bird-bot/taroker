import { later } from '../../../feel/run'
import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat } from '../heat'
import { dust, SCALE, spot, WIDE } from '../pen'
import { TAU, clamp, funnel, io, jitter, middleOf, ribbon, zigzag, type Point } from '../shapes'

export const WIND: Acts = {
  gale: {
    async run(c) {
      const { to, g } = c
      c.fire(7, 1.5)
      sounds.shoot('wind')
      const L = Array.from({ length: 7 }, (_, i) => ({
        o: (i - 3) * to.h * 0.19,
        w: 3 + i * 5 % 4 * 1.6,
        d: i * 4 % 7 * 0.05,
        f: jitter(1),
        a: 4 + Math.random() * 4
      }))
      const xl = to.x - Math.min(WIDE * 0.4, 130)
      const xr = WIDE + 30
      const P = (l: { o: number; f: number; a: number }) => (u: number): Point => {
        const yy = to.y + l.o
        if (u < 0.42) {
          const s = u / 0.42
          const t_ = 1 - s
          const curve = (a: number, b: number, d: number, e: number) => t_ ** 3 * a + 3 * t_ * t_ * s * b + 3 * t_ * s * s * d + s ** 3 * e
          return [curve(c.ox - 20, xl - 10, xl - 60, xl + 20), curve(c.oy + l.o * 0.5, c.oy + l.o * 0.3, yy + 4, yy)]
        }
        const k = (u - 0.42) / 0.58
        return [xl + 20 + (xr - xl) * k, yy + Math.sin(k * 8 + l.f * 3) * l.a * Math.min(1, k * 5)]
      }
      let isBlown = false
      let isBack = false
      await c.step(900, (q, dt) => {
        c.back(dt, 3, 1 - 0.4 * q)
        L.forEach((l) => ribbon(P(l), q * 1.9 - l.d, 240, l.w, g))
        L.forEach((l) => ribbon(P(l), q * 1.9 - l.d - 0.5, 240, l.w * 0.8, g))
        if (q < 0.7) dust(to.x - WIDE * 0.4 * (1 - q), to.y + jitter(to.h * 0.6), 2, { a: 0, w: 0.3, v: 260, g: 0, l: 0.5, k: 0.5, c: ['#fff', g[2], g[1]] })
        if (q > 0.27 && !isBlown) {
          isBlown = true
          c.table.others(c.el, 0.06)
          c.table.shake(3)
          c.table.toHand(c.el, 320)
        }
        if (q > 0.62 && !isBack) {
          isBack = true
          sounds.fling()
          c.table.fromHand(c.el, 300)
        }
      })
    },
  },
  windbolt: {
    async run(c) {
      const { to, g } = c
      c.fire(12, 3)
      sounds.shoot('wind')
      await c.step(360, (q, dt, t) => {
        c.back(dt)
        const a = io(q)
        const x = c.ox + (to.x - c.ox) * a
        const y = c.oy + (to.y - c.oy) * a
        funnel(x, y + to.h * 0.5 * a + 14, 24 + to.h * 1.1 * a, 9 + 20 * a, t, 1, g)
        if (Math.random() < 0.9) dust(x + jitter(20), y + 20, 2, { v: 50, g: -30, l: 0.5, c: [g[3], g[2], g[1]] })
      })
      sounds.hit('wind')
      c.table.shake(3)
      c.table.others(c.el, 0.04)
      c.table.whirl(c.el, 480)
      later(480, () => {
        sounds.fling()
        c.table.shake(2.5)
        c.table.toHand(c.el, 300)
      })
      await c.step(860, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const u = q < 0.62 ? 1 : 1 - (q - 0.62) / 0.38
        if (u > 0) funnel(to.x, to.y + to.h * 0.5 + 14, 24 + to.h * 1.1, 29 + 8 * Math.sin(clamp(q / 0.62) * Math.PI), t, u, g)
        if (q < 0.62) for (let i = 0; i < 2; i++) {
          const b = Math.random() * TAU
          dust(to.x + Math.cos(b) * 50, to.y + Math.sin(b) * 30, 1, { a: b + 2.2, w: 0.3, v: 130, g: -60, l: 0.4, c: [g[3], g[2], g[1]] })
        }
      })
    },
  },
  windstorm: {
    async run(c) {
      const { g } = c
      const E = c.table.foes()
      const m = middleOf(E.map(spot))
      const l = spot(E[0])
      const r = spot(E.at(-1)!)
      const W = (r.x - l.x) / 2 + m.w * 0.55
      const ft = m.y + m.h * 0.5 + 16
      c.fire(14, 4)
      sounds.shoot('storm')
      const cloud = (q: number) => {
        for (let i = 0; i < 2; i++) heat('cloud', m.x + jitter(W * 1.25), 6 + Math.random() * 8, {
          vx: jitter(40),
          vy: 0,
          r: 12 + Math.random() * 9,
          v: 0.6 * q,
          m: 0.5,
          g: 0,
          grow: 0.3
        })
      }
      await c.step(400, (q, dt, t) => {
        c.back(dt, 4)
        const a = io(q)
        cloud(q)
        flames(dt, ['cloud'])
        funnel(c.ox + (m.x - c.ox) * a, c.oy + (ft - c.oy) * a, 30 + (ft - 4) * a * 0.96, 12 + W * a, t, 1, g)
      })
      sounds.hit('wind')
      c.table.flash('#dffcff', 0.25)
      c.table.shake(6)
      const o = c.table.orbit(E, W * SCALE, 900)
      await c.step(900, (q, dt, t) => {
        c.back(dt, 3)
        cloud(1)
        flames(dt, ['cloud'])
        funnel(m.x + Math.sin(t / 150) * 6, ft, ft - 3, 12 + W * (1 + 0.06 * Math.sin(t / 90)), t, 1, g)
        for (let i = 0; i < 3; i++) {
          const b = Math.random() * TAU
          dust(m.x + Math.cos(b) * W, m.y + Math.sin(b) * 30, 1, { a: b + 2.2, w: 0.3, v: 190, g: -70, l: 0.45, c: ['#fff', g[2], g[1]] })
        }
        if (Math.random() < 0.1) c.table.shake(2.5)
        if (q > 0.3 && q < 0.36 || q > 0.66 && q < 0.7) {
          zigzag(m.x + jitter(W * 0.4), 4, m.x + jitter(W * 0.7), m.y + jitter(20), g, 1, 10)
        }
      })
      await o
      sounds.fling()
      c.table.shake(5)
      E.forEach((e, i) => {
        c.table.toHand(e, 260, true)
        later(300 + i * 90, () => {
          sounds.tick()
          c.table.fromHand(e, 280)
        })
      })
      await c.step(820, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const u = 1 - q * 1.6
        if (u > 0) funnel(m.x, ft, ft - 3, 12 + W * (1 + q * 0.5), t, u, g)
        flames(dt, ['cloud'])
      })
    },
  },
}
