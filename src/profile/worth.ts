import { CARDS, KINDS, startOf, type CardKey } from './cards'
import { copiesOf, type Profile } from './profile'

/** What a profile holds beyond what everybody begins with, in a few numbers. */
export interface Worth {
  tickets: number
  /** Cards beyond those from the beginning, decks of their own, special colours, and rounds in the stats. */
  cards: number
  decks: number
  colors: number
  rounds: number
}
export function worthOf(profile: Profile): Worth {
  const extra = (key: CardKey) => copiesOf(profile, key) - startOf(key)
  return {
    tickets: profile.tickets,
    cards: KINDS.reduce((sum, kind) => sum + CARDS[kind].reduce((more, key) => more + extra(key), 0), 0),
    decks: Object.values(profile.decks).reduce((sum, { decks }) => sum + decks.length, 0),
    colors: profile.colors.length,
    rounds: Object.values(profile.stats).reduce((sum, { people, bots }) => sum + people.rounds[0] + bots.rounds[0], 0),
  }
}
/** Whether there is anything in it that somebody could miss. */
export const hasOwn = ({ cards, decks, colors, rounds }: Worth) => cards + decks + colors + rounds > 0
