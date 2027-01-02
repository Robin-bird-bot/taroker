import type { Game } from '../data'
import type { OwnDeck } from '../games/taroker/decks'
import type { OwnDeck as WarotDeck } from '../games/warot/decks'
import { ritualOf, type TarotId } from '../games/taroker/state'
import { idIn, kindIn, type CardKey } from './cards'
import { isReady, startDeck, type Deck } from './decks'
import { copiesOf, type Profile } from './profile'

/*
 * What somebody brings to a table out of their profile. With friends the server looks it up there, so that nobody can bring
 * what they do not own.
 */

/** The cards of a deck, and how many of each. */
export type Cards = Deck['cards']
export interface Brings {
  /** The deck they play with. Null when it is not ready. */
  deck: Cards | null
  /** Which look each of their cards wears. Everybody sees it, in every mode. */
  worn: Profile['looks']['worn']
  /** The special colours they own, and the one their name has. */
  colors: string[]
  color: string | null
  /** The name that exists only once, if they have one. */
  username?: string
}

/** Every deck of a game. Who has never made one has the deck that everybody begins with. */
export const decksOf = (profile: Pick<Profile, 'decks'>, game: Game): { at: number; decks: Deck[] } => profile.decks[game] ?? { at: 0, decks: [startDeck(game)] }
/** The deck they have chosen, ready or not. */
export function chosenDeck(profile: Pick<Profile, 'decks'>, game: Game): Deck {
  const { at, decks } = decksOf(profile, game)
  return decks[at] ?? decks[0]
}
/** The cards of the deck they have chosen, or null while it is not ready. */
export function readyDeck(profile: Pick<Profile, 'decks' | 'cards'>, game: Game): Cards | null {
  const deck = chosenDeck(profile, game)
  return isReady(game, deck, (key) => copiesOf(profile, key)) ? deck.cards : null
}
export const bringsOf = (profile: Profile, game: Game): Brings => ({ deck: readyDeck(profile, game), worn: profile.looks.worn, colors: profile.colors, color: profile.color })

const countsIn = (cards: Cards, kind: string) => (Object.entries(cards) as [CardKey, number][]).flatMap(([key, count]) => (kindIn(key) === kind ? [[idIn(key), count] as const] : []))
/** The same deck as the rules of Taroker want it. */
export const forTaroker = (cards: Cards): OwnDeck => ({
  tarots: Object.fromEntries(countsIn(cards, 'tarot')) as Partial<Record<TarotId, number>>,
  rituals: Object.fromEntries(countsIn(cards, 'ritual').map(([id, count]) => [ritualOf(Number(id)), count])),
  cards: Object.fromEntries(countsIn(cards, 'card')),
})
/** And as the rules of Warot want it. */
export const forWarot = (cards: Cards): WarotDeck => {
  const [tarots, perks, spells, items, playing] = (['wtarot', 'perk', 'spell', 'item', 'card'] as const).map((kind) => Object.fromEntries(countsIn(cards, kind)))
  return { tarots, perks, spells, items, cards: playing }
}
