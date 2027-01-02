import { isJoker, RANKS, SUITS, type PlayingCard, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import type { Perk } from './state'

/** The perk something came from. `unseenBy`: that player may not know, because the card with the perk was Hidden. */
export interface Origin {
  perk: Perk
  unseenBy?: Seat
}

/** Something from outside that changes a card's numbers, for the round or for some of its owner's turns: a perk, a spell or a War item. */
export interface Effect extends Partial<Origin> {
  spell?: string
  item?: string
  attack: number
  defense: number
  /** How many ends of its owner's turns are left. Without it, it lasts for the round. */
  turns?: number
  /** In the last of those turns the card has to attack. */
  forces?: true
}

/** What has happened to a card this round. All of it is gone when the round ends. */
export interface Marks {
  /** The Sun: always face up in play. */
  glowing?: true
  /** The Moon: the other player never sees it. */
  hidden?: true
  /** A perk turned it face up for the round. */
  revealed?: true
  /** What stands in front of it, and the perk of another card that put it there. */
  shield?: number
  shieldFrom?: Origin
  /** A Mine that is ready. Only its owner knows. */
  armed?: true
  /** It can die in place of another card. Only its owner knows. */
  lamb?: true
  /** Attacks can only go for a card that taunts. */
  taunting?: true
  /** A Time Bomb goes off at the start of its owner's next turn. This is the perk that made it one. */
  bomb?: Perk
  /** An Ambush made its first attack, or a Trap was attacked. */
  sprung?: true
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
  /** How many cards a Sanguine killed. */
  kills?: number
  /** What other cards and used perks did to its numbers. */
  effects?: Effect[]
  /** The real card, while it is a copy of another one or a Knight's Queen. */
  was?: PlayingCard
  /** The 2 that was used. If the card lives through the round it is that 2 again. If it dies, it stays what it became. */
  two?: PlayingCard
  /** How many ends of its owner's turns until it turns back. Without it, it does so at the end of the round. */
  copyFor?: number
  /** Damage it has taken. */
  wounds?: number
  /** It is in ice for so many ends of a turn, whoever's turn that is. */
  frozen?: number
  burning?: true
  /** It was blown back to the hand, and cannot be played for so many ends of its owner's turns. */
  winded?: number
  /** Its perks do nothing for the round. */
  noPerks?: true
  /** It is Hidden only because it lies in tall grass. */
  grass?: true
  /** The keys of the rival cards it shows to its owner. Only its owner knows. */
  sees?: string[]
  /** For Hunter: the keys of all rival cards that were in play when it last looked. Any other one has come since. */
  met?: string[]
}

/**
 * One card in a player's deck. Its key stays the same all game, but what it is can change: a 2 that was used and then
 * died stays what it became, so a deck may hold the same card twice.
 */
export interface Held {
  key: string
  card: PlayingCard
  marks?: Marks
}

/** Changes a card's marks. Whatever is set to undefined is taken off. */
export function mark({ key, card, marks: old }: Held, change: Marks): Held {
  const marks = Object.fromEntries(Object.entries({ ...old, ...change }).filter(([, value]) => value !== undefined)) as Marks
  return { key, card, ...(Object.keys(marks).length > 0 && { marks }) }
}
/** The card without anything that happened to it. This is for the dead: a 2 that was used stays what it became. */
export const plain = ({ key, card, marks }: Held): Held => ({ key, card: marks?.was ?? card })
/** A card that lives through the round, or goes back into the deck, is what it was before the round. */
export const itself = ({ key, card, marks }: Held): Held => ({ key, card: marks?.two ?? marks?.was ?? card })
/** A copy, or a Knight's Queen, is itself again. Whatever else was done to it stays. */
export const turnBack = (held: Held): Held => ({ ...mark(held, { was: undefined, copyFor: undefined }), card: held.marks?.was ?? held.card })
const keptOff = ({ marks }: Held): Marks => ({ glowing: marks?.glowing, hidden: marks?.hidden, deaths: marks?.deaths })
/** The same without the grass, which stays where it is. */
const outOfTheGrass = (held: Held): Marks => ({ ...keptOff(held), ...(held.marks?.grass && { hidden: undefined }) })
/** What stays on a card when it leaves the table and dies. */
export const leaveTable = (held: Held): Held => (held.marks ? mark(plain(held), keptOff(held)) : held)
/** The same for a card that goes back into the hand. It can still turn back into the 2 it was. */
export const backToHand = (held: Held): Held => (held.marks ? mark(plain(held), { ...outOfTheGrass(held), two: held.marks.two, noPerks: held.marks.noPerks }) : held)
/** The same for a card that goes into the deck during a round. */
export const backToDeck = (held: Held): Held => (held.marks ? mark(itself(held), outOfTheGrass(held)) : held)
/**
 * This card takes the other one's place in a lane, and the other player may not notice. So whatever they could see
 * there stays in the lane: what stands in front of it, what it does to others, and whether it lies face up.
 */
export function standIn(held: Held, back: Held): Held {
  const { shield, shieldFrom, taunting, bomb } = back.marks ?? {}
  return mark(held, { ...held.marks, shield, shieldFrom, taunting, bomb, ...(isOpen(back) && { revealed: true }) })
}
export const addEffect = (held: Held, effect: Effect): Held => mark(held, { effects: [...(held.marks?.effects ?? []), effect] })
/** A shield in front of a card. A lower one never replaces a higher one. */
export const giveShield = (held: Held, shield: number, shieldFrom?: Origin): Held =>
  (held.marks?.shield ?? 0) >= shield ? held : mark(held, { shield, shieldFrom })

export const isFrozen = (held: Held) => (held.marks?.frozen ?? 0) > 0
/** A card in the hand that cannot be played yet. */
export const isWinded = (held: Held) => (held.marks?.winded ?? 0) > 0

export const isHidden = (held: Held) => held.marks?.hidden === true
/** Can the other player see it while it lies in a lane? A Hidden card always stays face down. */
export const isOpen = (held: Held) => (held.marks?.glowing === true || held.marks?.revealed === true) && !isHidden(held)
/** Turns a card up for the round, unless nothing can reveal it. */
export const reveal = (held: Held): Held => (isHidden(held) ? held : mark(held, { revealed: true }))

export const isRed = (card: PlayingCard) =>
  isJoker(card) ? card.joker === 1 : card.suit === 'swords' || card.suit === 'pentagrams'

export const isNumber = (rank: Rank) => rank !== 'A' && !isFace(rank)
export const isFace = (rank: Rank) => rank === 'J' || rank === 'Q' || rank === 'K'
/** What a card's attack and defense start at: 1 for an Ace, 13 for a King. */
export const strength = (rank: Rank) => RANKS.indexOf(rank) + 1

export type Winner = 'attacker' | 'defender' | 'tie'
/** Why two cards end as they do. `red`: equal numbers, and red beats black. `ace`: an Ace beats a face card. */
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
