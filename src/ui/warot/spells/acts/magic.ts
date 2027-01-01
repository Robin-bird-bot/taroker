import { later } from '../../../feel/run'
import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat, mist, type Still } from '../heat'
import { dust, pen, spot } from '../pen'
import { emblem, manaOrb, orbs } from '../pictures'
import { TAU, clamp, ease, jitter, line2, ring, star, type Point } from '../shapes'

export const MAGIC: Acts = {
  polymorph: {
    hide: 0.6,
    gather(_, q, x, y, dt) {
      if (q > 0.5) {
        for (let i = 0; i < 2; i++) mist('magic', x, y, { w: 9 * q, r: 7, m: 0.22 })
        flames(dt, ['magic'])
      }
    },
    pre: () => sounds.portal(),
    async run(c) {
      const { to, ux, uy, g } = c
      c.fire(7, 1.5)
      sounds.shoot('magic')
      await c.step(320, (q, dt) => {
        c.back(dt, 4)
        const a = q ** 1.3
        for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) {
          const u = clamp(a - i * 0.03)
          const w = Math.sin(u * 11 + s * 2.1) * 13 * (1 - u * 0.5)
          const x = c.ox + (to.x - c.ox) * u - uy * w
          const y = c.oy + (to.y - c.oy) * u + ux * w
          heat('magic', x, y, { r: 4 + Math.random() * 3, v: 0.7, m: 0.22, g: 0 })
          if (!i) dust(x, y, 1, { v: 40, g: 20, l: 0.5, c: ['#fff', g[2], g[1]] })
        }
        flames(dt, ['magic'])
      })
      sounds.hit('magic')
      c.table.shake(3)
      const n = 6
      for (let i = 0; i < n; i++) later(i * 85, () => sounds.tone(0.07, 420 + i * 120, 460 + i * 130, 0.25, 'square'))
      const f = c.table.shuffleFaces(c.el, n, 85)
      await c.step(n * 85, (_, dt) => {
        c.back(dt, 4)
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * TAU
          heat('magic', to.x + Math.cos(a) * to.w * 0.6, to.y + Math.sin(a) * to.h * 0.55, {
            vx: -Math.sin(a) * 70,
            vy: Math.cos(a) * 70,
            r: 5 + Math.random() * 4,
            v: 0.7,
            m: 0.3,
            g: 0
          })
        }
        flames(dt, ['magic'])
      })
      sounds.poof()
      c.table.shake(6)
      c.table.flash(g[3], 0.3)
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * TAU
        const v = 50 + Math.random() * 140
        heat('puff', to.x, to.y, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          r: 8 + Math.random() * 9,
          v: 0.85,
          m: 0.35 + Math.random() * 0.35,
          g: -30,
          k: 5
        })
      }
      dust(to.x, to.y, 40, { v: 170, g: 60, l: 0.8, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(1050, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        flames(dt, ['puff'])
        if (q < 0.2) star(to.x, to.y, q / 0.2, 50, g, 10, 0.2)
        const u = clamp((q - 0.05) / 0.75)
        if (u > 0 && u < 1) emblem('polymorph', to.x + Math.sin(u * 8) * 3, to.y - to.h * 0.22 * ease(u) - Math.abs(Math.sin(u * 9)) * 5 * (1 - u), q < 0.15 ? 1 : Math.max(1, Math.round(to.w / 34)), u < 0.7 ? 1 : (1 - u) / 0.3)
      })
      await f
    },
  },
  manabolt: {
    hide: 0.45,
    gather(_, q, x, y, dt, t) {
      if (q > 0.35) {
        const u = (q - 0.35) / 0.65
        orbs(x, y, 34 * (1 - u * u), t)
        if (u > 0.6) for (let i = 0; i < 2; i++) mist('magic', x, y, { w: 5, r: 8 * u, m: 0.2 })
        flames(dt, ['magic'])
      }
    },
    pre: () => sounds.gather(),
    async run(c) {
      const { to, ux, uy, aim, g } = c
      c.gates([[0.44, 24], [0.6, 19], [0.75, 14]])
      const ball = (x: number, y: number, t: number): Still[] => [
        { kind: 'magic', x, y, r: 17, v: 1.5 },
        { kind: 'magic', x, y, r: 11, v: 1.2 },
        ...[0, 1, 2, 3, 4].map((i): Still => ({
          kind: 'magic',
          x: x + Math.cos(t / 70 + i * 1.26) * 9,
          y: y + Math.sin(t / 70 + i * 1.26) * 9,
          r: 9,
          v: 0.7
        }))
      ]
      await c.step(c.full ? 300 : 190, (q, dt, t) => {
        c.back(dt, 5)
        c.open(q)
        const p = 10 * ease(q)
        flames(dt, ['magic'], ball(c.ox - ux * p, c.oy - uy * p, t))
      })
      c.fire(12, 3)
      sounds.shoot('magic')
      sounds.shoot('firebolt')
      await c.step(270, (q, dt, t) => {
        c.back(dt)
        const a = q ** 1.6
        c.pass(a)
        const x = c.ox - ux * 10 + (to.x - c.ox + ux * 10) * a
        const y = c.oy - uy * 10 + (to.y - c.oy + uy * 10) * a
        for (let s = 0; s < 3; s++) {
          const w = Math.sin(q * 22 + s * 2.09) * 15
          heat('magic', x - uy * w - ux * 6, y + ux * w - uy * 6, { vx: -ux * 50, vy: -uy * 50, r: 5.5, v: 0.85, m: 0.3, g: 0 })
          dust(x - uy * w, y + ux * w, 1, { a: aim + Math.PI, w: 0.6, v: 60, g: 0, l: 0.5, c: ['#fff', g[2], g[1]] })
        }
        flames(dt, ['magic'], ball(x, y, t))
      })
      sounds.hit('magic')
      sounds.hit('rock')
      c.table.knock(c.el, aim, 0.38, 75)
      c.table.pop(c.el)
      c.table.shake(9)
      c.table.flash(g[3], 0.4)
      c.table.others(c.el, 0.13)
      await c.freeze(75)
      for (let i = 0; i < 44; i++) {
        const a = i / 44 * TAU
        const v = i % 2 ? 210 : 90 + Math.random() * 60
        heat('magic', to.x, to.y, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          r: 7 + Math.random() * 7,
          v: 0.9,
          m: 0.28 + Math.random() * 0.3,
          g: 0,
          k: 4.5
        })
      }
      dust(to.x, to.y, 60, { v: 240, g: 60, l: 0.9, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(780, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        flames(dt, ['magic'])
        if (q < 0.32) {
          const u = q / 0.32
          const R = 12 + u * 80
          star(to.x, to.y, u, 58, g, 12, 0.2)
          for (let i = 0; i < 3; i++) if (u < 0.9 - i * 0.1) ring(to.x, to.y, R - i, 1, 0, [g[3], g[2], g[1]][i])
          const S5 = [0, 1, 2, 3, 4].map((i): Point => [to.x + Math.cos(-1.57 + (i * 2 / 5) * TAU) * R * 0.7, to.y + Math.sin(-1.57 + (i * 2 / 5) * TAU) * R * 0.7])
          pen.globalAlpha = 1 - u
          S5.forEach((p, i) => line2(p, S5[(i + 1) % 5], 1, g[2]))
          pen.globalAlpha = 1
        }
      })
    },
  },
  manaburn: {
    async run(c) {
      const { to, ux, uy, g } = c
      const O = c.orbs.map((m, i, A) => ({ m, x: to.x + (i - (A.length - 1) / 2) * 17, y: to.y + (i % 2 ? -13 : -4), d: i }))
      c.fire(6, 1.5)
      sounds.shoot('magic')
      await c.step(260, (q, dt) => {
        c.back(dt, 4)
        const a = q ** 1.2
        for (let i = 0; i < 3; i++) {
          const w = Math.sin(a * 9 + i * 2.1) * 9 * (1 - a * 0.4)
          const x = c.ox + (to.x - c.ox) * a - uy * w
          const y = c.oy + (to.y - c.oy) * a + ux * w
          heat('magic', x, y, { r: 5 + Math.random() * 3, v: 0.75, m: 0.22, g: 0 })
        }
        flames(dt, ['magic'])
      })
      sounds.chime()
      const orb = ({ m, x, y }: { m: string; x: number; y: number }, z = 1) => manaOrb(m, x, y, Math.round(16 * z))
      await c.step(230, (q, dt) => {
        c.back(dt, 4)
        O.forEach((o, i) => orb(o, q < 0.12 * i ? 0 : Math.min(1.25, (q - 0.12 * i) * 4.5)))
        flames(dt, ['magic'])
      })
      sounds.gather()
      await c.step(330, (q, dt) => {
        c.back(dt, 4)
        O.forEach((o) => {
          for (let i = 0; i < 2; i++) heat('magic', o.x + jitter(7), o.y + 3, {
            vx: jitter(10),
            vy: -50,
            r: (3 + Math.random() * 4) * (0.5 + q),
            v: 0.55,
            m: 0.26,
            g: -90
          })
        })
        flames(dt, ['magic'])
        O.forEach((o) => orb({ ...o, x: o.x + jitter(1.4 * q) }))
      })
      for (let i = 0; i < O.length; i++) {
        const o = O[i]
        const x = o.x
        const y = o.y
        await c.step(80, (q, dt) => {
          c.back(dt, 4)
          o.x = x + (to.x - x) * q * q
          o.y = y + (to.y + 5 - y) * q * q
          for (let k = i; k < O.length; k++) heat('magic', O[k].x + jitter(7), O[k].y + 3, {
            vy: -50,
            r: 4 + Math.random() * 4,
            v: 0.55,
            m: 0.24,
            g: -90
          })
          flames(dt, ['magic'])
          for (let k = i; k < O.length; k++) orb(O[k], k === i ? 1 - q * 0.4 : 1)
        })
        sounds.tick()
        sounds.hit(i < 2 ? 'jolt' : 'magic')
        c.table.knock(c.el, Math.PI / 2 + jitter(0.9), i < 2 ? 0.1 : 0.24, 40)
        c.table.shake(3 + i * 2)
        dust(to.x, to.y + 5, 18 + i * 10, { v: 150, g: 40, l: 0.6, c: ['#fff', g[3], o.m === 'r' ? '#f0402e' : '#4a94f4', g[1]] })
        for (let n = 0; n < 8 + i * 6; n++) {
          const a = Math.random() * TAU
          const v = 40 + Math.random() * (70 + i * 50)
          heat('magic', to.x, to.y + 5, {
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 20,
            r: 6 + Math.random() * 6,
            v: 0.85,
            m: 0.3 + Math.random() * 0.25,
            g: -60,
            k: 4
          })
        }
      }
      c.table.pop(c.el)
      c.table.flash(g[3], 0.3)
      await c.step(780, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        if (q < 0.7) for (let i = 0; i < 3; i++) heat('magic', n.x + jitter(to.w * 0.45), n.y + to.h * (0.48 - Math.random() * 0.3), {
          vy: -40 - Math.random() * 40,
          r: (4 + Math.random() * 5) * (1 - q),
          v: 0.75,
          m: 0.25 + Math.random() * 0.2,
          g: -90
        })
        flames(dt, ['magic'])
        if (q < 0.22) star(to.x, to.y + 5, q / 0.22, 46, g, 10, 0.2)
      })
    },
  },
}
