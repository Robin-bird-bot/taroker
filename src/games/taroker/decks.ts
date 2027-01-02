import { cardId, everyPlayingCard, isJoker } from '../../engine/cards'
import { copyNumbers } from '../../engine/copies'
import { shuffle, type Seed } from '../../engine/random'
import type { TableCard } from './cards'
import { STANDARD, type GameSettings } from './settings'
import { ritualCopy, type HeldTarot, type RitualId, type TarotId } from './state'
import { themeOf, THEMES, type Theme } from './themes'

/*
 * Decks that the players bring themselves. What may be in one, and who owns what, is checked before the game
 * (`src/profile/decks.ts`): here it is only dealt from. Each copy has a name of its own, see `engine/copies.ts`.
 */

/** How many of each card are in somebody's deck. What is not in it is left out. */
export interface OwnDeck {
  tarots: Partial<Record<TarotId, number>>
  rituals: Partial<Record<RitualId, number>>
  /** By their `cardId`, and all Jokers together as "joker". */
  cards: Record<string, number>
}

/** The settings of a game in which everyone brings a deck. What is in the decks is not for the settings to say. */
export const withDecks = (settings: GameSettings): GameSettings => ({ ...settings, decks: true, burdens: STANDARD.burdens, tarots: STANDARD.tarots, rituals: true, ritualsOff: STANDARD.ritualsOff })

const SUITED = everyPlayingCard().filter((card) => !isJoker(card))
/** Every playing card of a deck, in order, without telling copies apart. */
export const cardsOf = ({ cards }: OwnDeck): TableCard[] => [
  ...SUITED.flatMap((card) => Array.from({ length: cards[cardId(card)] ?? 0 }, (): TableCard => ({ ...card }))),
  // Half of them red and half of them black.
  ...Array.from({ length: cards.joker ?? 0 }, (_, i): TableCard => ({ joker: i < (cards.joker ?? 0) / 2 ? 1 : 2 })),
]
export const ritualsOf = ({ rituals }: OwnDeck): RitualId[] => Object.entries(rituals).flatMap(([id, count = 0]) => Array<RitualId>(count).fill(Number(id)))
export const tarotsOf = ({ tarots }: OwnDeck): TarotId[] => (Object.entries(tarots) as [TarotId, number][]).flatMap(([id, count]) => Array<TarotId>(count).fill(id))
/** The themes of a deck: the Burdens that are in it. */
export const themesIn = (deck: OwnDeck): Theme[] => THEMES.filter((theme) => tarotsOf(deck).some((id) => themeOf(id) === theme))

/** Gives each of these a name of its own. `list` is in order, so that equal ones are beside each other. */
function named<T, Named>(list: readonly T[], keyOf: (one: T) => string, name: (one: T, nth: number) => Named, seed: Seed): [Named[], Seed] {
  const done: Named[] = []
  for (let at = 0; at < list.length; ) {
    const count = list.filter((one) => keyOf(one) === keyOf(list[at])).length
    let numbers: number[]
    ;[numbers, seed] = copyNumbers(count, seed)
    done.push(...numbers.map((nth) => name(list[at], nth)))
    at += count
  }
  return [done, seed]
}
/** All that is in a deck, shuffled. */
export function dealt(deck: OwnDeck, seed: Seed): { tarots: HeldTarot[]; rituals: RitualId[]; cards: TableCard[]; seed: Seed } {
  let tarots: HeldTarot[], rituals: RitualId[], cards: TableCard[]
  ;[tarots, seed] = named(tarotsOf(deck), (id) => id, (id, nth): HeldTarot => (nth === 1 ? id : `${id}#${nth}`), seed)
  ;[rituals, seed] = named(ritualsOf(deck), String, ritualCopy, seed)
  ;[cards, seed] = named(cardsOf(deck), cardId, (card, nth) => (nth === 1 ? card : { ...card, nth }), seed)
  ;[tarots, seed] = shuffle(tarots, seed)
  ;[rituals, seed] = shuffle(rituals, seed)
  return { tarots, rituals, cards, seed }
}
