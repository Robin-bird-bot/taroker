import { isJoker, RANKS, SUITS, type PlayingCard, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import type { Perk } from './state'

/** The perk something came from. `unseenBy`: that player may not know, because the card with the perk was Hidden. */
export interface Origin {
  perk: Perk
  unseenBy?: Seat
}

/** What has happened to a card this round. All of it is gone when the round ends. */
export interface Marks {
  /** The Sun: always face up in play. */
  glowing?: true
  /** The Moon: the other player never sees it. */
  hidden?: true
  /** What stands in front of it, and the perk of another card that put it there. */
  shield?: number
  shieldFrom?: Origin
  /** A Mine that is ready. Only its owner knows. */
  armed?: true
  /** Which way Overcharge goes. It starts at 1. */
  charge?: 1 | -1
  /** How many of its owner's cards died next to an Avenger. */
  avenged?: number
  /** How many turns a Warm Up waited in the hand. */
  warmth?: number
  /** How many fights a Scout lost. */
  losses?: number
  /** How many times an Infinite came back. */
  deaths?: number
  /** The Curses of the cards it killed. */
  curses?: Origin[]
}

/**
 * One card in a player's deck. Its key stays the same all game, but what it is can change: a 2 can become
 * another card, so a deck may hold the same card twice.
 */
export interface Held {
  key: string
  card: PlayingCard
  marks?: Marks
}

/** Changes a card's marks. Whatever is set to undefined is taken off. */
export function mark(held: Held, change: Marks): Held {
  const marks = Object.fromEntries(Object.entries({ ...held.marks, ...change }).filter(([, value]) => value !== undefined)) as Marks
  return { ...plain(held), ...(Object.keys(marks).length > 0 && { marks }) }
}
/** The card without anything that happened to it. */
export const plain = ({ key, card }: Held): Held => ({ key, card })
/** What stays on a card when it leaves the table. */
export const leaveTable = (held: Held): Held =>
  held.marks ? mark(plain(held), { glowing: held.marks.glowing, hidden: held.marks.hidden, deaths: held.marks.deaths }) : held

export const isHidden = (held: Held) => held.marks?.hidden === true
/** Can the other player see it while it lies in a lane? A Hidden card always stays face down. */
export const isOpen = (held: Held) => held.marks?.glowing === true && !isHidden(held)

export const isRed = (card: PlayingCard) =>
  isJoker(card) ? card.joker === 1 : card.suit === 'swords' || card.suit === 'pentagrams'

export const isNumber = (rank: Rank) => rank !== 'A' && !isFace(rank)
export const isFace = (rank: Rank) => rank === 'J' || rank === 'Q' || rank === 'K'
/** What a card's attack and defense start at: 1 for an Ace, 13 for a King. */
export const strength = (rank: Rank) => RANKS.indexOf(rank) + 1

export type Winner = 'attacker' | 'defender' | 'tie'
/** Why a fight ended as it did. `red`: equal numbers, and red beats black. `ace`: an Ace beats a face card. */
export type Why = 'joker' | 'ace' | 'numbers' | 'red' | 'tie'

/** Who wins when this attack meets this defense. A tie is up to the attacker. */
export function fight(attacker: PlayingCard, attack: number, defender: PlayingCard, defense: number): { winner: Winner; why: Why } {
  const byColor = (): { winner: Winner; why: Why } =>
    isRed(attacker) === isRed(defender) ? { winner: 'tie', why: 'tie' } : { winner: isRed(attacker) ? 'attacker' : 'defender', why: 'red' }
  if (isJoker(attacker) || isJoker(defender)) {
    if (isJoker(attacker) && isJoker(defender)) return byColor()
    return { winner: isJoker(attacker) ? 'defender' : 'attacker', why: 'joker' }
  }
  if (attacker.rank === 'A' && isFace(defender.rank)) return { winner: 'attacker', why: 'ace' }
  if (defender.rank === 'A' && isFace(attacker.rank)) return { winner: 'defender', why: 'ace' }
  if (attack === defense) return byColor()
  return { winner: attack > defense ? 'attacker' : 'defender', why: 'numbers' }
}

/** Everything a 2 can become: any card from 3 to Ace, in any suit. */
export const AFTER_TWO: PlayingCard[] = SUITS.flatMap((suit) => RANKS.filter((rank) => rank !== '2').map((rank) => ({ suit, rank })))
