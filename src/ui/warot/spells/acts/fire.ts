import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat, hot, mist, core } from '../heat'
import { dust, spot } from '../pen'
import { emblem } from '../pictures'
import { TAU, clamp, ease, jitter, middleOf, ring, star } from '../shapes'

export const FIRE: Acts = {
  firebolt: {
    hide: 0.55,
    gather(_, q, x, y, dt, t) {
      if (q <= 0.3) return
      const u = (q - 0.3) / 0.7
      for (let i = 0; i < 3; i++) {
        const b = Math.random() * TAU
        const Q = 30 + Math.random() * 16
        heat('fire', x + Math.cos(b) * Q, y + Math.sin(b) * Q, {
          vx: -Math.cos(b) * 110 - Math.sin(b) * 60,
          vy: -Math.sin(b) * 110 + Math.cos(b) * 60,
          r: 5,
          v: 0.7,
          m: 0.28,
          g: 0,
          k: 0.5
        })
      }
      flames(dt, ['fire'], core(x, y, 4 + 15 * u, t))
    },
    pre: () => sounds.gather(),
    async run(c) {
      const { to, ux, uy, aim, g } = c
      c.gates([[0.44, 25], [0.6, 20], [0.75, 15]])
      await c.step(c.full ? 300 : 190, (q, dt, t) => {
        c.back(dt, 5)
        c.open(q)
        const p = 9 * ease(q)
        flames(dt, ['fire'], core(c.ox - ux * p, c.oy - uy * p, 19 + 2 * Math.sin(t / 40), t))
      })
      c.fire(12, 3)
      sounds.shoot('firebolt')
      await c.step(300, (q, dt, t) => {
        c.back(dt)
        const a = q ** 1.7
        c.pass(a)
        const x = c.ox - ux * 9 + (to.x - c.ox + ux * 9) * a
        const y = c.oy - uy * 9 + (to.y - c.oy + uy * 9) * a
        for (let i = 0; i < 7; i++) {
          const w = jitter(11)
          heat('fire', x - uy * w - ux * 4, y + ux * w - uy * 4, {
            vx: -ux * 90 + jitter(25),
            vy: -uy * 90 + jitter(25),
            r: 6 + Math.random() * 6,
            v: 0.75,
            m: 0.2 + Math.random() * 0.28,
            g: -20,
            k: 1.5
          })
        }
        if (Math.random() < 0.8) heat('smoke', x - ux * 16 + jitter(6), y - uy * 16, { r: 8, v: 0.6, m: 0.7, grow: 0.8, g: -30 })
        dust(x, y, 2, { a: aim + Math.PI, w: 1.2, v: 90, g: 30, l: 0.6, r: 14, c: [g[3], g[2], g[1], g[0]] })
        flames(dt, ['smoke', 'fire'], core(x, y, 19 + 2 * Math.sin(t / 35), t))
      })
      sounds.hit('firebolt')
      c.table.knock(c.el, aim, 0.42, 80, 0.8)
      c.table.pop(c.el)
      c.table.scorch(c.el)
      c.table.shake(10)
      c.table.flash('#fff3d0')
      c.table.others(c.el, 0.16)
      await c.freeze(80)
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * TAU
        const v = 60 + Math.random() * 230
        heat('fire', to.x + Math.cos(a) * 5, to.y + Math.sin(a) * 5, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.92,
          r: 9 + Math.random() * 11,
          v: 0.9,
          m: 0.28 + Math.random() * 0.42,
          g: -70,
          k: 5
        })
      }
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * TAU
        const v = 40 + Math.random() * 130
        heat('smoke', to.x, to.y, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 20,
          r: 10 + Math.random() * 9,
          v: 0.7,
          m: 0.8 + Math.random() * 0.6,
          grow: 0.7,
          g: -55,
          k: 3
        })
      }
      dust(to.x, to.y, 60, { v: 260, g: 240, l: 1, k: 2, c: ['#fff', g[3], g[2], g[1], g[0]] })
      await c.step(900, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        if (q < 0.8) for (let i = 0; i < 3; i++) heat('fire', n.x + jitter(to.w * 0.43), n.y + to.h * (0.48 - Math.random() * 0.25), {
          vy: -30 - Math.random() * 40,
          r: (5 + Math.random() * 6) * (1 - q * 0.55),
          v: 0.75,
          m: 0.22 + Math.random() * 0.25,
          g: -90
        })
        if (Math.random() < 0.35) heat('smoke', n.x + jitter(to.w * 0.3), n.y - to.h * 0.3, { vy: -20, r: 7, v: 0.55, m: 0.8, grow: 0.8, g: -40 })
        flames(dt, ['smoke', 'fire'])
        if (q < 0.3) {
          const u = q / 0.3
          const R = 14 + u * 92
          star(to.x, to.y, u, 66, g, 12, 0.2)
          for (let i = 0; i < 3; i++) if (u < 0.9 - i * 0.1) ring(to.x, to.y, R - i, 1, 0, [g[3], g[2], g[1]][i])
          if (u > 0.25) ring(to.x, to.y, (u - 0.25) * 80, 1, 0, g[2])
        }
        if (Math.random() < 0.5) dust(n.x + jitter(to.w * 0.5), n.y, 1, { a: -1.57, w: 0.8, v: 60, g: -50, l: 0.9, c: [g[2], g[1], g[0]] })
      })
    },
  },
  enrage: {
    hide: 0.7,
    gather(_, q, x, y, dt) {
      if (q > 0.5) for (let i = 0; i < 3; i++) mist('fire', x, y + 8, { w: 12, vy: -60, g: -80, r: 6 * q })
      flames(dt, ['fire'])
    },
    pre: () => sounds.gather(),
    async run(c) {
      const { to, g } = c
      c.fire(6, 1)
      sounds.shoot('firebolt')
      await c.step(380, (q, dt) => {
        c.back(dt, 4)
        for (let i = 0; i < 7; i++) {
          const a = clamp(q * 1.35 - Math.random() * 0.5)
          const b = Math.sin(a * 6 + q * 9 + i * 2.1) * 13 * (1 - a * 0.6)
          heat('fire', c.ox + (to.x - c.ox) * a + b, c.oy + (to.y + to.h * 0.3 - c.oy) * a, {
            vx: jitter(20),
            vy: -30,
            r: 5 + Math.random() * 5,
            v: 0.8,
            m: 0.16 + Math.random() * 0.14,
            g: -60
          })
        }
        flames(dt, ['fire'])
      })
      sounds.hit('rage')
      c.table.rage(c.el)
      c.table.pop(c.el)
      c.table.shake(5)
      dust(to.x, to.y, 40, { v: 170, g: -60, l: 0.7, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(1e3, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        const p = 1 - q * q
        if (q < 0.85) for (let i = 0; i < 5; i++) {
          const s = Math.random() < 0.5 ? -1 : 1
          const e = Math.random()
          if (e < 0.7) heat('fire', n.x + s * to.w * 0.52, n.y + to.h * (0.5 - Math.random() * 0.85), {
            vx: s * 8,
            vy: -50,
            r: (4 + Math.random() * 5) * p,
            v: 0.8,
            m: 0.25 + Math.random() * 0.2,
            g: -110
          })
          else heat('fire', n.x + jitter(to.w * 0.5), n.y - to.h * 0.45, { vy: -40, r: (4 + Math.random() * 5) * p, v: 0.8, m: 0.25, g: -110 })
        }
        flames(dt, ['fire'])
        if (q < 0.6) {
          const u = q / 0.6
          const z = q < 0.1 ? 1 + q * 20 : 3 - u * 0.2
          emblem('enrage', n.x, n.y - 6 * u, z * Math.min(1, to.w / 60), u < 0.6 ? 1 : (1 - u) / 0.4)
        }
        if (q < 0.2) star(n.x, n.y, q / 0.2, 48, g, 10, q)
      })
    },
  },
  smokescreen: {
    hide: 0.7,
    gather(_, q, x, y, dt) {
      if (q > 0.45) for (let i = 0; i < 2; i++) mist('smog', x, y, { w: 14 * q, r: 9 * q, vy: -30, m: 0.5, grow: 0.6 })
      flames(dt, ['smog'])
    },
    async run(c) {
      const { g } = c
      const E = c.table.owns()
      const P = E.map(spot)
      const m = middleOf(P)
      const W = (P.at(-1)!.x - P[0].x) / 2 + m.w * 0.6
      c.fire(6, 1.5)
      sounds.smoke()
      const puff = (x: number, y: number, o: { r?: number; m?: number; vy?: number } = {}) => heat('smog', x, y, {
        vx: jitter(26),
        vy: -12 + jitter(14),
        r: 9 + Math.random() * 11,
        v: 0.6 + Math.random() * 0.7,
        m: 0.45 + Math.random() * 0.3,
        g: -14,
        k: 2,
        grow: 0.35,
        ...o
      })
      const ember = () => dust(m.x + jitter(W), m.y + jitter(m.h * 0.5), 1, { a: -1.57, w: 1, v: 34, g: -30, l: 1, c: [g[3], g[2], g[1], g[0]] })
      await c.step(430, (q, dt) => {
        c.back(dt, 4)
        const a = ease(q)
        for (let i = 0; i < 3; i++) {
          const u = Math.random() * a
          puff(c.ox + (m.x - c.ox) * u + jitter(8 + 20 * u), c.oy + (m.y - c.oy) * u, { r: 9 + 9 * u, m: 0.3 })
        }
        if (q > 0.35) for (let i = 0; i < 4; i++) puff(m.x + jitter(W * clamp((q - 0.35) * 1.9)), m.y + jitter(m.h * 0.5))
        ember()
        flames(dt, ['smog'])
      })
      sounds.hit('smoke')
      c.table.shake(2)
      const w = c.table.mix(E, 520)
      await c.step(560, (_, dt) => {
        c.back(dt, 3)
        for (let i = 0; i < 4; i++) puff(m.x + jitter(W), m.y + jitter(m.h * 0.55))
        if (Math.random() < 0.8) ember()
        flames(dt, ['smog'])
        if (Math.random() < 0.12) sounds.whisk()
      })
      await w
      await c.step(780, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.25) puff(m.x + jitter(W), m.y + jitter(m.h * 0.5), { vy: -40 })
        hot.forEach((b) => {
          b.vy -= 60 * dt
        })
        if (Math.random() < 0.6) ember()
        flames(dt, ['smog'])
      })
    },
  },
}
