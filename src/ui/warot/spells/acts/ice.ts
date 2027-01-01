import { sounds } from '../../../feel/spellSounds'
import type { Acts } from '../cast'
import { flames, mist } from '../heat'
import { dust, pen, px, spot } from '../pen'
import { TAU, clamp, crystal, cube, ease, jitter, line2, ring, shatter, star } from '../shapes'

export const ICE: Acts = {
  icebolt: {
    hide: 0.45,
    gather(c, q, x, y, dt) {
      if (q > 0.4) {
        const u = ease((q - 0.4) / 0.6)
        crystal(x - c.ux * 20, y - c.uy * 20, 44, 7 * u, c.aim, c.g, u)
        if (Math.random() < 0.8) mist('frost', x, y, { w: 16, r: 4 })
      }
      flames(dt, ['frost'])
    },
    pre: () => sounds.chime(),
    async run(c) {
      const { to, ux, uy, aim, g } = c
      c.gates([[0.44, 22], [0.6, 17], [0.75, 12]])
      await c.step(c.full ? 300 : 190, (q, dt) => {
        c.back(dt, 5)
        c.open(q)
        const p = 20 + 10 * ease(q)
        crystal(c.ox - ux * p, c.oy - uy * p, 44, 7, aim, g)
        flames(dt, ['frost'])
      })
      c.fire(9, 2)
      sounds.shoot('ice')
      await c.step(190, (q, dt) => {
        c.back(dt)
        const a = q ** 1.5
        c.pass(a)
        const x = c.ox - ux * 30 + (to.x - ux * 26 - c.ox + ux * 30) * a
        const y = c.oy - uy * 30 + (to.y - uy * 26 - c.oy + uy * 30) * a
        for (let i = 0; i < 4; i++) mist('frost', x + ux * Math.random() * 30, y + uy * Math.random() * 30, {
          r: 5 + Math.random() * 4,
          w: 7,
          m: 0.4
        })
        dust(x, y, 2, { v: 40, g: 40, l: 0.5, c: ['#fff', g[2], g[1]] })
        flames(dt, ['frost'])
        crystal(x, y, 44, 7, aim, g)
      })
      sounds.hit('ice')
      c.table.knock(c.el, aim, 0.3, 60)
      c.table.frost(c.el)
      c.table.pop(c.el)
      c.table.shake(6)
      await c.freeze(60)
      shatter(to.x, to.y, 46, g)
      const sp = Array.from({ length: 9 }, (_, i) => ({ a: i / 9 * TAU + jitter(0.2), h: 14 + Math.random() * 16, w: 3 + Math.random() * 2 }))
      await c.step(760, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        if (q < 0.5) for (let i = 0; i < 2; i++) mist('frost', n.x, n.y + to.h * 0.3, { w: to.w * 0.5, m: 0.5 })
        flames(dt, ['frost'])
        const u = ease(clamp(q * 7))
        const f = q > 0.72 ? (1 - q) / 0.28 : 1
        sp.forEach((s) => crystal(n.x + Math.cos(s.a) * 4, n.y + Math.sin(s.a) * 4, s.h * u * f, s.w, s.a, g))
        if (q < 0.3) {
          star(to.x, to.y, q / 0.3, 46, g, 10, 0.2)
          ring(to.x, to.y, 10 + q * 150, 1, 0, g[3])
        }
      })
    },
  },
  iceblock: {
    pre: () => sounds.chime(),
    async run(c) {
      const { to, g } = c
      c.fire(5, 1)
      sounds.blizzard()
      const fl = Array.from({ length: 60 }, () => ({ t: Math.random(), o: jitter(1), v: 0.7 + Math.random() * 0.6 }))
      await c.step(420, (q, dt) => {
        c.back(dt, 4)
        c.table.tremble(c.el, q)
        for (let i = 0; i < 5; i++) {
          const a = clamp(q * 1.5 - Math.random() * 0.6)
          mist('frost', c.ox + (to.x - c.ox) * a, c.oy + (to.y - c.oy) * a, { w: 7 + 12 * a, r: 5 + Math.random() * 4, m: 0.22, v: 0.55 })
        }
        flames(dt, ['frost'])
        fl.forEach((f) => {
          const a = (f.t + q * f.v * 2.4) % 1
          if (a > q * 1.6) return
          const w = f.o * (6 + 22 * a) + Math.sin(a * 14 + f.o * 9) * 4
          const x = c.ox + (to.x - c.ox) * a + w
          const y = c.oy + (to.y - c.oy) * a
          pen.fillStyle = '#fff'
          px(x - 1, y, 3, 1)
          px(x, y - 1, 1, 3)
        })
        const u = ease(clamp(q * 1.4 - 0.4))
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) crystal(to.x + s * to.w * (0.55 - i * 0.13), to.y + to.h * 0.52, to.h * (0.62 - i * 0.1) * clamp(u * 1.4 - i * 0.12), 5, -Math.PI / 2 + s * 0.12 * (1 - i * 0.4), g)
      })
      sounds.hit('freeze')
      c.table.frost(c.el, true)
      c.table.shake(5)
      c.table.flash('#dff4ff', 0.35)
      shatter(to.x, to.y, 24, g, { v: 110 })
      await c.step(1050, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        const n = spot(c.el)
        const z = q < 0.12 ? 1.12 - q : 1
        cube(n.x, n.y, to.w * z, to.h * z, 1, g, q > 0.86 ? (1 - q) / 0.14 : 1)
        if (Math.random() < 0.5) mist('frost', n.x, n.y + to.h * 0.55, { w: to.w * 0.6, r: 4, vy: 4, g: 0 })
        flames(dt, ['frost'])
        if (q > 0.15 && q < 0.45) {
          const u = (q - 0.15) / 0.3
          const xx = n.x - to.w * 0.7 + to.w * 1.5 * u
          pen.globalAlpha = 0.6
          pen.fillStyle = '#fff'
          for (let j = 0; j < to.h + 8; j++) {
            const x = xx - j * 0.4 + 14
            if (x > n.x - to.w / 2 - 5 && x < n.x + to.w / 2 + 3) px(x, n.y - to.h / 2 - 4 + j, 4, 1)
          }
          pen.globalAlpha = 1
        }
        if (q < 0.2) star(n.x, n.y, q / 0.2, 50, g, 8, 0.39)
      })
    },
  },
  icetrap: {
    pre: () => sounds.chime(),
    async run(c) {
      const { g } = c
      const { el: A } = c
      const B = c.table.across(A)
      const a = spot(A)
      const b = spot(B)
      const y0 = b.y + b.h / 2 + 6
      const y1 = a.y - a.h / 2 - 2
      const H = y0 - y1
      const L = Array.from({ length: 16 }, (_, i) => ({
        u: i / 16 + jitter(0.02),
        s: i % 2 ? 1 : -1,
        h: 16 + Math.random() * 16,
        w: 3.5 + Math.random() * 2.5,
        l: jitter(0.18)
      }))
      c.fire(6, 1.5)
      sounds.shoot('ice')
      await c.step(110, (q, dt) => {
        c.back(dt)
        line2([c.ox, c.oy - 40], [c.ox + (b.x - c.ox) * q, c.oy - 40 + (y0 - c.oy + 40) * q], 4, g[1])
        line2([c.ox, c.oy - 40], [c.ox + (b.x - c.ox) * q, c.oy - 40 + (y0 - c.oy + 40) * q], 2, '#fff')
      })
      let isNear = false
      let isFar = false
      sounds.crackle()
      const draw = (p: number, f = 1) => {
        const h = H * clamp(p * 1.05)
        pen.globalAlpha = 0.3 * f
        pen.fillStyle = g[1]
        px(b.x - b.w * 0.62, y0 - h, b.w * 1.24, h)
        pen.globalAlpha = 0.8 * f
        pen.fillStyle = g[3]
        px(b.x - b.w * 0.62, y0 - h, 1, h)
        px(b.x + b.w * 0.62, y0 - h, 1, h)
        pen.globalAlpha = 1
        L.forEach((s) => {
          const k = clamp((p - s.u) * 9)
          if (k > 0) {
            const z = k < 0.6 ? k / 0.6 * 1.25 : 1.25 - 0.25 * (k - 0.6) / 0.4
            crystal(b.x + s.s * b.w * 0.6, y0 - H * s.u, s.h * z * f, s.w, -Math.PI / 2 + s.s * -0.42 + s.l, g)
          }
        })
      }
      await c.step(420, (q, dt) => {
        c.back(dt, 3)
        draw(q)
        dust(b.x + jitter(b.w * 0.6), y0 - H * q, 2, { a: -1.57, w: 2, v: 100, g: 160, l: 0.4, c: ['#fff', g[2], g[1]] })
        mist('frost', b.x, y0 - H * q, { w: b.w * 0.5, r: 6 })
        flames(dt, ['frost'])
        if (q > 0.25 && !isNear) {
          isNear = true
          sounds.hit('ice')
          c.table.knock(B, -Math.PI / 2, 0.14, 40)
          c.table.frost(B)
          c.table.pop(B)
          c.table.shake(4)
        }
        if (q > 0.72 && !isFar) {
          isFar = true
          sounds.hit('ice')
          c.table.knock(A, -Math.PI / 2, 0.14, 40)
          c.table.frost(A)
          c.table.pop(A)
          c.table.shake(5)
        }
      })
      await c.step(820, (q, dt) => {
        c.back(dt, 2.2, 1 - 0.6 * q)
        draw(1, q > 0.75 ? (1 - q) / 0.25 : 1)
        if (Math.random() < 0.6) mist('frost', b.x, y0 - Math.random() * H, { w: b.w * 0.6, r: 4 })
        flames(dt, ['frost'])
      })
    },
  },
}
