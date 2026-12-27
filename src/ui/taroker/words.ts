import type { HandScore } from '../../games/taroker/hands'
import { rankName, suitName } from '../cards/catalogue'

/** What each Joker became: "Joker = Queen". */
export function jokerNotes(hand: HandScore): string[] {
  return hand.cards.flatMap(({ as, points }) => {
    if (!as) return []
    if (as.rank) return [`Joker = ${rankName(as.rank)}`]
    return [as.suit ? `Joker = ${suitName(as.suit)} (${points})` : `Joker = ${points}`]
  })
}

/** "54 + 8", or just "35" for hands with no bonus. */
export const sum = (hand: HandScore) => (hand.bonus ? `${hand.cardTotal} + ${hand.bonus}` : `${hand.cardTotal}`)

/** "a Flush", but "Two Pair" and "Three of a Kind" stand alone. */
export const withArticle = (hand: HandScore) => (/^(Two|Three|Four) /.test(hand.name) ? hand.name : `a ${hand.name}`)

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
