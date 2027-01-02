import { grain } from '../feel/sky'

/*
 * The little people who fight in front of the burning town: two duels, a troop that runs past, a ladder that is climbed, and
 * a bowman on the tower. Each is a handful of pixels. From design/feel/shop-tent.js.
 */

/** A colour the way a canvas keeps it in memory. */
export const packed = (color: string) => {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  return ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0
}
/** Puts one pixel somewhere. */
export type Dot = (x: number, y: number, color: number) => void

/** Coat, steel and shadow of the two sides. */
const SIDES = { red: ['#e03a40', '#ffd9a0', '#7a1420'].map(packed), blue: ['#5f8ae0', '#dfe6ff', '#26408a'].map(packed) }
type Side = keyof typeof SIDES
const [BLACK, SPARK, WOOD] = ['#0b0306', '#fff0b0', '#8a4a20'].map(packed)
type Pose = 'dead' | 'up' | 'hit' | 'low' | 'spear' | 'flag' | 'bow'

/** Somebody who stands on `x`, `y` and looks to the right, or to the left with `faces` -1. */
function person(dot: Dot, x: number, y: number, faces: number, side: Side, pose: Pose, step: number, isTall = true) {
  const [coat, steel, shade] = SIDES[side]
  const put = (ahead: number, up: number, color: number) => dot(x + ahead * faces, y - up, color)
  if (pose === 'dead') {
    for (let i = -3; i < 4; i++) put(i, 0, i > 1 ? steel : i < -1 ? BLACK : coat)
    put(0, 1, coat)
    return
  }
  const stride = Math.abs(step % 2)
  for (const [ahead, up] of [[-1 + stride, 0], [1 - stride, 0], [-1, 1], [1, 1]]) put(ahead, up, BLACK)
  const head = isTall ? 5 : 4
  for (let up = 2; up < head; up++) for (let ahead = -1; ahead < 2; ahead++) put(ahead, up, ahead < 0 ? shade : coat)
  for (const [ahead, up, color] of [[0, 0, steel], [1, 0, BLACK], [0, 1, steel], [1, 1, steel], [-1, 1, shade], [-1, 2, coat], [0, 2, coat]]) put(ahead, head + up, color)
  const weapon = (spots: number[][], isSteel: (ahead: number, up: number) => boolean) => spots.forEach(([ahead, up]) => put(ahead, head + up, isSteel(ahead, up) ? steel : coat))
  switch (pose) {
    case 'up': return weapon([[2, -1], [2, 0], [2, 1], [3, 2], [3, 3]], (_, up) => up > -1)
    case 'hit': return weapon([[2, -1], [3, -1], [4, -1], [5, -1], [6, -1]], (ahead) => ahead > 2)
    case 'low': return weapon([[2, -2], [3, -3], [4, -4], [5, -5]], (ahead) => ahead > 2)
    case 'spear':
      for (let i = -3; i < 7; i++) put(i, head - 1 + (i > 2 ? 1 : 0), i > 4 ? steel : WOOD)
      return put(2, head - 1, coat)
    case 'flag':
      for (let up = 2; up < 12; up++) put(2, up, WOOD)
      for (let up = 8; up < 12; up++) for (let i = 1; i > -5 + (up % 2); i--) put(i, up, up === 8 ? shade : coat)
      return
    case 'bow':
      put(2, head - 1, coat)
      for (const [ahead, up] of [[3, -2], [4, -1], [4, 0], [3, 1]]) put(ahead, head + up, WOOD)
  }
}

