import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, heat } from '../heat'
import { dust, pen, px, SCALE, spot } from '../pen'
import { clamp, crystal, ease, flat, io, jitter, pillar, portal, rays, ring, type Area } from '../shapes'

export const NATURE: Acts = {
  summon: {
    hide: 0.4,
    gather(c, q, x, y, _, t) {
      if (q > 0.35) portal(x, y, 34 * ease((q - 0.35) / 0.65), t, c.g)
    },
    pre: () => sounds.portal(),
    async run(c) {
      const { g } = c
      const P = { x: c.ox * SCALE, y: c.oy * SCALE }
      c.table.suck(c.table.deck(), P, 300)
      sounds.shoot('magic')
      await c.step(340, (q, dt, t) => {
        c.back(dt, 6)
        portal(c.ox, c.oy, 34 + 4 * Math.sin(q * 9), t, g)
        const d = spot(c.table.deck())
        for (let i = 0; i < 2; i++) dust(d.x + (c.ox - d.x) * q, d.y + (c.oy - d.y) * q, 1, { v: 30, g: 0, l: 0.4, c: ['#fff', g[2], g[1]] })
      })
      c.kick(8)
      sounds.hit('magic')
      c.table.shake(4)
      c.table.flash(g[3], 0.25)
      dust(c.ox, c.oy, 40, { v: 170, g: 0, l: 0.6, c: ['#fff', g[3], g[2], g[1]] })
      const d = c.table.emerge(P, 560, 300)
      await c.step(600, (q, dt, t) => {
        c.back(dt, 4)
        rays(c.ox, c.oy - 18 * ease(q), 12, 10, 46 + 20 * ease(q), t / 900, g[2], 0.35 * (1 - q * 0.4))
        portal(c.ox, c.oy, 38 * (1 - q * 0.35), t, g)
        for (let i = 0; i < 2; i++) dust(c.ox + jitter(24), c.oy + jitter(20), 1, { a: -1.57, w: 1, v: 70, g: -40, l: 0.7, c: ['#fff', g[3], g[2], g[1]] })
      })
      sounds.fling()
      await c.step(420, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.6) portal(c.ox, c.oy, 25 * (1 - q / 0.6), t, g)
      })
      await d
    },
  },
  teleport: {
    async run(c) {
      const { to, g } = c
      const h = c.table.card()
      const b = spot(h)
      c.fire(6, 1.5)
      sounds.shoot('magic')
      const orb = (q: number, p: Area) => {
        for (let i = 0; i < 9; i++) {
          const a = clamp(q - i * 0.03)
          const x = c.ox + (p.x - c.ox) * a + Math.sin(a * Math.PI) * (p === b ? 18 : -18)
          const y = c.oy + (p.y - c.oy) * a
          pen.fillStyle = i < 2 ? '#fff' : i < 5 ? g[2] : g[1]
          const s = Math.max(1, 6 - i * 0.7)
          px(x - s / 2, y - s / 2, s, s)
        }
      }
      await c.step(230, (q, dt) => {
        c.back(dt, 4)
        orb(io(q), to)
        orb(io(q), b)
      })
      const columns = (q: number, t: number) => [to, b].forEach((p) => {
        pillar(p.x, p.y + p.h * 0.55, p.w * 1.25, Math.sin(Math.PI * clamp(q)) ** 0.5, g, t)
        for (let i = 0; i < 3; i++) {
          const u = (q * 1.7 + i / 3) % 1
          flat(p.x, p.y + p.h * (0.5 - u), p.w * 0.78, g)
        }
        if (Math.random() < 0.9) dust(p.x + jitter(p.w * 0.5), p.y + jitter(p.h * 0.5), 2, {
          a: -1.57,
          w: 0.4,
          v: 110,
          g: -60,
          l: 0.5,
          c: ['#fff', g[2], g[1]]
        })
      })
      sounds.hit('magic')
      const w = c.table.swap(c.el, h, 300)
      await c.step(320, (q, dt, t) => {
        c.back(dt, 4)
        columns(q * 0.5, t)
      })
      c.table.shake(5)
      c.table.flash(g[3], 0.35)
      sounds.tick()
      for (const p of [to, b]) dust(p.x, p.y, 24, { v: 130, g: 0, l: 0.5, c: ['#fff', g[3], g[2], g[1]] })
      await c.step(320, (q, dt, t) => {
        c.back(dt, 3)
        columns(0.5 + q * 0.5, t)
        for (const p of [to, b]) ring(p.x, p.y, 8 + q * 44, 1, 0, g[3])
      })
      await w
      await c.step(300, (q, dt) => c.back(dt, 2.2, 1 - 0.6 * q))
    },
  },
  ambush: {
    async run(c) {
      const { to, g } = c
      const h = c.table.card()
      const fx = to.x
      const fy = to.y + to.h * 0.56
      const L = Array.from({ length: 17 }, (_, i) => {
        const s = i / 16 * 2 - 1
        return {
          x: fx + s * to.w * 0.62,
          h: to.h * (0.98 - 0.42 * Math.abs(s)) * (0.8 + Math.random() * 0.35),
          w: 4.5 + Math.random() * 2.5,
          a: -Math.PI / 2 + s * 0.5 + jitter(0.12),
          d: Math.abs(s) * 0.25 + Math.random() * 0.15,
          p: Math.random() * 6
        }
      })
      c.fire(6, 1)
      sounds.rustle()
      c.table.sneak(h, c.el)
      const bush = (p: number, t: number, open = 0) => [...L].sort((a, b) => b.h - a.h).forEach((l) => {
        const k = ease(clamp((p - l.d) / 0.6))
        if (k > 0) crystal(l.x, fy, l.h * k * (1 - open * 0.55), l.w, l.a + Math.sin(t / 170 + l.p) * 0.05 + open * 1.05 * Math.sign(l.x - fx || 1), g)
      })
      await c.step(330, (q, dt, t) => {
        c.back(dt, 4)
        if (Math.random() < 0.9) dust(c.ox + (fx - c.ox) * q + jitter(8), c.oy + (fy - c.oy) * q + jitter(8), 2, {
          v: 40,
          g: 20,
          l: 0.5,
          s: 2,
          c: [g[3], g[2], g[1]]
        })
        bush(q * 1.1, t)
      })
      sounds.tone(0.3, 70, 62, 0.35, 'sawtooth')
      await c.step(300, (q, dt, t) => {
        c.back(dt, 3)
        bush(1, t + (q > 0.75 ? jitter(300) : 0))
        const e = q < 0.14 || q > 0.52 && q < 0.6 ? 0 : 1
        const ey = to.y + 1
        for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
          const x = fx + s * (3 + i)
          const y = ey - i * 0.45
          const hh = e ? Math.max(1, Math.round(4.5 - Math.abs(i - 4) * 0.8)) : 1
          pen.fillStyle = '#0a1a0a'
          px(x - 1, y - hh / 2 - 1, 2, hh + 3)
          pen.fillStyle = e && (i === 4 || i === 5) ? '#1c0a04' : '#ffe14a'
          px(x, y - hh / 2, 1, hh)
        }
      })
      sounds.hit('slam')
      c.table.pounce(c.el)
      c.kick(6)
      dust(fx, to.y, 60, { v: 190, g: 120, l: 0.9, s: 2, r: 16, c: [g[3], g[2], g[1], g[0]] })
      await c.step(200, (q, dt, t) => {
        c.back(dt, 3)
        bush(1 - q * 0.3, t, ease(q))
      })
      c.table.shake(7)
      c.table.others(c.el, 0.13)
      sounds.tick()
      for (let i = 0; i < 14; i++) heat('dirt', fx + jitter(to.w * 0.5), to.y + to.h * 0.48, {
        vx: jitter(90),
        vy: -10,
        r: 6 + Math.random() * 4,
        v: 0.6,
        m: 0.5,
        g: -20,
        k: 4,
        grow: 0.5
      })
      dust(fx, fy, 30, { a: -1.57, w: 3, v: 130, g: 150, l: 0.7, s: 2, r: 20, c: [g[3], g[2], g[1]] })
      await c.step(600, (q, dt, t) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        if (q < 0.6) bush(0.7 * (1 - q / 0.6), t, 1)
        flames(dt, ['dirt'])
        if (q < 0.6) {
          pen.globalAlpha = 1 - q / 0.6
          flat(fx, to.y + to.h * 0.42, to.w * (0.5 + 1.3 * ease(q)), g)
          pen.globalAlpha = 1
        }
      })
    },
  },
}
