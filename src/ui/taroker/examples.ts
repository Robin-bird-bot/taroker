import { RANKS, SUITS, type Rank, type Suit, type SuitedCard } from '../../engine/cards'
import { rankPoints, runsOf, type HandId } from '../../games/taroker/hands'
import { scoreHand } from '../../games/taroker/scoring'

/* Examples of every hand for the hand guide. They are only to look at, so they need no seed. */

const mixed = <T>(list: readonly T[]): T[] => list.map((each) => ({ each, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ each }) => each)
const alike = (rank: Rank, count: number): SuitedCard[] => mixed(SUITS).slice(0, count).map((suit) => ({ suit, rank }))
const inOneSuit = (ranks: readonly Rank[]): SuitedCard[] => {
  const [suit] = mixed(SUITS)
  return ranks.map((rank) => ({ suit, rank }))
}
/** High to low, like the cards of a straight are laid down. */
const highFirst = (ranks: readonly Rank[]) => [...ranks].reverse()
const RUNS = runsOf(5).map(highFirst)
const worthMost = (ranks: Rank[]) => ranks.sort((a, b) => rankPoints(b) - rankPoints(a))

const DEALS: Record<HandId, () => SuitedCard[]> = {
  'royal-flush': () => inOneSuit(RUNS.at(-1)!),
  'straight-flush': () => inOneSuit(mixed(RUNS)[0]),
  'four-of-a-kind': () => alike(mixed(RANKS)[0], 4),
  'full-house': () => mixed(RANKS).slice(0, 2).flatMap((rank, i) => alike(rank, 3 - i)),
  flush: () => inOneSuit(worthMost(mixed(RANKS).slice(0, 5))),
  straight: () => mixed(RUNS)[0].map((rank) => ({ rank, suit: mixed(SUITS)[0] as Suit })),
  'three-of-a-kind': () => alike(mixed(RANKS)[0], 3),
  'two-pair': () => worthMost(mixed(RANKS).slice(0, 2)).flatMap((rank) => alike(rank, 2)),
  pair: () => alike(mixed(RANKS)[0], 2),
  'high-card': () => alike(mixed(RANKS)[0], 1),
}
/** Cards that make this hand, and nothing better. */
export function exampleOf(hand: HandId): SuitedCard[] {
  let cards = DEALS[hand]()
  while (scoreHand(cards)?.hand !== hand) cards = DEALS[hand]()
  return cards
}

/** What makes it that hand, one part after another: the cards of one rank, each card of a straight from low to high, or the whole suit. */
export function partsOfHand(hand: HandId, cards: readonly SuitedCard[]): number[][] {
  const all = cards.map((_, i) => i)
  if (hand === 'flush') return [all]
  if (hand === 'straight' || hand.endsWith('-flush')) return all.reverse().map((i) => [i])
  return [...new Set(cards.map(({ rank }) => rank))].map((rank) => all.filter((i) => cards[i].rank === rank))
}
