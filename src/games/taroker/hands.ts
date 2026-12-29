import { isJoker, RANKS, SUITS, type Rank, type Suit, type SuitedCard } from '../../engine/cards'
import type { TableCard } from './cards'

/** Every hand in the game, strongest first. Each uses exactly `cards` cards. `needs` is for players to read. */
export const HANDS = [
  { id: 'royal-flush', name: 'Royal Flush', cards: 5, needs: '10 to Ace, one suit', bonus: 25 },
  { id: 'straight-flush', name: 'Straight Flush', cards: 5, needs: '5 in a row, one suit', bonus: 15 },
  { id: 'four-of-a-kind', name: 'Four of a Kind', cards: 4, needs: '4 of one rank', bonus: 10 },
  { id: 'full-house', name: 'Full House', cards: 5, needs: '3 of one rank, 2 of another', bonus: 8 },
  { id: 'flush', name: 'Flush', cards: 5, needs: '5 of one suit', bonus: 5 },
  { id: 'straight', name: 'Straight', cards: 5, needs: '5 in a row', bonus: 0 },
  { id: 'three-of-a-kind', name: 'Three of a Kind', cards: 3, needs: '3 of one rank', bonus: 0 },
  { id: 'two-pair', name: 'Two Pair', cards: 4, needs: '2 pairs', bonus: 0 },
  { id: 'pair', name: 'Pair', cards: 2, needs: '2 of one rank', bonus: 0 },
  { id: 'high-card', name: 'High Card', cards: 1, needs: '1 card', bonus: 0 },
] as const
export type HandId = (typeof HANDS)[number]['id']
/** Its place among all hands: 0 is the strongest. */
export const placeOf = (hand: HandId) => HANDS.findIndex(({ id }) => id === hand)
export const HAND = Object.fromEntries(HANDS.map((hand) => [hand.id, hand])) as Record<HandId, (typeof HANDS)[number]>

/** What a Joker is worth when nothing says which rank it stands for. */
export const LONE_JOKER = 10

export const rankPoints = (rank: Rank): number =>
  rank === 'A' ? 11 : rank === 'J' ? 11 : rank === 'Q' ? 12 : rank === 'K' ? 13 : Number(rank)

export interface ScoredCard {
  card: TableCard
  /** What it is worth on its own, before anything changes it. */
  points: number
  /** Jokers only: what the hand made of it. No rank means it scores as a plain 10. */
  as?: { rank?: Rank; suit?: Suit }
}

/** Cards laid out as a poker hand. */
export interface Arrangement {
  hand: HandId
  /** In reading order: matching cards together, straights and flushes from high to low. */
  cards: ScoredCard[]
}

/** What a player's Rituals change about which cards make a hand. */
export interface Reading {
  /** The fewest and the most cards of a straight, or of a flush, if they are not all five. */
  straights?: { from: number; to: number }
  flushes?: { from: number; to: number }
  /** A pair is two ranks beside each other, and nothing else. King and Ace are neighbours, and so are Ace and 2. */
  neighbors?: true
  /** Straights and flushes can also have four cards. */
  four?: true
  /** Straights and flushes can also have six cards. */
  six?: true
  /** A straight can go on from a King to an Ace to a 2. */
  wraps?: true
  /** Their Jokers are worth nothing. */
  emptyJokers?: true
  /** A flush can have any number of cards from two up, and a straight flush from four up. */
  anyFlush?: true
}
/** How many cards a straight can have, and a flush. */
const span = ({ four, six }: Reading, own = { from: 5, to: 5 }) => ({ from: Math.min(four ? 4 : 5, own.from), to: Math.max(six ? 6 : 5, own.to) })
export const straightSpan = (reading: Reading) => span(reading, reading.straights)
export const flushSpan = (reading: Reading) => (reading.anyFlush ? { from: 2, to: 99 } : span(reading, reading.flushes))
/** The most cards a hand can have. */
export const longest = (reading: Reading) => Math.max(straightSpan(reading).to, flushSpan(reading).to)
const isWithin = (size: number, { from, to }: { from: number; to: number }) => size >= from && size <= to

