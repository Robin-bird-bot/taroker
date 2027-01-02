import { grain } from '../sky'
import { GLYPHS } from '../runes'

/*
 * What moves over a name, a frame and a square of the palette: small pictures that fit onto themselves on every side. Each
 * says how bright a place is, from 0 to 1, and its colour comes from the tones of the dye. From design/feel/name-colors.js.
 */

export const TILE = { wide: 51, tall: 44 }
export type Pattern = (x: number, y: number) => number

export const TURN = 2 * Math.PI
/** What is left of a number after going round, also for one below zero. */
export const wrap = (value: number, round: number) => ((value % round) + round) % round
/** Soft waves that go on at the other side of the tile. From about -1 to 1. */
export function waves(x: number, y: number, seed: number) {
  const a = (x / TILE.wide) * TURN
  const b = (y / TILE.tall) * TURN
  return (
    (Math.sin(2 * a + b + seed) + Math.sin(a - 2 * b + seed * 2.3) + Math.sin(3 * a + 2 * b + seed * 3.1) + Math.sin(4 * a - 3 * b + seed * 1.7) * 0.7 + Math.sin(5 * a + 4 * b + seed * 4.1) * 0.5) / 3
  )
}

/** How far down is the same as how far across, in a tile that is not square. */
const SLOPE = TILE.wide / TILE.tall

export const rainbow: Pattern = (x, y) => wrap(x / TILE.wide + y / TILE.tall, 1)
export const shine: Pattern = (x, y) => {
  const at = wrap((x + y * SLOPE) / TILE.wide, 1)
  return at < 0.3 ? at / 0.3 : 0
}
/** The sides of a cut stone. */
export const facets = (shift: number): Pattern => (x, y) =>
  grain(wrap(Math.floor((x + shift + y * SLOPE) / 8.5), 6) + 1, wrap(Math.floor((x + shift - y * SLOPE) / 8.5), 6) + 3)
export const fire: Pattern = (x, y) => 0.5 + 0.34 * waves(x + 3 * Math.sin((y / TILE.tall) * 2 * TURN), y, 1) + 0.2 * waves(x, y, 5)
export const veins: Pattern = (x, y) => {
  const near = Math.abs(waves(x, y, 2) + 0.5 * waves(x, y, 7))
  return near < 0.1 ? 0.85 : near < 0.2 ? 0.55 : 0.1 + 0.1 * waves(x, y, 3)
}
export const bubbles: Pattern = (x, y) => {
  let bright = 0.3 + 0.22 * waves(x, y, 4)
  for (let i = 0; i < 9; i++) {
    const radius = 2 + grain(i, 2) * 3.4
    const across = Math.abs(wrap(x - grain(i, 5) * TILE.wide + TILE.wide / 2, TILE.wide) - TILE.wide / 2)
    const down = Math.abs(wrap(y - grain(i, 8) * TILE.tall + TILE.tall / 2, TILE.tall) - TILE.tall / 2)
    const far = Math.hypot(across, down)
    if (far < radius) bright = far > radius - 1.1 ? 0.9 : 0.6
  }
  return bright
}

/** Whether a sign has a pixel there. */
export const inGlyph = (sign: number, x: number, y: number) => GLYPHS[sign][y]?.[x] === '#'
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]]
export const isBesideGlyph = (sign: number, x: number, y: number) => AROUND.some(([a, b]) => inGlyph(sign, x + a, y + b))
/** Signs in three rows that are set off against each other. */
const ROW = 14.67
export const signs: Pattern = (x, y) => {
  const down = wrap(y, TILE.tall)
  const row = Math.floor(down / ROW)
  const across = wrap(x + row * 6, TILE.wide)
  const column = Math.floor(across / 17)
  const sign = Math.floor(grain(column + row * 3 + 1, 4) * 7)
  const [i, j] = [Math.floor(across - column * 17) - 5, Math.floor(down - row * ROW) - 3]
  return inGlyph(sign, i, j) ? 1 : isBesideGlyph(sign, i, j) ? 0.74 : 0.2 + 0.14 * waves(x, y, 6)
}
export const starry: Pattern = (x, y) => {
  const [across, down] = [wrap(x, TILE.wide), wrap(y, TILE.tall)]
  for (let i = 0; i < 13; i++) {
    const far = Math.abs(across - Math.floor(grain(i, 1) * TILE.wide)) + Math.abs(down - Math.floor(grain(i, 4) * TILE.tall))
    if (far === 0) return 1
    if (i < 5 && far === 1) return 0.95
  }
  return 0.42 + 0.34 * waves(x, y, 3)
}
const PENTACLE = ['..#####..', '.#..#..#.', '#...#...#', '#########', '#.##.##.#', '#..###..#', '#.#...#.#', '.##...##.', '..#####..']
export const pentacles: Pattern = (x, y) => {
  const down = wrap(y, TILE.tall)
  const row = Math.floor(down / ROW)
  const across = wrap(x + row * 8, TILE.wide)
  return PENTACLE[Math.floor(down - row * ROW) - 3]?.[Math.floor(across % 17) - 4] === '#' ? 1 : 0.36 + 0.2 * waves(x, y, 6)
}
export const water: Pattern = (x, y) => {
  const near = Math.abs(waves(x, y, 2) + 0.35 * waves(x, y, 7))
  return near < 0.1 ? 1 : near < 0.2 ? 0.78 : 0.34 + 0.24 * waves(x, y, 3)
}
export const steel: Pattern = (x, y) => {
  const along = wrap(x + y * SLOPE, TILE.wide)
  const at = along / TILE.wide
  return at < 0.1 ? 1 : at < 0.13 ? 0.72 : at > 0.2 && at < 0.24 ? 0.92 : 0.4 + 0.16 * grain(Math.floor(along), 3)
}
export const bolts: Pattern = (x, y) => {
  let nearest = 99
  for (let i = 0; i < 3; i++) {
    const step = (wrap(y + i * 9, TILE.tall) / TILE.tall) * 8
    const [from, to] = [0, 1].map((next) => (grain((Math.floor(step) + next) % 8, i + 2) - 0.5) * 9)
    const at = 8 + i * 17 + from + (to - from) * (step % 1)
    nearest = Math.min(nearest, Math.abs(wrap(x - at + TILE.wide / 2, TILE.wide) - TILE.wide / 2))
  }
  return nearest < 0.9 ? 1 : nearest < 2.2 ? 0.72 : 0.3 + 0.16 * waves(x, y, 4)
}
