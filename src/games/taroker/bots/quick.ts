import { isJoker, RANKS, SUITS } from '../../../engine/cards'
import { random, type Seed } from '../../../engine/random'
import type { TableCard } from '../cards'
import { flushSpan, HANDS, LONE_JOKER, rankPoints, runsOf, straightSpan, type HandId, type Reading } from '../hands'

/*
 * A very quick look at hands, for imagining many rounds in the time of one move. The rules take about a tenth of a
 * millisecond to find the best of seven cards, which is far too long for that. This knows cards only as numbers. What a
 * card, a kind of hand and a Joker are worth is asked from the rules beforehand (`terms.ts`), and a hand that is really
 * played is always looked up in the rules themselves.
 */

export const KINDS = HANDS.map(({ id }) => id)
const kind = (id: HandId) => KINDS.indexOf(id)
const [ROYAL, STRAIGHT_FLUSH, FOUR, HOUSE, FLUSH, STRAIGHT, THREE, TWO_PAIR, PAIR, HIGH] = (
  ['royal-flush', 'straight-flush', 'four-of-a-kind', 'full-house', 'flush', 'straight', 'three-of-a-kind', 'two-pair', 'pair', 'high-card'] as const
).map(kind)
const ACE = 0
const JOKER = 13

/** What the rules of this round make of hands. A hand is worth `times` its cards, and `plus`. */
export interface Terms {
  times: number[]
  plus: number[]
  allowed: boolean[]
  /** What a Joker is worth that stands for a rank. */
  as: number[]
  reading: Reading
}
export const PLAIN: Terms = {
  times: KINDS.map(() => 1),
  plus: HANDS.map(({ bonus }) => bonus),
  allowed: KINDS.map(() => true),
  as: RANKS.map(rankPoints),
  reading: {},
}

/** Cards as numbers: a place in these lists is a card. */
export interface Numbers {
  rank: Int8Array
  suit: Int8Array
  value: Float64Array
}
export const numbersOf = (cards: readonly TableCard[], worth: (card: TableCard) => number = plainWorth): Numbers => ({
  rank: Int8Array.from(cards, (card) => (isJoker(card) ? JOKER : RANKS.indexOf(card.rank))),
  suit: Int8Array.from(cards, (card) => (isJoker(card) ? -1 : SUITS.indexOf(card.suit))),
  value: Float64Array.from(cards, worth),
})
const plainWorth = (card: TableCard) => (isJoker(card) ? LONE_JOKER : rankPoints(card.rank))

/** The most cards it looks at. More than that only ever comes together by a lot of luck. */
const MOST = 24
const ROOM = 32

