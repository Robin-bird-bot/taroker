import { WAROT_ECONOMY, WAROT_PACKS, WAROT_SPELLS, WAROT_SPOILS, WAROT_WAR_ITEMS, type PackText, type SpellText, type SpoilText, type WarItemText } from '../../data'
import { RANKS, type Rank } from '../../engine/cards'
import { random, randomBelow, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { withPlayer, type Goods, type Owed, type Player, type WarotState } from './state'

/*
 * What goes with a player from round to round: gems, tomes, War items, banners and spoils. What each of them does is in
 * spells.ts, items.ts, weather.ts and auction.ts. Their words and every number come from src/data/.
 */

const NONE: Goods = { gems: [], tomes: [], items: [], banners: [], spoils: [], draws: 0, owed: [] }
export const goodsOf = ({ goods }: Pick<Player, 'goods'>): Goods => goods ?? NONE
export const withGoods = (state: WarotState, seat: Seat, change: Partial<Goods>): WarotState =>
  withPlayer(state, seat, { goods: { ...goodsOf(state.players[seat]), ...change } })

/** Looks something up by its name in the data. The list is read anew each time, so that something added later is found as well. */
const finder = <T extends { id: string }>(list: T[]) => (id: string): T => {
  const found = list.find((one) => one.id === id)
  if (!found) throw new Error(`There is no ${id}.`)
  return found
}
export const spellText: (id: string) => SpellText = finder(WAROT_SPELLS)
export const itemText: (id: string) => WarItemText = finder(WAROT_WAR_ITEMS)
export const spoilText: (id: string) => SpoilText = finder(WAROT_SPOILS)
export const packText: (id: string) => PackText = finder(WAROT_PACKS)

/** "4-10" is 4, 5, 6, 7, 8, 9 and 10, and "Q" only Q. */
export const ranksIn = (text: string): Rank[] => {
  const [from, to = from] = text.split('-') as Rank[]
  return RANKS.slice(RANKS.indexOf(from), RANKS.indexOf(to) + 1)
}

/** One of these by chance, each as likely as its weight says. */
export function weighted<T>(list: readonly T[], weight: (one: T) => number, seed: Seed): [T, Seed] {
  const [luck, next] = random(seed)
  let left = luck * list.reduce((sum, one) => sum + weight(one), 0)
  return [list.find((one) => (left -= weight(one)) < 0) ?? list.at(-1)!, next]
}
export function pickOne<T>(list: readonly T[], seed: Seed): [T, Seed] {
  const [at, next] = randomBelow(list.length, seed)
  return [list[at], next]
}
/** So many of something, made one after another. */
export function several<T>(count: number, make: (seed: Seed) => [T, Seed], seed: Seed): [T[], Seed] {
  const list: T[] = []
  for (let i = 0; i < count; i++) {
    let one: T
    ;[one, seed] = make(seed)
    list.push(one)
  }
  return [list, seed]
}

// ---------- Gems ----------

const { gems: GEMS, mostGemsShown } = WAROT_ECONOMY
export const GEM_WORTHS = GEMS.map(({ worth }) => worth)
export const drawGems = (count: number, seed: Seed): [number[], Seed] =>
  several(count, (now): [number, Seed] => {
    const [gem, next] = weighted(GEMS, ({ chance }) => chance, now)
    return [gem.worth, next]
  }, seed)
export const isGem = (worth: number) => GEM_WORTHS.includes(worth)

/** Changes small gems for bigger ones worth the same, until there are no more than this many. */
export function tradeUp(gems: number[], most: number): number[] {
  let now = gems.toSorted((a, b) => a - b)
  while (now.length > most) {
    const two = now.flatMap((a, i) => now.slice(i + 1).map((b) => [a, b] as const)).find(([a, b]) => isGem(a + b))
    if (!two) break
    now = now.toSpliced(now.indexOf(two[0]), 1)
    now = [...now.toSpliced(now.indexOf(two[1]), 1), two[0] + two[1]].sort((a, b) => a - b)
  }
  return now
}

/** What somebody gets for the rounds they have not been paid for: out of the bag for those they won, out of the chest for the others. */
export function wages(owed: Owed[], { gw, gl }: { gw: number; gl: number }, seed: Seed): [won: number[], lost: number[], Seed] {
  const count = (isWon: boolean) => owed.filter(({ won }) => (won === true) === isWon).reduce((sum, { times = 1 }) => sum + (isWon ? gw : gl) * times, 0)
  let won: number[]
  let lost: number[]
  ;[won, seed] = drawGems(count(true), seed)
  ;[lost, seed] = drawGems(count(false), seed)
  const all = won.length + lost.length
  if (all <= mostGemsShown) return [won, lost, seed]
  const share = (gems: number[]) => tradeUp(gems, Math.max(1, Math.round((mostGemsShown * gems.length) / all)))
  return [won.length > 0 ? share(won) : [], lost.length > 0 ? share(lost) : [], seed]
}
