import { isJoker, type PlayingCard } from '../../../engine/cards'
import { isFace, strength } from '../cards'
import type { Lane } from '../state'
import { READINGS } from './readings'

/*
 * What a card that lies face down could be, going by how it got there. Somebody who puts a card down right after you have
 * shown a King may well have put down an Ace. What that usually means was counted in games between computer players:
 * `npm run train -- warot readings`.
 */

/** How a card came to lie where it is. */
export interface Placed {
  /** It was put down during the round, and not before it. */
  isLate: boolean
  /** When it was put down, its player knew about a face card on the other side. */
  isHunting: boolean
  /** So many turns its player has had since, without attacking with it. */
  waited: number
}
/** The same thing for cards that lie there in the same way. */
export function situationOf(placed: Placed | undefined, isTower: boolean): string {
  if (!placed) return isTower ? 'tower' : 'unclear'
  const waited = placed.waited < 2 ? 'new' : placed.waited < 5 ? 'waiting' : 'long'
  return [placed.isLate ? 'late' : 'first', waited, placed.isHunting && 'hunting', isTower && 'tower'].filter(Boolean).join(' ')
}
/** Cards that are as good as the same. */
export const kindOf = (card: PlayingCard): string => (isJoker(card) ? 'joker' : card.rank === 'A' || card.rank === '2' ? card.rank : isFace(card.rank) ? card.rank : Number(card.rank) < 6 ? 'low' : Number(card.rank) < 9 ? 'middle' : 'high')

/** How much more likely such a card is there than it would be by chance. */
export const likely = (situation: string, card: PlayingCard): number => (READINGS[situation] as Record<string, number> | undefined)?.[kindOf(card)] ?? 1

/** What somebody usually does, by what has turned out about their cards in this game. */
export interface Habits {
  /** For each lane, how strong the first cards there were, added up, and how many of them have shown themselves. */
  lanes: Record<Lane, [strength: number, count: number]>
  /** How many cards that came down right after this player had shown a face card have shown themselves, and how many were Aces. */
  hunting: [aces: number, count: number]
}
export const NO_HABITS: Habits = { lanes: {}, hunting: [0, 0] }
/** From 0 to 1. */
const might = (card: PlayingCard) => (isJoker(card) ? 0.5 : card.rank === 'A' ? 0.9 : strength(card.rank) / 13)

/** Takes in every card that it knows now and did not know before. */
export function notice(habits: Habits, before: Record<Lane, PlayingCard>, now: Record<Lane, PlayingCard>, placed: Record<Lane, Placed>): Habits {
  let next = habits
  for (const lane of Object.keys(now).map(Number)) {
    if (before[lane] || !placed[lane]) continue
    const card = now[lane]
    if (!placed[lane].isLate) {
      const [sum, count] = next.lanes[lane] ?? [0, 0]
      next = { ...next, lanes: { ...next.lanes, [lane]: [sum + might(card), count + 1] } }
    } else if (placed[lane].isHunting) next = { ...next, hunting: [next.hunting[0] + +(!isJoker(card) && card.rank === 'A'), next.hunting[1] + 1] }
  }
  return next
}
/** So many examples count as much as what everybody does, and so strongly does a habit speak. */
const [DOUBT, TELLS] = [2, 9]
/** One card in thirteen is an Ace, or a little more in a hunt. */
const ACES = 0.09
/** How much more likely such a card is there, going by what this player usually does. */
export function usually({ lanes, hunting }: Habits, placed: Placed | undefined, lane: Lane, card: PlayingCard): number {
  if (!placed) return 1
  if (!placed.isLate) {
    const all = Object.values(lanes).reduce(([sum, count], [more, times]) => [sum + more, count + times], [0, 0])
    const [sum, count] = lanes[lane] ?? [0, 0]
    if (count === 0) return 1
    return Math.exp(TELLS * (sum / count - all[0] / all[1]) * (count / (count + DOUBT)) * (might(card) - all[0] / all[1]))
  }
  if (!placed.isHunting || isJoker(card) || card.rank !== 'A') return 1
  return (hunting[0] + 8 * ACES) / (hunting[1] + 8) / ACES
}
