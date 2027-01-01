import type { Screen, Shape } from '../../../table/screen'

/*
 * Where everything stands at the end of a tournament, in u. Pure, so it can be checked for every screen.
 * From `lay` in design/feel/warot-victory.js.
 */

/** When a banner begins to roll down, in seconds: each on a note of the trumpets. */
export const ROLLS = [0.45, 1.35, 1.35, 2.7, 3.15]
/** The notes of the trumpets, in seconds. The last one is the chord on which the winner comes. */
export const NOTES = [0, 0.15, 0.3, 0.45, 0.9, 1.2, 1.35, 2.25, 2.4, 2.55, 2.7, 3.15, 3.6]
export const CHORD = 3.6

/** From the middle of the screen, how wide and how long. The first one hangs behind the winner down to the floor. */
const BANNERS: Record<Shape, (floor: number) => [aside: number, wide: number, long: number][]> = {
  computer: (floor) => [[0, 33, floor - 5], [-31, 18, 46], [31, 18, 46], [-54, 18, 37], [54, 18, 37]],
  sideways: (floor) => [[0, 24, floor - 2], [-22, 13, 27], [22, 13, 27], [-39, 13, 21], [39, 13, 21]],
  upright: (floor) => [[0, 25, floor - 6], [-19.4, 12.4, 42], [19.4, 12.4, 42]],
}
/** Which side they come in from, and how far down their mouths are, in parts of the screen. */
const TRUMPETS: Record<Shape, { long: number; at: [isRight: boolean, down: number][] }> = {
  computer: { long: 42, at: [[false, 0.56], [false, 0.7], [true, 0.56], [true, 0.7]] },
  sideways: { long: 30, at: [[false, 0.6], [true, 0.6]] },
  upright: { long: 22, at: [[false, 0.4], [false, 0.49], [true, 0.4], [true, 0.49]] },
}
const SIZES: Record<Shape, { floor: number; tall: number; low: number; name: number; sword: number; tarot: number; between: number; lower: number; middle: number; crown: number }> = {
  computer: { floor: 0.72, tall: 31, low: 3.6, name: 4.6, sword: 21, tarot: 17, between: 23, lower: 6.4, middle: 9, crown: 7.4 },
  sideways: { floor: 0.69, tall: 21, low: 2.4, name: 1.8, sword: 14, tarot: 11.6, between: 16, lower: 4, middle: 4.4, crown: 4.8 },
  upright: { floor: 0.585, tall: 27, low: 3, name: 4.4, sword: 14.4, tarot: 13.4, between: 16.4, lower: 5, middle: 8, crown: 6.8 },
}
/** How high the Tarots hang, in parts of their width. */
const HANGS: Record<Shape, number> = { computer: 0.62, sideways: 0.66, upright: 0.86 }
/** From five others on everything is closer together. */
const MANY = { computer: 17, sideways: 11.5, upright: 8.6 }
/** Letters, in u: the line with the winner's name, and the names of the others. */
const LETTERS: Record<Shape, { won: number; wonMany: number; name: number; nameMany: number }> = {
  computer: { won: 8, wonMany: 6.6, name: 3, nameMany: 2.5 },
  sideways: { won: 5.4, wonMany: 4.6, name: 2.3, nameMany: 2 },
  upright: { won: 6.6, wonMany: 5.6, name: 2.4, nameMany: 2.1 },
}
/** What the computer players were like, under their rounds, in f: on an upright phone in two lines, and with many of them only how they play. */
const KIND: Record<Shape, number> = { computer: 1.5, sideways: 1.4, upright: 1.35 }
const KIND_MANY = 1.2
/** How wide a letter of Alagard is, on average, in parts of its size. */
const LETTER = 0.54

/** The middle of each sword, from the middle of the screen: by turns on the left and on the right. */
function swordsAside(shape: Shape, count: number): number[] {
  const isMany = count > 4
  if (shape === 'upright') {
    if (!isMany) return count < 3 ? [[0], [-12, 12]][count - 1] : [-7, 7, -19, 19].slice(0, count)
    // Two lines: four, and the rest in the middle below them.
    return Array.from({ length: count }, (_, i) => (i < 4 ? -19.5 + i * 13 : (i - 4 - (count - 5) / 2) * 13))
  }
  const [first, apart] = shape === 'computer' ? (isMany ? [29, 12] : [36, 18]) : isMany ? [21, 9.4] : [25, 16]
  return Array.from({ length: count }, (_, i) => (count === 1 || i % 2 ? 1 : -1) * (first + Math.floor(i / 2) * apart))
}

