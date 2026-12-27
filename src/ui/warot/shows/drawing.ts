import type { Color } from '../../../games/warot/state'
import { canvasSize } from '../../feel/canvas'
import { HELLFIRE, smoke } from '../../feel/onCards'
import { shot } from '../../feel/particles'
import { mix, soft } from '../../feel/run'
import { dot, halo, line, noise, onCanvas, picture, type Pen } from '../../feel/shapes'
import { RAGGED } from '../../feel/sky'
import type { Spot } from '../../feel/stage'

/* The bigger drawings of Warot's Tarots and perks, pixel by pixel on the canvas over the table. */

/** Purple lightning from one card to another. */
export function flash(from: Spot, to: Spot) {
  const [[x0, y0], [x1, y1]] = [onCanvas(from), onCanvas(to)]
  shot(320, (cx) => {
    let at: Spot = [x0, y0]
    for (let i = 1; i <= 12; i++) {
      const jump = () => (i < 12 ? (Math.random() - 0.5) * 16 : 0)
      const next: Spot = [mix(x0, x1, i / 12) + jump(), mix(y0, y1, i / 12) + jump()]
      line(cx, ...at, ...next, 4, '#7034ba')
      line(cx, ...at, ...next, 2, '#f0dcff')
      at = next
    }
  })
}

/** Justice's golden scales tip over a spot. */
export function drawScales(at: Spot, wide: number) {
  const [x, y] = onCanvas(at)
  const [reach] = onCanvas([wide, 0])
  const long = Math.min(46, reach)
  shot(1050, (cx, k) => {
    if (k > 0.85 && Math.floor(k * 60) % 2) return
    const grown = Math.min(1, k * 5)
    const tilt = 0.34 * Math.sin(Math.min(1, k * 2.2) * 7) * Math.exp(-k * 3) - 0.24 * Math.min(1, k * 2)
    const end = (side: number): Spot => [x + side * Math.cos(tilt) * long * grown, y + side * Math.sin(tilt) * long * grown]
    for (const [edge, color] of [[2, '#0a0810'], [0, '#f2b632']] as const) {
      const foot = y + long * 1.1 * grown
      line(cx, x, y - 7, x, foot, 2 + edge, color)
      line(cx, x - 10 * grown, foot, x + 10 * grown, foot, 3 + edge, color)
      line(cx, ...end(-1), ...end(1), 2 + edge, color)
      dot(cx, x, y - 7, 6 + edge, color)
      for (const [px, py] of [end(-1), end(1)]) {
        for (const side of [-0.3, 0.3]) line(cx, px, py, px + long * side, py + long * 0.46, 0.6 + edge, edge ? color : '#fbe6b8')
        line(cx, px - long * 0.36, py + long * 0.46, px + long * 0.36, py + long * 0.46, 3 + edge, color)
      }
    }
  })
}

/** The High Priestess: a small ring of blue lights with her crescent in it. */
export function drawCrescent(at: Spot, wide: number, color: Color) {
  const [x, y] = onCanvas(at)
  const [w] = onCanvas([wide, 0])
  shot(620, (cx, k) => {
    const grown = Math.min(1, k * 4)
    const radius = w * 0.95 * grown * (k > 0.8 ? (1 - k) * 5 : 1)
    for (let i = 0; i < 34; i++) {
      const angle = (i / 34) * Math.PI * 2 + k * 4
      dot(cx, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, i % 4 ? 1 : 3, i % 4 ? (color === 'red' ? '#ff5a4a' : '#1395e0') : '#f5d2ae')
    }
    picture(cx, 'crescent', x, y + radius * 0.5, Math.max(0.4, w / 62) * grown)
  })
}

