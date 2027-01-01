import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat } from '../heat'
import { dust, SCALE, spot, WIDE } from '../pen'
import { TAU, arcs, clamp, io, jitter, middleOf, star, zigzag } from '../shapes'

export const ELECTRIC: Acts = {
  thunderbolt: {
    gather(c, q) {
      if (q > 0.4 && Math.random() < 0.7) {
        const a = Math.random() * TAU
        const x = c.cx
        const y = c.oy
        zigzag(x + Math.cos(a) * 50, y + Math.sin(a) * 50, x, y, c.g, 1, 7)
      }
    },
    pre: () => sounds.buzz(),
    async run(c) {
      const { to, g } = c
      const B = c.second ?? c.el
      const b = spot(B)
      c.gates([[0.46, 20], [0.62, 15], [0.77, 11]])
      await c.step(c.full ? 280 : 180, (q, dt) => {
        c.back(dt, 5)
        c.open(q)
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * TAU
          zigzag(c.ox, c.oy, c.ox + Math.cos(a) * 40 * q, c.oy + Math.sin(a) * 40 * q, g, 1, 6)
        }
      })
      c.fire(12, 3)
      sounds.shoot('zap')
      c.table.flash('#fffbd0', 0.35)
      await c.step(120, (q, dt) => {
        c.back(dt)
        c.pass(1)
        zigzag(c.ox, c.oy, to.x, to.y, g, q < 0.5 ? 5 : 3, 11)
        star(to.x, to.y, q * 0.5, 34, g, 8, q)
      })
      sounds.hit('zap')
      c.table.knock(c.el, c.aim, 0.26, 60)
      c.table.pop(c.el)
      c.table.shake(7)
      dust(to.x, to.y, 40, { v: 200, g: 140, l: 0.6, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(150, (q, dt) => {
        c.back(dt, 3)
        zigzag(to.x, to.y, to.x + (b.x - to.x) * clamp(q * 2), to.y + (b.y - to.y) * clamp(q * 2), g, 3, 9)
        if (q < 0.5) zigzag(c.ox, c.oy, to.x, to.y, g, 2, 11)
      })
      sounds.shoot('zap')
      sounds.hit('arrow')
      c.table.knock(B, b.x > to.x ? 0 : Math.PI, 0.26, 60)
      if (c.second) c.table.pop(B)
      c.table.shake(6)
      dust(b.x, b.y, 36, { v: 200, g: 140, l: 0.6, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(720, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.12) {
          zigzag(to.x, to.y, b.x, b.y, g, 2, 9)
          star(b.x, b.y, q / 0.12 * 0.6, 40, g, 10, 0.2)
        }
        for (const [e, p] of [[c.el, to], [B, b]] as const) {
          const n = spot(e)
          if (Math.random() < 0.55 * (1 - q)) {
            const a = Math.random() * TAU
            const d = a + jitter(1.3)
            zigzag(n.x + Math.cos(a) * p.w * 0.52, n.y + Math.sin(a) * p.h * 0.52, n.x + Math.cos(d) * p.w * 0.62, n.y + Math.sin(d) * p.h * 0.6, g, 1, 4)
          }
        }
      })
    },
  },
  charge: {
    pre: () => sounds.buzz(),
    gather(c, q) {
      if (q > 0.4 && Math.random() < 0.7) {
        const a = Math.random() * TAU
        zigzag(c.cx + Math.cos(a) * 50, c.oy + Math.sin(a) * 50, c.cx, c.oy, c.g, 1, 7)
      }
    },
    async run(c) {
      const { g } = c
      const w = spot(c.el).w * 1.12
      const y0 = c.oy + 4
      const N = c.table.hand().length
      const P = Array.from({ length: N }, (_, j) => {
        const i = j - (N - 1) / 2
        return { x: c.ox + i * Math.min(w + 9, WIDE * 0.46 / N), y: y0 + Math.abs(i) * 3 }
      })
      c.fire(6, 1.5)
      sounds.fling()
      const F = c.table.present(P, w * SCALE, 320)
      await c.step(340, (_, dt) => {
        c.back(dt, 5)
        if (Math.random() < 0.6) {
          const a = Math.random() * TAU
          zigzag(c.ox, c.oy, c.ox + Math.cos(a) * 62, c.oy + Math.sin(a) * 62, g, 1, 8)
        }
      })
      let n = 0
      const h = w * 1.4
      await c.step(480, (q, dt) => {
        c.back(dt, 5)
        const k = Math.min(N - 1, Math.floor(q * N))
        const f = q * N - k
        const p = P[k]
        if (n <= k) {
          n = k + 1
          sounds.shoot('zap')
          sounds.hit('jolt')
          c.table.jolt(F[k])
          c.table.pop(F[k].copy)
          c.table.shake(5)
          c.table.flash('#fffbd0', 0.22)
          dust(p.x, p.y - h * 0.5, 24, { v: 190, g: 160, l: 0.55, c: ['#fff', g[3], g[2], g[1]] })
        }
        if (f < 0.65) zigzag(p.x + jitter(10), -4, p.x, p.y - h * 0.48, g, f < 0.3 ? 5 : 3, 9)
        for (let i = 0; i < n; i++) arcs(P[i], w, h, g)
      })
      await c.step(520, (_, dt) => {
        c.back(dt, 4)
        P.forEach((p) => {
          arcs(p, w, h, g)
          if (Math.random() < 0.3) arcs(p, w, h, g)
        })
        if (Math.random() < 0.6) {
          const p = P[Math.random() * N | 0]
          dust(p.x + jitter(w * 0.5), p.y + jitter(h * 0.5), 2, { v: 70, g: 60, l: 0.4, c: ['#fff', g[2], g[1]] })
        }
      })
      sounds.fling()
      const d = c.table.putBack(F, 320)
      await c.step(380, (q, dt) => c.back(dt, 2.2, 1 - 0.6 * q))
      await d
    },
  },
  thunderstorm: {
    pre: () => sounds.rumble(),
    async run(c) {
      const { g } = c
      const E = c.table.foes()
      const P = E.map(spot)
      const m = middleOf(P)
      const W = (P.at(-1)!.x - P[0].x) / 2 + m.w * 0.7
      const yc = Math.max(5, m.y - m.h * 0.62)
      const L = c.hits
      c.fire(9, 2)
      sounds.shoot('storm')
      const cloud = (q: number, n = 3) => {
        for (let i = 0; i < n; i++) heat('storm', m.x + jitter(W * (0.35 + 0.65 * q)), yc + jitter(5) - 2, {
          vx: jitter(30),
          vy: jitter(6),
          r: 10 + Math.random() * 8,
          v: 0.7,
          m: 0.45 + Math.random() * 0.3,
          g: 0,
          grow: 0.25
        })
      }
      await c.step(460, (q, dt) => {
        c.back(dt, 4)
        const a = io(clamp(q * 1.5))
        for (let i = 0; i < 2; i++) {
          const u = a * Math.random()
          heat('storm', c.ox + (m.x - c.ox) * u + jitter(9), c.oy + (yc - c.oy) * u, { r: 7 + Math.random() * 5, v: 0.7, m: 0.25, g: 0 })
        }
        if (q > 0.4) cloud((q - 0.4) / 0.6)
        flames(dt, ['storm'])
        if (Math.random() < 0.35) zigzag(c.ox, c.oy, c.ox + (m.x - c.ox) * a + jitter(8), c.oy + (yc - c.oy) * a, g, 1, 9)
        if (q > 0.6 && Math.random() < 0.2) zigzag(m.x + jitter(W), yc, m.x + jitter(W), yc + jitter(4), g, 1, 4)
      })
      const D = 175
      const hits = E.map(() => 0)
      let n = 0
      if (L.length) await c.step(L.length * D + 60, (q, dt) => {
        c.back(dt, 3)
        const t = q * (L.length * D + 60)
        const k = Math.min(L.length - 1, Math.floor(t / D))
        const f = t / D - k
        const l = L[k]
        const p = P[l]
        cloud(1, 2)
        if (n <= k) {
          n = k + 1
          hits[l]++
          sounds.shoot('zap')
          sounds.hit(k === L.length - 1 ? 'zap' : 'jolt')
          c.table.knock(E[l], Math.PI / 2, 0.16, 40)
          c.table.pop(E[l], { count: hits[l] - 1 })
          c.table.shake(5)
          c.table.flash('#fffbd0', 0.24)
          dust(p.x, p.y, 28, { v: 180, g: 160, l: 0.5, c: ['#fff', g[3], g[2], g[1]] })
        }
        if (f < 0.62) {
          zigzag(p.x + jitter(12), -3, p.x + jitter(2), p.y + p.h * 0.3, g, f < 0.3 ? 5 : 3, 8)
          if (f < 0.35) star(p.x, p.y + p.h * 0.3, f / 0.35, 34, g, 8, f)
        }
        flames(dt, ['storm'])
      })
      await c.step(640, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.35) cloud(1, 1)
        flames(dt, ['storm'])
        if (q < 0.4 && Math.random() < 0.2) zigzag(m.x + jitter(W), yc, m.x + jitter(W), yc + jitter(5), g, 1, 4)
      })
    },
  },
}