/** Rank order in a straight. The Ace is at both ends, so it can go before a 2 or after a King. */
const LADDER: Rank[] = [...RANKS, 'A']
/** Going round once more, for those whose Aces connect Kings and 2s. */
const RING: Rank[] = [...RANKS, ...RANKS]
/** Every row of `size` ranks that counts as a straight, from low to high. */
export function runsOf(size: number, { wraps }: Reading = {}): readonly Rank[][] {
  if (size > RANKS.length) return []
  const key = wraps ? -size : size
  const runs = RUNS.get(key) ?? Array.from({ length: wraps ? RANKS.length : LADDER.length - size + 1 }, (_, start) => RING.slice(start, start + size))
  RUNS.set(key, runs)
  return runs
}
/** They are always the same, and asked for very often. */
const RUNS = new Map<number, Rank[][]>()
const isRoyal = (run: Rank[]) => run.length >= 5 && run[run.length - 1] === 'A'

/** What a card is worth in a hand that is already on the table. A Joker stands for nothing there. */
export const valued = (card: TableCard): ScoredCard => (isJoker(card) ? joker(card, {}) : natural(card))
const natural = (card: SuitedCard): ScoredCard => ({ card, points: rankPoints(card.rank) })
/** One made by Tome of Shapeshift is worth nothing, whoever has it. */
const isEmpty = (card: TableCard) => card.was !== undefined
const joker = (card: TableCard, as: { rank?: Rank; suit?: Suit }): ScoredCard => ({
  card,
  points: isEmpty(card) ? 0 : as.rank ? rankPoints(as.rank) : LONE_JOKER,
  as,
})

const build = (hand: HandId, cards: ScoredCard[]): Arrangement => ({ hand, cards })

/**
 * Every way to read a set of cards as a hand. Without a Joker there is never more than one.
 * With Jokers the same hand can be listed more than once, with the Jokers standing for different cards.
 */
export function arrangements(cards: readonly TableCard[], reading: Reading = {}): Arrangement[] {
  const size = cards.length
  if (size < 1 || size > longest(reading)) return []
  const jokers = cards.filter(isJoker)
  const suited = cards.filter((card): card is SuitedCard => !isJoker(card))
  const found = [
    ...(size === 2 && reading.neighbors ? neighbors(suited, jokers) : size <= 4 ? matchingHands(suited, jokers) : []),
    ...(size === 5 ? twoGroups('full-house', [3, 2], suited, jokers) : []),
    ...longHands(suited, jokers, reading),
  ]
  if (!reading.emptyJokers || jokers.length === 0) return found
  return found.map((made) => ({ ...made, cards: made.cards.map((each) => (isJoker(each.card) ? { ...each, points: 0 } : each)) }))
}

/** Groups cards by rank. Highest-scoring rank first. */
function byRank(cards: SuitedCard[]): { rank: Rank; cards: SuitedCard[] }[] {
  const groups = new Map<Rank, SuitedCard[]>()
  for (const card of cards) {
    const group = groups.get(card.rank)
    if (group) group.push(card)
    else groups.set(card.rank, [card])
  }
  return [...groups]
    .map(([rank, group]) => ({ rank, cards: group }))
    .sort((a, b) => rankPoints(b.rank) - rankPoints(a.rank))
}

/** Fills a group up to `size` with Jokers. A group with no real card in it is just Jokers, with no rank. */
function fill(group: { rank?: Rank; cards: SuitedCard[] }, size: number, jokers: TableCard[]): ScoredCard[] {
  const missing = jokers.slice(0, size - group.cards.length)
  return [...group.cards.map(natural), ...missing.map((card) => joker(card, group.rank ? { rank: group.rank } : {}))]
}

/** Two groups of set sizes, such as 3 + 2 for a full house, in every way the Jokers allow. */
function twoGroups(id: HandId, sizes: [number, number], suited: SuitedCard[], jokers: TableCard[]): Arrangement[] {
  const groups: { rank?: Rank; cards: SuitedCard[] }[] = byRank(suited)
  if (groups.length > 2 || groups.length === 0) return []
  const [first, second = { cards: [] }] = groups
  const orders = sizes[0] === sizes[1] ? [[first, second]] : [[first, second], [second, first]]
  return orders.flatMap(([a, b]) => {
    const needA = sizes[0] - a.cards.length
    const needB = sizes[1] - b.cards.length
    if (needA < 0 || needB < 0) return []
    return [build(id, [...fill(a, sizes[0], jokers), ...fill(b, sizes[1], jokers.slice(needA))])]
  })
}

