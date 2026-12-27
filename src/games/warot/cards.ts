import { isJoker, RANKS, SUITS, type PlayingCard, type Rank } from '../../engine/cards'

/**
 * One card in a player's deck. Its key stays the same all game, but what it is can change: a 2 can become
 * another card, so a deck may hold the same card twice.
 */
export interface Held {
  key: string
  card: PlayingCard
}

export const isRed = (card: PlayingCard) =>
  isJoker(card) ? card.joker === 1 : card.suit === 'swords' || card.suit === 'pentagrams'

/** 2 is lowest and King highest. Aces and Jokers are handled where they fight. */
const strength = (rank: Rank) => RANKS.indexOf(rank) + 1
const isFace = (rank: Rank) => rank === 'J' || rank === 'Q' || rank === 'K'

export type Winner = 'attacker' | 'defender' | 'tie'

/** Who wins a fight. A tie is two cards of the same rank and colour: the attacker decides what happens. */
export function fight(attacker: PlayingCard, defender: PlayingCard): Winner {
  const attackerWins = (yes: boolean): Winner => (yes ? 'attacker' : 'defender')
  const a = isJoker(attacker) ? 'joker' : attacker.rank
  const b = isJoker(defender) ? 'joker' : defender.rank
  if (a === b) return isRed(attacker) === isRed(defender) ? 'tie' : attackerWins(isRed(attacker))
  if (a === 'joker' || b === 'joker') return attackerWins(b === 'joker')
  if (a === 'A') return attackerWins(isFace(b))
  if (b === 'A') return attackerWins(!isFace(a))
  return attackerWins(strength(a) > strength(b))
}

/** Everything a 2 can become: any card from 3 to Ace, in any suit. */
export const AFTER_TWO: PlayingCard[] = SUITS.flatMap((suit) => RANKS.filter((rank) => rank !== '2').map((rank) => ({ suit, rank })))
