import { later } from '../../../feel/run'
import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat, mist } from '../heat'
import { dust, pen, px, spot } from '../pen'
import { emblem } from '../pictures'
import { TAU, clamp, ease, glitch, jitter, portal, ring, star, zigzag } from '../shapes'

export const CHAOS: Acts = {
  chaosbolt: {
    hide: 0.5,
    gather(_, q, x, y, dt) {
      if (q > 0.4) {
        for (let i = 0; i < 3; i++) if (Math.random() < 0.7) glitch({ x, y, w: 40, h: 30 }, q)
        mist('chaos', x, y, { w: 9 * q, r: 6, m: 0.2 })
        flames(dt, ['chaos'])
      }
    },
    pre: () => sounds.portal(),
    async run(c) {
      const { to, g } = c
      c.fire(11, 2.5)
      sounds.shoot('zap')
      sounds.shoot('magic')
      await c.step(260, (q, dt) => {
        c.back(dt, 4)
        const a = Math.min(1, q * 1.25)
        for (let k = 0; k < 2; k++) zigzag(c.ox, c.oy, c.ox + (to.x - c.ox) * a + jitter(5), c.oy + (to.y - c.oy) * a + jitter(5), k ? g : [g[0], g[2], g[1], '#fff'], k ? 2 : 3, 16)
        for (let i = 0; i < 3; i++) {
          const u = Math.random() * a
          const s = jitter(16)
          pen.fillStyle = Math.random() < 0.5 ? g[1] : g[2]
          px(c.ox + (to.x - c.ox) * u + s, c.oy + (to.y - c.oy) * u, 4 + Math.random() * 12, 1 + Math.random() * 2)
        }
      })
      sounds.hit('jolt')
      sounds.hit('magic')
      c.table.shake(6)
      c.table.flash(g[1], 0.35)
      const n = 8
      for (let i = 0; i < n; i++) later(i * 75, () => sounds.tone(0.06, 200 + Math.random() * 900, 120 + Math.random() * 900, 0.22, 'square'))
      const f = c.table.shuffleFaces(c.el, n, 75)
      await c.step(n * 75, (_, dt) => {
        c.back(dt, 4)
        for (let i = 0; i < 4; i++) glitch(to, 1)
        if (Math.random() < 0.6) {
          const A = Math.random() * TAU
          zigzag(to.x + Math.cos(A) * to.w * 0.3, to.y + Math.sin(A) * to.h * 0.3, to.x + Math.cos(A) * to.w * 0.95, to.y + Math.sin(A) * to.h * 0.8, g, 1, 5)
        }
        heat('chaos', to.x + jitter(to.w * 0.6), to.y + jitter(to.h * 0.55), { vx: jitter(90), vy: jitter(90), r: 4 + Math.random() * 5, v: 0.7, m: 0.25, g: 0 })
        flames(dt, ['chaos'])
      })
      sounds.poof()
      c.table.shake(5)
      dust(to.x, to.y, 50, { v: 190, g: 60, l: 0.7, c: ['#fff', g[3], g[2], g[1]] })
      for (let i = 0; i < 22; i++) {
        const A = Math.random() * TAU
        const v = 60 + Math.random() * 130
        heat('chaos', to.x, to.y, {
          vx: Math.cos(A) * v,
          vy: Math.sin(A) * v,
          r: 7 + Math.random() * 7,
          v: 0.85,
          m: 0.3 + Math.random() * 0.3,
          g: 0,
          k: 5
        })
      }
      await c.step(820, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        flames(dt, ['chaos'])
        if (q < 0.2) star(to.x, to.y, q / 0.2, 52, g, 8, 0.2)
        if (q < 0.45 && Math.random() < 0.5) glitch(to, 1 - q * 2)
      })
      await f
    },
  },
  mindcontrol: {
    pre: () => sounds.gather(),
    async run(c) {
      const { to, g } = c
      const B = c.second ?? c.el
      const b = spot(B)
      const N = [-0.42, -0.2, 0, 0.2, 0.42]
      const top = Math.max(4, to.y - to.h * 1.05)
      c.fire(6, 1.5)
      sounds.shoot('magic')
      const strings = (e: Element, k: number, al = 1) => {
        const s = spot(e)
        pen.globalAlpha = al
        N.forEach((n, i) => {
          const x0 = to.x + n * to.w * 1.5 + (s.x - to.x) * 0.72
          const y0 = top + Math.abs(n) * 10 + (s.y - to.y) * 0.5
          const x1 = s.x + n * to.w
          const y1 = s.y - to.h * 0.46 + Math.abs(n) * 5
          for (let j = 0; j <= 26 * k; j++) {
            const u = j / 26
            pen.fillStyle = (j + i) % 5 ? g[1] : g[2]
            px(x0 + (x1 - x0) * u + Math.sin(u * Math.PI) * n * 9, y0 + (y1 - y0) * u, 1, 2)
          }
        })
        pen.globalAlpha = 1
        return [to.x + (s.x - to.x) * 0.72, top + (s.y - to.y) * 0.5 - 6]
      }
      await c.step(230, (q, dt) => {
        c.back(dt, 4)
        const a = ease(q)
        for (let i = 0; i < 3; i++) heat('chaos', c.ox + (to.x - c.ox) * a + jitter(4), c.oy + (top - c.oy) * a + Math.sin(q * 9 + i * 2) * 9, {
          r: 4 + Math.random() * 3,
          v: 0.75,
          m: 0.22,
          g: 0
        })
        flames(dt, ['chaos'])
      })
      sounds.hit('magic')
      dust(to.x, top, 24, { v: 110, g: 0, l: 0.5, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(420, (q, dt) => {
        c.back(dt, 4)
        const [x, y] = strings(c.el, ease(q))
        emblem('mindcontrol', x, y, q < 0.15 ? 1 : Math.max(1, Math.round(to.w / 30)), Math.min(1, q * 4))
        c.table.tremble(c.el, q)
        if (q > 0.5 && Math.random() < 0.4) glitch(spot(c.el), 0.6)
        flames(dt, ['chaos'])
      })
      c.table.tremble(c.el, 1)
      sounds.tick()
      const L = c.table.lunge(c.el, B, 430, () => {
        sounds.hit('rock')
        c.table.shake(7)
        c.table.flash(g[1], 0.25)
        const p = spot(B)
        dust(p.x, p.y, 34, { v: 200, g: 120, l: 0.6, c: ['#fff', g[3], g[2], g[1]] })
      })
      await c.step(760, (q, dt) => {
        c.back(dt, 3, 1 - 0.4 * q)
        const al = q < 0.7 ? 1 : (1 - q) / 0.3
        const [x, y] = strings(c.el, 1, al)
        emblem('mindcontrol', x, y, Math.max(1, Math.round(to.w / 30)), al)
        flames(dt, ['chaos'])
        if (q > 0.24 && q < 0.5) star(b.x, b.y, (q - 0.24) / 0.26, 46, g, 8, 0.2)
      })
      await L
    },
  },
  warp: {
    hide: 0.5,
    gather(c, q, x, y, _, t) {
      if (q > 0.35) portal(x, y, 30 * ease((q - 0.35) / 0.65), t, c.g)
    },
    pre: () => sounds.portal(),
    async run(c) {
      const { g } = c
      const E = c.table.picked()
      const P = E.map(spot)
      c.fire(8, 2)
      sounds.shoot('magic')
      sounds.gather()
      await c.step(300, (q, dt) => {
        c.back(dt, 5)
        P.forEach((p, k) => {
          for (let i = 0; i < 4; i++) {
            const u = clamp(q * 1.15 - i * 0.05)
            const w = Math.sin(u * 9 + k * 2) * 15 * (1 - u)
            pen.fillStyle = i % 2 ? g[1] : g[2]
            const s = 5 - i
            px(c.ox + (p.x - c.ox) * u + w, c.oy + (p.y - c.oy) * u - w * 0.5, s, s)
          }
        })
      })
      sounds.hit('magic')
      c.table.shake(4)
      const n = 9
      for (let i = 0; i < n; i++) later(i * 80, () => sounds.tone(0.07, 700 - i * 45 + Math.random() * 200, 300 + i * 60, 0.2, 'square'))
      const f = c.table.bend(n * 80)
      await c.step(n * 80, (q, dt, t) => {
        c.back(dt, 4)
        P.forEach((p, k) => {
          for (let i = 0; i < 10; i++) {
            const u = (i / 10 + t / 900) % 1
            const A = u * 9 + t / 260 + k
            const R = (1 - u) * p.w * 0.85
            pen.globalAlpha = 0.75 * (1 - Math.abs(q - 0.5) * 1.2)
            pen.fillStyle = [g[1], g[2], '#fff'][i % 3]
            px(p.x + Math.cos(A) * R, p.y + Math.sin(A) * R * 1.25, 2 + 3 * u, 2 + 2 * u)
          }
          pen.globalAlpha = 1
          if (Math.random() < 0.5) glitch(p, 0.8)
        })
      })
      sounds.poof()
      c.table.shake(5)
      c.table.flash(g[2], 0.25)
      P.forEach((p) => dust(p.x, p.y, 26, { v: 150, g: 50, l: 0.6, c: ['#fff', g[3], g[2], g[1]] }))
      await c.step(620, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.3) P.forEach((p) => {
          ring(p.x, p.y, 8 + q * 130, 1, 0, g[1])
          ring(p.x, p.y, 5 + q * 110, 1, 0, g[2])
        })
      })
      await f
    },
  },
}