/** Two who meet and trade blows, until one stays down. Then the next two come. */
function duel(dot: Dot, x: number, y: number, t: number, seed: number) {
  const each = 7.4
  const nth = Math.floor(t / each + seed)
  const now = (t / each + seed - nth) * each
  const winner = grain(nth * 1.7, seed * 9 + 3) < 0.5 ? 0 : 1
  for (const i of [0, 1]) {
    const faces = i ? -1 : 1
    let away = 15 - now * 7.3
    let pose: Pose = 'low'
    if (now >= 1.5 && now < 5.1) {
      const blow = Math.floor((now - 1.5) / 0.36)
      const isMine = (blow + i) % 2 === 0
      away = isMine ? 3.4 : 4.4
      pose = isMine ? (blow % 3 === 1 ? 'hit' : 'up') : 'low'
      if ((now - 1.5) % 0.36 < 0.16 && i === blow % 2 && blow > 0) for (const [a, b] of [[0, -4], [1, -5], [-1, -3]]) dot(x + a, y + b, SPARK)
    } else if (now >= 5.1 && i !== winner) {
      if (now > 6.8) continue
      away = 5
      pose = 'dead'
    } else if (now >= 5.1) {
      away = now < 6.3 ? 4 : 4 + (now - 6.3) * 9
      pose = now < 6.3 && Math.floor(now * 5) % 2 ? 'up' : 'low'
    }
    const isLeaving = now > 6.3 && i === winner
    person(dot, Math.round(x - faces * away), y, isLeaving ? -faces : faces, i ? 'blue' : 'red', pose, now < 1.5 || now > 6.3 ? Math.floor(now * 6) : 0)
  }
}
/** Five of them, one with a flag. */
function troop(dot: Dot, middle: number, edge: number, t: number) {
  const each = 17
  const nth = Math.floor(t / each)
  const now = t % each
  if (now > 11.5) return
  for (let i = 0; i < 5; i++) {
    const faces = nth % 2 ? -1 : 1
    const across = (-86 + now * 16 - i * (9 + grain(i, nth) * 3)) * faces
    if (Math.abs(across) > 78) continue
    const step = Math.floor(now * 7 + i)
    person(dot, Math.round(middle + across), edge - 7 - (step % 2), faces, nth % 2 ? 'blue' : 'red', i === 1 ? 'flag' : 'spear', step)
  }
}
function ladder(dot: Dot, middle: number, edge: number, t: number) {
  const each = 9
  for (let i = 0; i < 3; i++) {
    const nth = Math.floor(t / each + i / 3)
    const now = t / each + i / 3 - nth
    let [across, up, pose]: [number, number, Pose] = [52.4 - (now - 0.72) * 9, 44, Math.floor(t * 5) % 2 ? 'hit' : 'up']
    if (now < 0.72) {
      up = 9 + (now / 0.72) * 33
      across = 61.6 - (up - 8) * 0.272
      pose = 'low'
    } else if (grain(nth, i + 40) < 0.55) {
      const falling = (now - 0.72) * each
      up = 42 + falling * 6 - falling * falling * 19
      across = 52.6 + falling * 9
      pose = 'up'
      if (up < 7) continue
    }
    person(dot, Math.round(middle + across), Math.round(edge - up), -1, 'red', pose, Math.floor(now * 34), false)
  }
  person(dot, Math.round(middle + 47.6), edge - 44, 1, 'blue', Math.floor(t * 3.1) % 3 === 0 ? 'hit' : 'up', 0, false)
}
function bowman(dot: Dot, middle: number, edge: number, t: number) {
  person(dot, Math.round(middle + 39), edge - 75, -1, 'blue', 'bow', 0, false)
  const now = t % 2.9
  if (now >= 1.3) return
  const [x, y] = [middle + 36 - now * 62, edge - 79 - now * 16 + now * now * 34]
  for (let i = 0; i < 3; i++) dot(Math.round(x + i), Math.round(y + (now < 0.5 ? i * 0.3 : -i * 0.7)), i ? WOOD : SPARK)
}
/** Everyone, `t` seconds in. `edge` is where the counter begins. */
export function siege(dot: Dot, middle: number, edge: number, t: number) {
  duel(dot, Math.round(middle - 63), edge - 7, t, 0.1)
  duel(dot, Math.round(middle + 65), edge - 7, t, 0.55)
  ladder(dot, middle, edge, t)
  bowman(dot, middle, edge, t)
  troop(dot, middle, edge, t)
}
