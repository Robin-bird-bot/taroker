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
}
export const PLAIN: CardLook = { film: null, isGlowing: false, stats: null, shield: 0, isHidden: false, isArmed: false }

/** What lies over a card, for someone who cannot see it. */
export function lookText({ isGlowing, stats, shield, isHidden, isArmed }: CardLook): string {
  const parts = [
    stats && `${stats.attack} attack, ${stats.defense} defense`,
    shield > 0 && `shield of ${shield}`,
    isGlowing && 'Glowing',
    isHidden && 'Hidden',
    isArmed && 'armed',
  ]
  return parts.filter(Boolean).join(', ')
}
