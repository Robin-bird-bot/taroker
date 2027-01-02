import { line, type Pen } from './shapes'

/* Signs of a kind nobody can read, and the circles they stand in. From design/feel/name-colors.js and name-colors-warot.js. */

const rows = (picture: string) => picture.split('/')
/** Small ones, five pixels wide. */
export const RUNES = [
  '#.#.#/.###./..#../.###./#.#.#', '..#../.#.#./#...#/.###./..#..', '#...#/##.##/#.#.#/#...#/#...#', '.###./#...#/..##./...../..#..',
  '#####/..#../.###./..#../#####', '#..#./#.#../##.##/#.#../#..#.', '..#../#####/..#../.#.#./#...#',
].map(rows)
/** Larger ones, seven pixels wide and nine high. */
export const GLYPHS = [
  '.#####./#.....#/#..#..#/#.###.#/#..#..#/#.....#/.#####./...#.../..###..', '..###../.##..../##...../##....#/.##..##/..####./...#.../..###../...#...',
  '#..#..#/#..#..#/#..#..#/.#####./...#.../..###../...#.../...#.../..###..', '#######/.#...#./..#.#../...#.../..#.#../.#.#.#./.#####./#.....#/#######',
  '...#.../..#.#../..#.#../.#...#./.#####./#.....#/#######/...#.../..###..', '#######/#....../#.####./#.#..#./#.#.##./#.#..../#.#####/#....../#......',
  '...#.../.#####./#..#..#/#..#..#/.#####./...#.../.#####./...#.../...#...',
].map(rows)

/** Draws one of them around a place, in the colour the pen has. Each of its pixels is `size` large. */
export function drawSign(cx: Pen, sign: readonly string[], x: number, y: number, size = 1) {
  const [left, top] = [Math.round(x) - (sign[0].length >> 1) * size, Math.round(y) - (sign.length >> 1) * size]
  sign.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === '#') cx.fillRect(left + i * size, top + j * size, size, size)
  })
}
/** A thin circle of single pixels. */
export function drawRing(cx: Pen, x: number, y: number, radius: number, color: string) {
  cx.fillStyle = color
  for (let turn = 0; turn < 2 * Math.PI; turn += 0.7 / Math.max(1, radius)) cx.fillRect(Math.round(x + Math.cos(turn) * radius), Math.round(y + Math.sin(turn) * radius), 1, 1)
}
/** A star of five lines. `turn`: where its first point is. */
export function drawStar(cx: Pen, x: number, y: number, radius: number, turn: number, color: string) {
  const points = Array.from({ length: 5 }, (_, i) => turn + i * 0.8 * Math.PI).map((at) => [x + Math.cos(at) * radius, y + Math.sin(at) * radius])
  points.forEach(([left, top], i) => line(cx, left, top, points[(i + 1) % 5][0], points[(i + 1) % 5][1], 1, color))
}