/** Looks at hands under certain terms. */
export function lookerFor({ rank, suit, value }: Numbers, { times, plus, allowed, as, reading }: Terms, hopes = HOPES) {
  const byRank = new Int16Array(13 * ROOM)
  const ranks = new Int8Array(13)
  const bySuit = new Int16Array(4 * ROOM)
  const suits = new Int8Array(4)
  const jokers = new Int16Array(ROOM)
  const there = new Int8Array(13)
  let wilds = 0
  let kinds = 0

  const spans = { straight: straightSpan(reading), flush: flushSpan(reading) }
  const runs: { ranks: number[]; mask: number; royal: boolean }[] = []
  for (let size = Math.min(spans.straight.to, RANKS.length); size >= spans.straight.from; size--) {
    for (const run of runsOf(size, reading)) {
      const list = run.map((each) => RANKS.indexOf(each))
      runs.push({ ranks: list, mask: list.reduce((sum, each) => sum | (1 << each), 0), royal: size >= 5 && list.at(-1) === ACE })
    }
  }
  const scoreOf = (which: number, sum: number) => (allowed[which] ? times[which] * sum + plus[which] : -Infinity)

  /** Sorts the cards by rank and by suit, the best first. */
  function sort(hand: readonly number[]) {
    ranks.fill(0)
    suits.fill(0)
    wilds = kinds = 0
    const count = Math.min(hand.length, MOST)
    for (let i = 0; i < count; i++) {
      const card = hand[i]
      const r = rank[card]
      if (r === JOKER) {
        let at = wilds++
        while (at > 0 && value[jokers[at - 1]] < value[card]) jokers[at] = jokers[--at]
        jokers[at] = card
        continue
      }
      if (ranks[r] === 0) there[kinds++] = r
      const worth = value[card]
      let at = r * ROOM + ranks[r]++
      const first = r * ROOM
      while (at > first && value[byRank[at - 1]] < worth) byRank[at] = byRank[--at]
      byRank[at] = card
      const s = suit[card]
      at = s * ROOM + suits[s]++
      const start = s * ROOM
      while (at > start && value[bySuit[at - 1]] < worth) bySuit[at] = bySuit[--at]
      bySuit[at] = card
    }
  }
  /** So many of a rank, with Jokers for the missing ones. */
  const group = (r: number, size: number) => {
    const real = Math.min(ranks[r], size)
    let sum = (size - real) * as[r]
    for (let i = 0; i < real; i++) sum += value[byRank[r * ROOM + i]]
    return sum
  }
  const needs = (r: number, size: number) => Math.max(0, size - ranks[r])

  let bestTotal = -Infinity
  let bestKind = -1
  let [one, two, three] = [0, 0, 0]
  const offer = (which: number, sum: number, a: number, b = 0, c = 0) => {
    const total = scoreOf(which, sum)
    if (total <= bestTotal) return
    bestTotal = total
    bestKind = which
    one = a
    two = b
    three = c
  }

  /** The best hand in these cards, by its total. The cards are only put together when they are asked for. */
  function best(hand: readonly number[]): number {
    sort(hand)
    bestTotal = -Infinity
    bestKind = -1
    if (hand.length === 0) return 0
    // One card, and those of one rank.
    for (let i = 0; i < kinds; i++) {
      const r = there[i]
      offer(HIGH, value[byRank[r * ROOM]], byRank[r * ROOM])
      if (needs(r, 2) <= wilds) offer(PAIR, group(r, 2), r)
      if (needs(r, 3) <= wilds) offer(THREE, group(r, 3), r)
      if (needs(r, 4) <= wilds) offer(FOUR, group(r, 4), r)
    }
    if (wilds > 0) offer(HIGH, value[jokers[0]], jokers[0])
    if (wilds > 1) offer(PAIR, value[jokers[0]] + value[jokers[1]], -1)
    // Two groups.
    for (let i = 0; i < kinds; i++) {
      const a = there[i]
      const needPair = needs(a, 2)
      const needThree = needs(a, 3)
      if (needPair > wilds) continue
      const pair = group(a, 2)
      for (let j = i + 1; j < kinds; j++) if (needPair + needs(there[j], 2) <= wilds) offer(TWO_PAIR, pair + group(there[j], 2), a, there[j])
      if (wilds - needPair >= 2) offer(TWO_PAIR, pair + value[jokers[0]] + value[jokers[1]], a, -1)
      if (needThree > wilds) continue
      const trio = group(a, 3)
      for (let j = 0; j < kinds; j++) if (j !== i && needThree + needs(there[j], 2) <= wilds) offer(HOUSE, trio + group(there[j], 2), a, there[j])
      if (wilds - needThree >= 2) offer(HOUSE, trio + value[jokers[0]] + value[jokers[1]], a, -1)
    }
    // Flushes: the best cards of a suit.
    for (let s = 0; s < 4; s++) {
      if (suits[s] === 0 || suits[s] + wilds < spans.flush.from) continue
      let [own, wild, sum] = [0, 0, 0]
      const most = Math.min(spans.flush.to, suits[s] + wilds)
      for (let size = 1; size <= most; size++) {
        const isWild = wild < wilds && (own >= suits[s] || value[jokers[wild]] > value[bySuit[s * ROOM + own]])
        sum += isWild ? value[jokers[wild++]] : value[bySuit[s * ROOM + own++]]
        if (size >= spans.flush.from) offer(FLUSH, sum, s, own, wild)
      }
    }
    // Straights, and those of one suit.
    let mask = 0
    for (let i = 0; i < kinds; i++) mask |= 1 << there[i]
    for (let at = 0; at < runs.length; at++) {
      const run = runs[at]
      const missing = count(run.mask & ~mask)
      if (missing > wilds || missing === run.ranks.length) continue
      let sum = 0
      for (const r of run.ranks) sum += mask & (1 << r) ? value[byRank[r * ROOM]] : as[r]
      offer(STRAIGHT, sum, at)
      for (let s = 0; s < 4; s++) if (suits[s] + wilds >= run.ranks.length && suits[s] > 0) inOneSuit(at, s)
    }
    return bestTotal
  }
  function inOneSuit(at: number, s: number) {
    const run = runs[at]
    let have = 0
    let sum = 0
    let mask = 0
    for (let i = 0; i < suits[s]; i++) {
      const card = bySuit[s * ROOM + i]
      if (!(run.mask & (1 << rank[card])) || mask & (1 << rank[card])) continue
      mask |= 1 << rank[card]
      have++
      sum += value[card]
    }
    if (have === 0 || run.ranks.length - have > wilds) return
    for (const r of run.ranks) if (!(mask & (1 << r))) sum += as[r]
    offer(run.royal ? ROYAL : STRAIGHT_FLUSH, sum, at, s)
  }
  /** Which cards the best hand of the last look has. */
  function cards(): number[] {
    const list: number[] = []
    let wild = 0
    const take = (r: number, size: number) => {
      const real = r < 0 ? 0 : Math.min(ranks[r], size)
      for (let i = 0; i < real; i++) list.push(byRank[r * ROOM + i])
      for (let i = real; i < size; i++) list.push(jokers[wild++])
    }
    if (bestKind === HIGH) list.push(one)
    else if (bestKind === PAIR) take(one, 2)
    else if (bestKind === THREE) take(one, 3)
    else if (bestKind === FOUR) take(one, 4)
    else if (bestKind === TWO_PAIR || bestKind === HOUSE) {
      take(one, bestKind === HOUSE ? 3 : 2)
      take(two, 2)
    } else if (bestKind === FLUSH) {
      for (let i = 0; i < two; i++) list.push(bySuit[one * ROOM + i])
      for (let i = 0; i < three; i++) list.push(jokers[i])
    } else if (bestKind >= 0) {
      for (const r of runs[one].ranks) {
        let found = -1
        if (bestKind === STRAIGHT) found = ranks[r] > 0 ? byRank[r * ROOM] : -1
        else for (let i = 0; i < suits[two] && found < 0; i++) if (rank[bySuit[two * ROOM + i]] === r) found = bySuit[two * ROOM + i]
        list.push(found >= 0 ? found : jokers[wild++])
      }
    }
    return list
  }

  // ---- what to keep

  const held: number[] = []
  const start = { worth: -Infinity, cards: held }
  /** One way to start a hand: these cards, the kind of start, and the sum of what they are worth. */
  let [topWorth, topWay, topAt] = [-Infinity, 0, 0]
  const hope = (way: number, sum: number, kept: number, size: number, at: number) => {
    const [base, each, more] = hopes[way]
    const worth = base + each * sum + more * (size - kept)
    if (worth <= topWorth) return
    topWorth = worth
    topWay = way
    topAt = at
  }
  /**
   * The best part of these cards to build on, when the rest is thrown away and the hand is filled up to `size`, and
   * what the best hand will probably be worth then. Jokers always stay. `isSame` says that it is the hand of the last look.
   */
  function keep(hand: readonly number[], size: number, isSame = false): { worth: number; cards: number[] } {
    if (!isSame) sort(hand)
    topWorth = -Infinity
    let joy = 0
    for (let i = 0; i < wilds; i++) joy += value[jokers[i]]
    hope(wilds === 0 ? NOTHING : wilds === 1 ? JOKERS : JOKERS_2, joy, wilds, size, 0)
    let [pairA, pairB] = [-1, -1]
    for (let i = 0; i < kinds; i++) {
      const r = there[i]
      const c = Math.min(ranks[r], 4)
      let sum = joy
      for (let n = 0; n < c; n++) sum += value[byRank[r * ROOM + n]]
      const with_ = c + Math.min(wilds, 2)
      if (with_ >= 2 || value[byRank[r * ROOM]] >= 10) hope(ONE + Math.min(with_, 4) - 1, sum, c + wilds, size, r)
      if (c >= 2) {
        if (pairA < 0 || value[byRank[r * ROOM]] > value[byRank[pairA * ROOM]]) [pairA, pairB] = [r, pairA]
        else if (pairB < 0 || value[byRank[r * ROOM]] > value[byRank[pairB * ROOM]]) pairB = r
      }
    }
    if (pairB >= 0) hope(PAIRS, joy + group(pairA, 2) + group(pairB, 2), 4 + wilds, size, 0)
    for (let s = 0; s < 4; s++) {
      const c = Math.min(suits[s], spans.flush.from - 1)
      const near = spans.flush.from - c - wilds
      if (c < 2 || near > 2 || !allowed[FLUSH]) continue
      let sum = joy + plus[FLUSH] - 5
      for (let i = 0; i < c; i++) sum += value[bySuit[s * ROOM + i]]
      hope(near <= 1 ? FOUR_SUIT : THREE_SUIT, sum, c + wilds, size, s)
    }
    if (allowed[STRAIGHT]) {
      let mask = 0
      for (let i = 0; i < kinds; i++) mask |= 1 << there[i]
      for (let at = 0; at < runs.length; at++) {
        const run = runs[at]
        if (run.ranks.length !== spans.straight.from) continue
        const missing = count(run.mask & ~mask) - wilds
        if (missing > 1 || missing < 0) continue
        let sum = joy + plus[STRAIGHT]
        for (const r of run.ranks) if (mask & (1 << r)) sum += value[byRank[r * ROOM]]
        // Open at both ends if the next row along needs only one as well.
        const next = runs[at + 1]
        const isOpen = next !== undefined && next.ranks.length === run.ranks.length && count(next.mask & run.mask & mask) + wilds >= run.ranks.length - 1
        hope(isOpen ? RUN_OPEN : RUN_GAP, sum, run.ranks.length - missing, size, at)
      }
    }
    held.length = 0
    for (let i = 0; i < wilds; i++) held.push(jokers[i])
    if (topWay >= ONE && topWay < ONE + 4) for (let i = 0; i < Math.min(ranks[topAt], 4); i++) held.push(byRank[topAt * ROOM + i])
    else if (topWay === PAIRS) for (const r of [pairA, pairB]) held.push(byRank[r * ROOM], byRank[r * ROOM + 1])
    else if (topWay === FOUR_SUIT || topWay === THREE_SUIT) for (let i = 0; i < Math.min(suits[topAt], spans.flush.from - 1); i++) held.push(bySuit[topAt * ROOM + i])
    else if (topWay === RUN_OPEN || topWay === RUN_GAP) for (const r of runs[topAt].ranks) if (ranks[r] > 0) held.push(byRank[r * ROOM])
    start.worth = topWorth
    return start
  }

  return { best, cards, keep, kind: () => bestKind }
}
export type Looker = ReturnType<typeof lookerFor>
const count = (mask: number) => {
  let n = 0
  for (; mask; mask &= mask - 1) n++
  return n
}

