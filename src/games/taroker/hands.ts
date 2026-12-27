import { isJoker, RANKS, type PlayingCard, type Rank, type Suit, type SuitedCard } from '../../engine/cards'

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
const HAND = Object.fromEntries(HANDS.map((hand) => [hand.id, hand])) as Record<HandId, (typeof HANDS)[number]>

/** What a Joker is worth when nothing says which rank it stands for. */
export const LONE_JOKER = 10

export const rankPoints = (rank: Rank): number =>
  rank === 'A' ? 11 : rank === 'J' ? 11 : rank === 'Q' ? 12 : rank === 'K' ? 13 : Number(rank)

/** What changed a score: a Constellation or a Tarot, by its id. */
export interface ScoreSource {
  kind: 'constellation' | 'tarot'
  id: string
}
/**
 * How a hand's score adds up, in order. The scoring show, the opened hand and the log all read these, so adding a
 * card that changes scores only means adding steps. The points of every step together are the total.
 */
export type ScoreStep =
  /** One card's own points. */
  | { type: 'card'; card: number; points: number }
  /** What each card gained or lost, by its place in the hand, and what the whole hand did. */
  | { type: 'effect'; by: ScoreSource; cards: number[]; hand: number }
  | { type: 'bonus'; points: number }
export const stepPoints = (step: ScoreStep) => (step.type === 'effect' ? step.cards.reduce((sum, points) => sum + points, step.hand) : step.points)

export interface ScoredCard {
  card: PlayingCard
  /** What it is worth on its own, before anything changes it. */
  points: number
  /** Jokers only: what the hand made of it. No rank means it scores as a plain 10. */
  as?: { rank?: Rank; suit?: Suit }
}

/** A legal hand with everything needed to explain its score. */
export interface HandScore {
  hand: HandId
  name: string
  /** In reading order: matching cards together, straights and flushes from high to low. */
  cards: ScoredCard[]
  steps: ScoreStep[]
  total: number
}

/** Rank order in a straight. The Ace is at both ends, so it can go before a 2 or after a King, never in between. */
const LADDER: Rank[] = [...RANKS, 'A']
const STRAIGHT = 5

const natural = (card: SuitedCard): ScoredCard => ({ card, points: rankPoints(card.rank) })
const joker = (card: PlayingCard, as: { rank?: Rank; suit?: Suit }): ScoredCard => ({
  card,
  points: as.rank ? rankPoints(as.rank) : LONE_JOKER,
  as,
})

function build(id: HandId, cards: ScoredCard[]): HandScore {
  const { name, bonus } = HAND[id]
  const steps: ScoreStep[] = cards.map(({ points }, card) => ({ type: 'card', card, points }))
  if (bonus) steps.push({ type: 'bonus', points: bonus })
  return { hand: id, name, cards, steps, total: steps.reduce((sum, step) => sum + stepPoints(step), 0) }
}

/**
 * Every hand a set of cards can make, best score first. Without a Joker there is never more than one.
 * Each kind of hand is listed once, with its Jokers as whatever scores most.
 * If two hands score the same, the one higher in `HANDS` comes first.
 */
export function handsFrom(cards: readonly PlayingCard[]): HandScore[] {
  if (cards.length < 1 || cards.length > 5) return []
  const jokers = cards.filter(isJoker)
  const suited = cards.filter((card): card is SuitedCard => !isJoker(card))

  const best = new Map<HandId, HandScore>()
  for (const hand of cards.length === 5 ? fiveCardHands(suited, jokers) : matchingHands(suited, jokers)) {
    const other = best.get(hand.hand)
    if (!other || hand.total > other.total) best.set(hand.hand, hand)
  }
  const strength = (hand: HandScore) => HANDS.findIndex(({ id }) => id === hand.hand)
  return [...best.values()].sort((a, b) => b.total - a.total || strength(a) - strength(b))
}

