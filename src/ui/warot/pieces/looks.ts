import type { Suit } from '../../../engine/cards'

/** Everything that can lie over a card. */
export interface CardLook {
  /** The film of a perk's suit. */
  film: Suit | null
  isGlowing: boolean
  /** Only when they are not simply the card's rank. */
  stats: { attack: number; defense: number; start: number } | null
  shield: number
  isHidden: boolean
  isArmed: boolean
  /** The other player can see this card of yours for the rest of the round. */
  isSeen: boolean
  /** The suit of your perk that shows you this card of theirs, while they think it lies face down. */
  spiedBy: Suit | null
  isTaunting: boolean
  isLamb: boolean
  isBomb: boolean
  /** Damage from spells. Only for a card that lies face down: otherwise it is in the numbers. */
  wounds: number
  isFrozen: boolean
  /** It has to attack in its owner's next turn, or in this one. */
  isRaging: boolean
  /** It burns, or the other player's Aroma has marked it. Everyone sees both, also on its back. */
  isBurning: boolean
  isScented: boolean
  /** Struck by lightning: it crackles for the rest of the round. */
  isCharged: boolean
  /** Blown back to your hand, where it has to wait. */
  isWinded: boolean
  /** A perk on it waits for a spell, and one has been used: see Spellsword. */
  isSparking: boolean
}
export const PLAIN: CardLook = {
  film: null, isGlowing: false, stats: null, shield: 0, isHidden: false, isArmed: false, isSeen: false, spiedBy: null, isTaunting: false, isLamb: false, isBomb: false, wounds: 0, isFrozen: false,
  isRaging: false, isBurning: false, isScented: false, isCharged: false, isWinded: false, isSparking: false,
}

/** What lies over a card, for someone who cannot see it. */
export function lookText({ isGlowing, stats, shield, isHidden, isArmed, isSeen, isTaunting, isLamb, isBomb, wounds, isFrozen, isRaging, isBurning, isScented, isCharged, isWinded }: CardLook): string {
  const parts = [
    stats && `${stats.attack} attack, ${stats.defense} defense`,
    shield > 0 && `shield of ${shield}`,
    isGlowing && 'Glowing',
    isHidden && 'Hidden',
    isArmed && 'armed',
    isTaunting && 'taunting',
    isLamb && 'a lamb',
    isBomb && 'a bomb',
    wounds > 0 && `${wounds} damage`,
    isFrozen && 'frozen',
    isRaging && 'enraged',
    isBurning && 'burning',
    isScented && 'the most defense',
    isCharged && 'struck by lightning',
    isWinded && 'cannot be played yet',
    isSeen && 'seen by the other player',
  ]
  return parts.filter(Boolean).join(', ')
}