/** The ways to start a hand that `keep` knows. */
const [NOTHING, JOKERS, JOKERS_2, ONE, , , , PAIRS, FOUR_SUIT, THREE_SUIT, RUN_OPEN, RUN_GAP] = Array.from({ length: 12 }, (_, i) => i)
/**
 * What the best hand is worth after filling up, for each way: so much, and so much for every point the kept cards are
 * worth, and for every card that is drawn. Measured with a few hundred thousand plain hands: `node tools/taroker/hopes.mjs`.
 */
export const HOPES: [number, number, number][] = [
  [-10.11, 0, 5.49], [0.08, 0.77, 5.63], [0.08, 1.55, 4.4], [-11.32, 0.62, 5.76], [-9.6, 1.1, 5.2], [2.44, 1.05, 3.83],
  [17.39, 0.88, 2.08], [0.82, 1.01, 2.37], [-7.08, 1.05, 4.27], [-12.38, 0.87, 6.11], [-4.45, 0.98, 3.6], [-9.75, 0.9, 4.89],
]

/** Mixes the cards from `first` to `end`, but only as many as will be needed. The list stays the same. */
export function mixed(first: number, end: number, needed: number, seed: Seed): [number[], Seed] {
  const pile = Array.from({ length: end - first }, (_, i) => first + i)
  const last = Math.min(needed, pile.length)
  for (let i = 0; i < last; i++) {
    let luck: number
    ;[luck, seed] = random(seed)
    const at = i + Math.floor(luck * (pile.length - i))
    const card = pile[i]
    pile[i] = pile[at]
    pile[at] = card
  }
  return [pile, seed]
}