/** The best hand a set of cards can make, or null when it is not a legal hand. */
export const scoreHand = (cards: readonly PlayingCard[]): HandScore | null => handsFrom(cards)[0] ?? null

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
function fill(group: { rank?: Rank; cards: SuitedCard[] }, size: number, jokers: PlayingCard[]): ScoredCard[] {
  const missing = jokers.slice(0, size - group.cards.length)
  return [...group.cards.map(natural), ...missing.map((card) => joker(card, group.rank ? { rank: group.rank } : {}))]
}

/** Two groups of set sizes, such as 3 + 2 for a full house, in every way the Jokers allow. */
function twoGroups(id: HandId, sizes: [number, number], suited: SuitedCard[], jokers: PlayingCard[]): HandScore[] {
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
function matchingHands(suited: SuitedCard[], jokers: PlayingCard[]): HandScore[] {
  const size = suited.length + jokers.length
  const id = ({ 1: 'high-card', 2: 'pair', 3: 'three-of-a-kind', 4: 'four-of-a-kind' } as const)[size]!
  const found: HandScore[] = []
  const rank = suited[0]?.rank
  if (suited.every((card) => card.rank === rank)) found.push(build(id, fill({ rank, cards: suited }, size, jokers)))
  if (size === 4) found.push(...twoGroups('two-pair', [2, 2], suited, jokers))
  return found
}

function fiveCardHands(suited: SuitedCard[], jokers: PlayingCard[]): HandScore[] {
  const suit = suited[0].suit
  const oneSuit = suited.every((card) => card.suit === suit)
  const runs = straights(suited, jokers, oneSuit ? suit : undefined)
  const found: HandScore[] = []
  if (oneSuit) {
    const royal = LADDER.length - STRAIGHT
    found.push(...runs.map(({ start, cards }) => build(start === royal ? 'royal-flush' : 'straight-flush', cards)))
  }
  found.push(...twoGroups('full-house', [3, 2], suited, jokers))
  // Real cards that make a straight flush are only that. A Joker can stand for a card outside the run instead.
  if (oneSuit && (runs.length === 0 || jokers.length > 0)) {
    const high = byRank(suited).flatMap((group) => group.cards)
    found.push(build('flush', [...sortHigh(high).map(natural), ...jokers.map((card) => joker(card, { suit }))]))
  }
  // With one suit, a Joker can still break the flush by standing for another suit.
  if (!oneSuit) found.push(...runs.map(({ cards }) => build('straight', cards)))
  else if (jokers.length > 0) found.push(...straights(suited, jokers).map(({ cards }) => build('straight', cards)))
  return found
}

const ladderPlace = (card: SuitedCard) => (card.rank === 'A' ? RANKS.length : RANKS.indexOf(card.rank))
const sortHigh = (cards: SuitedCard[]) => [...cards].sort((a, b) => ladderPlace(b) - ladderPlace(a))

/** Every run of five ranks these cards fit into, with Jokers in the gaps. */
function straights(suited: SuitedCard[], jokers: PlayingCard[], suit?: Suit) {
  const ranks = new Map(suited.map((card) => [card.rank, card]))
  if (ranks.size !== suited.length) return []
  const found: { start: number; cards: ScoredCard[] }[] = []
  for (let start = 0; start + STRAIGHT <= LADDER.length; start++) {
    const run = LADDER.slice(start, start + STRAIGHT)
    if (suited.some((card) => !run.includes(card.rank))) continue
    let used = 0
    const cards = run.map((rank) => {
      const card = ranks.get(rank)
      return card ? natural(card) : joker(jokers[used++], suit ? { rank, suit } : { rank })
    })
    found.push({ start, cards: cards.reverse() })
  }
  return found
}

/** Every legal hand that can be made from these cards, best score first. */
export function legalHands(cards: readonly PlayingCard[]): HandScore[] {
  const found: HandScore[] = []
  const pick = (from: number, chosen: PlayingCard[]) => {
    if (chosen.length > 0) {
      const score = scoreHand(chosen)
      if (score) found.push(score)
    }
    if (chosen.length === 5) return
    for (let i = from; i < cards.length; i++) pick(i + 1, [...chosen, cards[i]])
  }
  pick(0, [])
  return found.sort((a, b) => b.total - a.total)
}