/** Hands of one to four cards. */
function matchingHands(suited: SuitedCard[], jokers: TableCard[]): Arrangement[] {
  const size = suited.length + jokers.length
  const id = ({ 1: 'high-card', 2: 'pair', 3: 'three-of-a-kind', 4: 'four-of-a-kind' } as const)[size]!
  const found: Arrangement[] = []
  const rank = suited[0]?.rank
  if (suited.every((card) => card.rank === rank)) found.push(build(id, fill({ rank, cards: suited }, size, jokers)))
  if (size === 4) found.push(...twoGroups('two-pair', [2, 2], suited, jokers))
  return found
}

const BESIDE = (rank: Rank): Rank[] => {
  const at = RANKS.indexOf(rank)
  return [RANKS[(at + 1) % RANKS.length], RANKS[(at + RANKS.length - 1) % RANKS.length]]
}
/** A pair of two ranks beside each other. A Joker can stand for either neighbour. */
function neighbors(suited: SuitedCard[], jokers: TableCard[]): Arrangement[] {
  const [first, second] = byRank(suited).flatMap(({ cards }) => cards)
  if (!first) return [build('pair', jokers.map((card) => joker(card, {})))]
  if (!second) return BESIDE(first.rank).map((rank) => build('pair', [natural(first), joker(jokers[0], { rank })]))
  return BESIDE(first.rank).includes(second.rank) ? [build('pair', [natural(first), natural(second)])] : []
}

/** Straights and flushes, of as many cards as there are. */
function longHands(suited: SuitedCard[], jokers: TableCard[], reading: Reading): Arrangement[] {
  const size = suited.length + jokers.length
  const isLong = isWithin(size, straightSpan(reading))
  const isFlush = isWithin(size, flushSpan(reading))
  if (!isLong && !isFlush) return []
  const suit = suited[0]?.suit ?? SUITS[0]
  const oneSuit = suited.every((card) => card.suit === suit)
  const runs = isLong || (oneSuit && reading.anyFlush && size >= 4) ? straights(suited, jokers, reading, oneSuit ? suit : undefined) : []
  const found: Arrangement[] = []
  if (oneSuit) found.push(...runs.map(({ run, cards }) => build(isRoyal(run) ? 'royal-flush' : 'straight-flush', cards)))
  // Real cards that make a straight flush are only that. A Joker can stand for a card outside the run instead.
  if (oneSuit && isFlush && (runs.length === 0 || jokers.length > 0)) {
    const high = byRank(suited).flatMap((group) => group.cards)
    found.push(build('flush', [...sortHigh(high).map(natural), ...jokers.map((card) => joker(card, { suit }))]))
  }
  if (!isLong) return found
  // With one suit, a Joker can still break the flush by standing for another suit.
  if (!oneSuit) found.push(...runs.map(({ cards }) => build('straight', cards)))
  else if (jokers.length > 0) found.push(...straights(suited, jokers, reading).map(({ cards }) => build('straight', cards)))
  return found
}

const ladderPlace = (card: SuitedCard) => (card.rank === 'A' ? RANKS.length : RANKS.indexOf(card.rank))
const sortHigh = (cards: SuitedCard[]) => [...cards].sort((a, b) => ladderPlace(b) - ladderPlace(a))

/** Every row of ranks these cards fit into, with Jokers in the gaps. */
function straights(suited: SuitedCard[], jokers: TableCard[], reading: Reading, suit?: Suit) {
  const ranks = new Map(suited.map((card) => [card.rank, card]))
  if (ranks.size !== suited.length) return []
  const found: { run: Rank[]; cards: ScoredCard[] }[] = []
  for (const run of runsOf(suited.length + jokers.length, reading)) {
    if (suited.some((card) => !run.includes(card.rank))) continue
    let used = 0
    const cards = run.map((rank) => {
      const card = ranks.get(rank)
      return card ? natural(card) : joker(jokers[used++], suit ? { rank, suit } : { rank })
    })
    found.push({ run, cards: cards.reverse() })
  }
  return found
}

/** Whether more cards could still turn these into a hand. Lets a search skip most sets of cards. */
export function couldBecome(cards: readonly TableCard[], reading: Reading): boolean {
  const suited = cards.filter((card): card is SuitedCard => !isJoker(card))
  const isOneSuit = suited.every((card) => card.suit === suited[0].suit)
  if (suited.length < 3 || (isOneSuit && cards.length <= flushSpan(reading).to)) return true
  const ranks = new Set(suited.map((card) => card.rank))
  if (ranks.size <= 2 && cards.length <= 5) return true
  const { to } = straightSpan(reading)
  return cards.length <= to && ranks.size === suited.length && runsOf(to, reading).some((run) => suited.every((card) => run.includes(card.rank)))
}
