import { TAROTS, type Game } from '../../data'
import said from '../../data/shopkeeper-lines.json'

/* What those who sell say. The lines are Wyatt's, and they are all in src/data/shopkeeper-lines.json. */

export type Keeper = 'righty' | 'lefty' | 'oracle'
export type Occasion = 'enter' | 'afterManyGames' | 'bought' | 'boughtSpecial' | 'clicked' | 'tooExpensive' | 'hasItAlready'
/** Who sells there: the Oracle has the packs of both games. */
export const keeperOf = (game: Game, sign: string): Keeper => (sign === 'packs' ? 'oracle' : game === 'warot' ? 'righty' : 'lefty')

const one = <T,>(list: readonly T[], chance: () => number) => list[Math.floor(chance() * list.length)]
/** A word nobody has ever heard. */
function gibberish(chance: () => number): string {
  const letters = Array.from({ length: 3 + Math.floor(chance() * 5) }, (_, i) => one([...(i % 2 ? 'aeiouyu' : 'bcdfghjklmnpqrstvwxzzxq')], chance) + (chance() < 0.25 ? one([...'xzkvgh'], chance) : ''))
  return letters.join('').replace(/^./, (letter) => letter.toUpperCase())
}

/** Which lines were said last, so that none comes twice in a row and most of a list is used before one comes again. */
const lately = new Map<string, number[]>()
export function lineFor(keeper: Keeper, occasion: Occasion, player: string, chance: () => number = Math.random): string {
  const lines: readonly string[] = (said[keeper] as Partial<Record<Occasion, string[]>>)[occasion] ?? said[keeper].bought
  const key = `${keeper} ${occasion}`
  const before = lately.get(key) ?? []
  const left = lines.map((_, i) => i).filter((i) => lines.length === 1 || !before.includes(i))
  const which = one(left, chance)
  const now = [...before, which]
  lately.set(key, now.length > lines.length * 0.6 ? now.slice(1) : now)
  return lines[which]
    .replace('{character}', () => one(TAROTS.taroker, chance).name.replace(/^The /, 'the '))
    .replace('{player}', () => player)
    .replace('{gibberish}', () => gibberish(chance))
    .replace('{oddName}', () => one(said.oddNames, chance))
}
