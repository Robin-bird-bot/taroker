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
  isTaunting: boolean
  isLamb: boolean
  isBomb: boolean
}
export const PLAIN: CardLook = {
  film: null, isGlowing: false, stats: null, shield: 0, isHidden: false, isArmed: false, isSeen: false, isTaunting: false, isLamb: false, isBomb: false,
}

/** What lies over a card, for someone who cannot see it. */
export function lookText({ isGlowing, stats, shield, isHidden, isArmed, isSeen, isTaunting, isLamb, isBomb }: CardLook): string {
  const parts = [
    stats && `${stats.attack} attack, ${stats.defense} defense`,
    shield > 0 && `shield of ${shield}`,
    isGlowing && 'Glowing',
    isHidden && 'Hidden',
    isArmed && 'armed',
    isTaunting && 'taunting',
    isLamb && 'a lamb',
    isBomb && 'a bomb',
    isSeen && 'seen by the other player',
  ]
  return parts.filter(Boolean).join(', ')
}
