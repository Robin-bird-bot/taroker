import { TAROTS, type Game, type Tarot } from '../../data'
import { cardId, everyPlayingCard, isJoker, type PlayingCard, type Rank } from '../../engine/cards'
import type { CardSet } from '../router'

/** Anything the gallery can show. */
export type AnyCard =
  | { kind: 'tarot'; id: string; tarot: Tarot }
  | { kind: 'playing'; id: string; card: PlayingCard }
  /** `owner` is the colour of the player it belongs to, which Warot's playing cards show. */
  | { kind: 'back'; id: 'back'; of: CardSet; owner?: number }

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

/** Which lettering files spell a card's name. */
export function nameLettering(item: AnyCard, game: Game): string[] {
  if (item.kind === 'tarot') return [`${game}/${item.id}`]
  if (item.kind === 'back') return [item.of === 'tarots' ? 'playing/tarot-back' : 'playing/card-back']
  if (isJoker(item.card)) return ['playing/joker']
  return [`playing/${item.card.rank}`, `playing/${item.card.suit}`]
}

/** Every card in one part of the gallery, in order, with its back at the end. */
export function catalogue(game: Game, set: CardSet): AnyCard[] {
  const cards: AnyCard[] =
    set === 'tarots'
      ? TAROTS[game].map((tarot) => ({ kind: 'tarot', id: tarot.id, tarot }))
      : everyPlayingCard().map(asItem)
  return [...cards, { kind: 'back', id: 'back', of: set }]
}
