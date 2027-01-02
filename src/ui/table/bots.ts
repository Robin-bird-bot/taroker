import { useSyncExternalStore } from 'react'
import { BOT_KINDS, GAMES, type Game } from '../../data'
import { RANDOM, readChosen, settleBrain, USUAL, type Brain, type Chosen } from '../../engine/brains'
import { read, write } from './kept'

/*
 * How well each computer player thinks and how it likes to play, as chosen on this device, by its place among the
 * computer players of the table. At a table with friends the choices of its host count.
 */

type Every = Record<Game, Chosen[]>
const KEY = 'taroker.bots'
/** As many as there can ever be. */
export const MOST_BOTS = 7

/** Reads what was remembered. What is missing or not there any more is as usual. */
export function parseBots(saved: string | null): Every {
  let from: Partial<Record<Game, unknown>> | null = null
  try {
    from = JSON.parse(saved ?? 'null')
  } catch {
    // Damaged. Everything is as usual.
  }
  const those = (game: Game) => {
    const list = from?.[game]
    return Array.isArray(list) ? list.slice(0, MOST_BOTS).map((each) => readChosen(each, BOT_KINDS[game])) : []
  }
  return Object.fromEntries(GAMES.map((game) => [game, those(game)])) as unknown as Every
}
let current = parseBots(read(KEY))
const listeners = new Set<() => void>()
function set(game: Game, list: Chosen[]) {
  current = { ...current, [game]: list }
  write(KEY, current)
  listeners.forEach((listener) => listener())
}

/** What is chosen for this one. A new one is like the last before it. */
const at = (list: readonly Chosen[], place: number): Chosen => list[place] ?? list.at(-1) ?? USUAL
export const chosenBots = (game: Game, count: number): Chosen[] => Array.from({ length: count }, (_, place) => at(current[game], place))
export const chooseBot = (game: Game, place: number, chosen: Chosen) => set(game, chosenBots(game, Math.max(place + 1, current[game].length)).with(place, chosen))
/** What this one has is for all of them. */
export const chooseEveryBot = (game: Game, chosen: Chosen) => set(game, Array.from({ length: MOST_BOTS }, () => chosen))
/** Somebody is taken away from the table, and what was chosen for them goes too. */
export const forgetBot = (game: Game, place: number) => set(game, current[game].filter((_, i) => i !== place))
export const resetBots = (game: Game) => set(game, [])

/** Says so whenever something else is chosen. */
export const onBots = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export function useChosenBots(game: Game, count: number): Chosen[] {
  useSyncExternalStore(onBots, () => current, () => current)
  return chosenBots(game, count)
}

/** What becomes of it when a game begins on this device. */
export const settleBots = (game: Game, count: number, seed: number): Brain[] => chosenBots(game, count).map((chosen, place) => settleBrain(chosen, BOT_KINDS[game], (seed ^ 0x7b07) + place * 7919))
/** "Hard", "Defensive", or "Random". */
export const wordsFor = (game: Game, { level, archetype }: Chosen): [level: string, archetype: string] => {
  const { levels, archetypes } = BOT_KINDS[game]
  const nameIn = (kinds: typeof levels, id: string) => (id === RANDOM ? 'Random' : (kinds.find((kind) => kind.id === id)?.name ?? 'Random'))
  return [nameIn(levels, level), nameIn(archetypes, archetype)]
}