/** The World's wreath grows round the whole table. */
export function drawWreath(table: DOMRect) {
  const [x, y] = onCanvas([table.left + table.width / 2, table.top + table.height / 2])
  const [rx, ry] = onCanvas([(table.width / 2) * 0.96, (table.height / 2) * 0.92])
  shot(1150, (cx, k) => {
    const grown = 1 - (1 - Math.min(1, k * 2.6)) ** 3
    const left = k > 0.72 ? (1 - k) / 0.28 : 1
    for (let i = 0; i < 260; i++) {
      if (noise(i * 3.1) > left) continue
      const angle = (i / 260) * Math.PI * 2
      for (let row = 0; row < 3; row++) {
        const inner = 1 - row * 0.035
        const lit = (i + row * 9 + Math.floor(k * 150)) % 60 < 8
        dot(cx, x + Math.cos(angle) * rx * grown * inner, y + Math.sin(angle) * ry * grown * inner, 3, lit ? '#fff6d8' : ['#ee9c07', '#8d19ee', '#3f9a4a'][row])
      }
    }
    if (left <= 0.3) return
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + k * 2.4
      dot(cx, x + Math.cos(angle) * rx * grown * 1.02, y + Math.sin(angle) * ry * grown * 1.02, 7, i % 2 ? '#fff6d8' : '#ffc62a')
    }
  })
}

/** The Sun flies to a card. Its rays turn as it goes. */
export function drawSun(from: Spot, to: Spot) {
  const [[x0, y0], [x1, y1]] = [onCanvas(from), onCanvas(to)]
  const radius = Math.min(26, canvasSize().height * 0.09)
  const discs = [[1, '#f08a1c', 0], [0.88, '#ffc23a', 0.04], [0.64, '#ffe07a', 0.12], [0.36, '#fff6d8', 0.2]] as const
  shot(1150, (cx, k) => {
    const m = k < 0.45 ? 0 : soft((k - 0.45) / 0.55)
    const [x, y] = [mix(x0, x1, m), mix(y0, y1, m) - Math.sin(Math.PI * m) * 20]
    const size = radius * Math.min(1, k * 5) * (1 - 0.55 * m)
    const turned = k * 1.6
    halo(cx, x, y, size * 3.4, '#ff9a2a', 0.7)
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + turned
      const long = size * (1.55 + 0.3 * Math.sin(turned * 8 + i * 2.4))
      for (let d = size * 0.9; d < long; d += 1.5) dot(cx, x + Math.cos(angle) * d, y + Math.sin(angle) * d, Math.max(1, ((long - d) / radius) * 9), i % 2 ? '#fc6313' : '#f2b632')
    }
    for (const [part, color, off] of discs) {
      const r = size * part
      cx.fillStyle = color
      for (let q = -r; q <= r; q++) {
        const half = Math.sqrt(Math.max(0, r * r - q * q))
        cx.fillRect(Math.round(x - half - off * size), Math.round(y + q - off * size), Math.round(half * 2), 1)
      }
    }
  })
}

/** The moon rises, and its light falls on a card. Drawn behind the hand, so it takes the seconds since it began. */
export function drawMoon(cx: Pen, seconds: number, from: Spot, to: Spot) {
  const [[x, y0], [tx, ty]] = [onCanvas(from), onCanvas(to)]
  const size = Math.max(1, Math.round((canvasSize().height * 0.2) / 77))
  const risen = Math.min(1, seconds / 0.4)
  const y = y0 + (1 - risen) * 30
  halo(cx, x, y, 38 * size * 3.6, '#6f8ff0', 0.5 * risen)
  halo(cx, x, y, 38 * size * 2, '#fbdcae', 0.45 * risen)
  const reach = Math.min(1, Math.max(0, (seconds - 0.3) / 0.35))
  const [dx, dy] = [tx - x, ty - y]
  const long = Math.hypot(dx, dy)
  cx.globalAlpha = 0.34
  cx.fillStyle = '#8fa9ff'
  for (let d = 30 * size; d < long * reach; d += 2) {
    const half = 10 + (22 * d) / long
    for (let v = -half; v <= half; v += 2) {
      const px = Math.round((x + (dx * d) / long - (dy / long) * v) / 2)
      const py = Math.round((y + (dy * d) / long + (dx / long) * v) / 2)
      if ((1 - Math.abs(v) / half) * 0.8 > RAGGED[(px & 3) + ((py & 3) << 2)]) cx.fillRect(px * 2, py * 2, 2, 2)
    }
  }
  cx.globalAlpha = 1
  picture(cx, 'moon', x, y, size, risen)
}

