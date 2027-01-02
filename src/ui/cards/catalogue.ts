import { TAROTS, type Game, type Tarot } from '../../data'
import { cardId, everyPlayingCard, isJoker, type PlayingCard, type Rank } from '../../engine/cards'

/** The two kinds of cards that have a back. */
type Deck = 'tarots' | 'playing'
/** Anything that is drawn as a card. */
export type AnyCard =
  /** `owner` is the seat of whoever it belongs to, if the cards around it are somebody else's. */
  | { kind: 'tarot'; id: string; tarot: Tarot; owner?: number }
  | { kind: 'playing'; id: string; card: PlayingCard }
  /** `owner` is the colour of the player it belongs to, which Warot's playing cards show. */
  | { kind: 'back'; id: 'back'; of: Deck; owner?: number }

const RANK_NAMES: Partial<Record<Rank, string>> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }
const capital = (word: string) => word[0].toUpperCase() + word.slice(1)

export const rankName = (rank: Rank) => RANK_NAMES[rank] ?? rank

export const playingCardName = (card: PlayingCard) =>
  isJoker(card)
    ? `${card.joker === 1 ? 'Red' : 'Black'} Joker`
    : `${rankName(card.rank)} of ${capital(card.suit)}`

export const suitName = capital

export const asItem = (card: PlayingCard): AnyCard => ({ kind: 'playing', id: cardId(card), card })

export function cardName(item: AnyCard): string {
  if (item.kind === 'tarot') return item.tarot.name
  if (item.kind === 'playing') return playingCardName(item.card)
  return item.of === 'tarots' ? 'Tarot back' : 'Card back'
}

/** Every card of one kind, in order, with its back at the end. */
export function catalogue(game: Game, set: Deck): AnyCard[] {
  const cards: AnyCard[] =
    set === 'tarots'
      ? TAROTS[game].map((tarot) => ({ kind: 'tarot', id: tarot.id, tarot }))
      : everyPlayingCard().map(asItem)
  return [...cards, { kind: 'back', id: 'back', of: set }]
}