/** An upright phone that is not so high, and what its floor is at. */
const SHORT = { below: 100, floor: 0.53 }
/** Under the swords: the button to go on, and the lines each of them has. */
const BUTTON = 4.3
const linesOf = (letter: number, kind: number) => 1.2 + 2 * letter + (kind && 0.4 + 1.15 * kind)
/**
 * On an upright phone the swords are below the winner's name, in two lines from five on. Gives back how high they are, and
 * where the stone is that each line of them stands in.
 */
function swordsBelow(height: number, from: number, isMany: boolean, letter: number, kind: number) {
  const text = linesOf(letter, kind)
  const rows = isMany ? 2 : 1
  const sword = Math.min(isMany ? MANY.upright : SIZES.upright.sword, (height - BUTTON - from) / rows - text)
  const last = Math.min(height * (isMany ? 0.907 : 0.885), height - BUTTON - text)
  return { sword, lines: isMany ? [last - sword - text, last] : [last] }
}

/** `hasKinds`: below each name is also what kind of computer player it was. */
export function victoryPlaces({ shape, full, height, f, u }: Screen, others: number, tarots: number, winner: number, hasKinds = false) {
  const size = SIZES[shape]
  const isMany = others > 4
  const isUpright = shape === 'upright'
  const floor = height * (isUpright && height < SHORT.below ? SHORT.floor : size.floor)
  const letters = LETTERS[shape]
  const aside = swordsAside(shape, others)
  const sorted = [...aside.slice(0, isUpright ? 4 : undefined)].sort((a, b) => a - b)
  /** The room a name has: up to the next one, or to the edge of the screen. */
  const room = Math.min(13 + (isMany ? 0 : 5), ...sorted.slice(1).map((x, i) => x - sorted[i]), 2 * (full / 2 - Math.max(...sorted.map(Math.abs)))) - 0.8
  /** The line in the middle stays clear of the names beside it. */
  const wide = isUpright ? full - 4 : 2 * (Math.min(...aside.map(Math.abs)) - room / 2) - 1
  const won = Math.min(letters[isMany ? 'wonMany' : 'won'], wide / (winner * LETTER))
  const letter = letters[isMany ? 'nameMany' : 'name']
  const kind = hasKinds ? ((isMany && isUpright ? KIND_MANY : KIND[shape]) * f) / u : 0
  const { sword, lines } = isUpright
    ? swordsBelow(height, floor + size.name + won + 5.4, isMany, letter, isMany ? kind : 2 * kind)
    : { sword: isMany ? MANY[shape] : size.sword, lines: [floor + (shape === 'computer' ? 3 : 1.6)] }
  return {
    isMany,
    floor,
    /** The winner, standing a little behind the edge of the steps. */
    winner: { left: full / 2 - (size.tall * 102) / 88 / 2, top: floor - size.tall + size.low, tall: size.tall },
    crown: { left: full / 2 - 5, top: floor - size.tall + size.low - size.crown, wide: 10 },
    tarots: Array.from({ length: tarots }, (_, i) => {
      const out = i - (tarots - 1) / 2
      return {
        left: full / 2 + out * size.between - size.tarot / 2,
        top: floor - size.tall - size.tarot * HANGS[shape] + Math.abs(out) * size.lower - (out ? 0 : size.middle),
        wide: size.tarot,
        lean: out * 9,
        isMiddle: out === 0,
      }
    }),
    swords: aside.map((x, i) => ({ middle: full / 2 + x, top: (isUpright && i > 3 ? lines[1] : lines[0]) - sword, tall: sword })),
    won: { top: floor + size.name, size: won },
    /** How large the names of the others are, by how many letters they have. */
    name: (length: number) => Math.min(letter, room / (length * LETTER)),
    score: letter,
    /** Letters of what kind they were, and how wide that can be. */
    kind: { size: kind, wide: isUpright && !isMany ? 11 : room + 0.6 },
    banners: BANNERS[shape](floor).map(([x, width, long], i) => ({ aside: x, width, long, rolls: ROLLS[i], sways: i * 1.7 })),
    trumpets: TRUMPETS[shape].at.map(([isRight, down], i) => ({ isRight, down, long: TRUMPETS[shape].long * (i % 2 && shape !== 'sideways' ? 0.86 : 1), sways: i })),
  }
}
export type VictoryPlaces = ReturnType<typeof victoryPlaces>