/** The Devil's green and yellow fire, over something on the screen. */
export function hellfire(over: HTMLElement, ms: number) {
  shot(ms, (cx, k) => {
    if (!over.isConnected) return
    const box = over.getBoundingClientRect()
    const [x, y] = onCanvas([box.left, box.bottom])
    const [w, h] = onCanvas([box.width, box.height])
    const [left, wide, bottom] = [x - 4, w + 8, y + 2]
    const seconds = (k * ms) / 1000
    const high = h * 1.5 * (k < 0.72 ? 1 - (1 - Math.min(1, k * 3.6)) ** 2 : (1 - k) / 0.28)
    for (let i = 0; i < wide; i++) {
      const tip = high * Math.min(1, Math.min(i, wide - i) / 6) * (0.52 + 0.75 * smoke(i / 9, seconds * 2.6))
      for (let up = 0; up < tip; up++) {
        const sway = Math.sin(up * 0.11 - seconds * 9 + i * 0.05) * up * 0.07
        const n = smoke((i + sway) / 5, up / 11 - seconds * 5.5 + 9) * 0.62 + smoke((i + sway) / 2.6 + 40, up / 6 - seconds * 8 + 9) * 0.38
        const heat = 1.12 - (up / tip) * 1.02 + (n - 0.5) * 1.25
        if (heat < 0.14) continue
        cx.globalAlpha = heat < 0.34 ? 0.8 : 0.93
        cx.fillStyle = HELLFIRE[Math.min(7, Math.floor(heat * 6))]
        cx.fillRect(Math.round(left + i), Math.round(bottom - up - 1), 1, 1)
      }
    }
    cx.globalAlpha = 1
  })
}

/** Temperance's whirlpool of pink and orange water. `closed` is how far it has shut, from 0 to 1. */
export function drawWhirlpool(cx: Pen, seconds: number, at: Spot, closed: number) {
  const [x0, y0] = onCanvas(at)
  const { width, height } = canvasSize()
  const full = Math.min(width, height) * 0.3
  const radius = full * Math.min(1, seconds / 0.5) * (1 - closed)
  if (radius < 2) return
  for (let j = -Math.ceil(radius); j <= radius; j += 2) {
    for (let i = -Math.ceil(radius); i <= radius; i += 2) {
      const far = Math.hypot(i, j)
      const angle = Math.atan2(j, i)
      const edge = radius * (0.95 + 0.03 * Math.sin(angle * 5 + seconds * 6) + 0.03 * Math.sin(angle * 9 - seconds * 5))
      if (far > edge) continue
      const band = Math.floor((far + Math.sin(angle * 2 + seconds * 3) * 1.6) / Math.max(3, full / 16))
      const [a, b] = [noise(band + 3), noise(band * 7 + 1)]
      const arms = 1 + Number(band > 3) + Number(band > 8)
      const turn = (((angle + seconds * (2.2 + 6 / (band + 2)) + a * Math.PI * 2 + (far / full) * 2) / (Math.PI * 2)) * arms) % 1
      const v = (turn + 1) % 1
      cx.fillStyle = far > edge - 2.5 ? '#ffd1e6' : v < 0.1 + b * 0.24 ? (a < 0.62 ? '#fea715' : '#ff7fb0') : v > 0.94 - a * 0.3 ? '#a81f5e' : '#e0387e'
      cx.fillRect(Math.round((x0 + i) / 2) * 2, Math.round((y0 + j) / 2) * 2, 2, 2)
    }
  }
}
