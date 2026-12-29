import { isJoker, SUITS, type Rank, type Suit, type SuitedCard } from '../../engine/cards'
import { keyOf, type TableCard } from './cards'
import { constellation, type ConstellationId } from './constellations'
import { flushSpan, runsOf, straightSpan, type Reading } from './hands'

/*
 * The hands worth looking at when someone holds a great many cards. Trying every set of 14 cards would take far too
 * long, so this puts together the best cards for each kind of hand.
 */

const PAIRS_OF_SUITS = SUITS.flatMap((a, i) => SUITS.slice(i + 1).map((b): Suit[] => [a, b]))

/** Sets of cards that could be good hands. `value` says what a card is worth by itself. */
export function likelyHands(all: readonly TableCard[], reading: Reading, value: (card: TableCard) => number, sky?: ConstellationId): TableCard[][] {
  const found = new Map<string, TableCard[]>()
  const add = (cards: (TableCard | undefined)[]) => {
    if (cards.length === 0 || cards.some((card) => card === undefined)) return
    const set = cards as TableCard[]
    found.set(set.map(keyOf).sort().join(), set)
  }
  const { fewSuits, special = [] } = sky ? constellation(sky) : {}
  const sorted = all.map((card) => ({ card, value: value(card) })).sort((a, b) => b.value - a.value).map(({ card }) => card)
  const jokers = sorted.filter(isJoker)
  const suited = sorted.filter((card): card is TableCard & SuitedCard => !isJoker(card))

  const look = (cards: (TableCard & SuitedCard)[]) => {
    const ranks = new Map<Rank, TableCard[]>()
    for (const card of cards) ranks.set(card.rank, [...(ranks.get(card.rank) ?? []), card])
    const groups = [...ranks.values()]
    /** This many of a kind, with as many Jokers among them. */
    const group = (from: TableCard[], size: number, wild: number, skip = 0) => (size >= wild && from.length >= size - wild && jokers.length >= skip + wild ? [...from.slice(0, size - wild), ...jokers.slice(skip, skip + wild)] : null)
    for (const each of groups) for (const size of [2, 3, 4]) for (let wild = 0; wild <= Math.min(jokers.length, size - 1); wild++) add(group(each, size, wild) ?? [])
    if (reading.neighbors) groups.forEach((a, i) => groups.slice(i + 1).forEach((b) => add([a[0], b[0]])))
    // Two pairs and full houses.
    for (const [first, second] of [[2, 2], [3, 2]]) {
      for (const a of groups) {
        for (const b of groups) {
          if (a === b || (first === second && groups.indexOf(a) > groups.indexOf(b))) continue
          for (let wild = 0; wild <= jokers.length; wild++) {
            for (let mine = 0; mine <= wild; mine++) {
              const [left, right] = [group(a, first, mine), group(b, second, wild - mine, mine)]
              if (left && right) add([...left, ...right])
            }
          }
        }
      }
    }
    // Straights: the best card of every rank, and Jokers in the gaps.
    const { from, to } = straightSpan(reading)
    const straights = (among: Map<Rank, TableCard[]>, mix: boolean) => {
      for (let size = from; size <= to; size++) {
        for (const run of runsOf(size, reading)) {
          const gaps = run.filter((rank) => !among.has(rank)).length
          if (gaps > jokers.length) continue
          let used = 0
          const row = run.map((rank) => among.get(rank)?.[0] ?? jokers[used++])
          add(row)
          // A Joker can also take the place of the weakest card.
          if (used < jokers.length) for (let at = 0; at < row.length; at++) add(row.map((card, i) => (i === at ? jokers[used] : card)))
          // All of one suit would be a straight flush, which may not be what is wanted.
          if (mix) run.forEach((rank, at) => among.get(rank)?.[1] && add(row.map((card, i) => (i === at ? among.get(rank)![1] : card))))
        }
      }
    }
    straights(ranks, true)
    for (const suit of SUITS) {
      const own = cards.filter((card) => card.suit === suit)
      if (own.length + jokers.length < Math.min(from, flushSpan(reading).from)) continue
      straights(new Map(own.map((card) => [card.rank, [card]])), false)
    }
  }
  sorted.forEach((card) => add([card]))
  if (jokers.length > 1) add(jokers.slice(0, 2))
  look(suited)
  if (fewSuits) for (const suits of PAIRS_OF_SUITS) look(suited.filter(({ suit }) => suits.includes(suit)))

  // Flushes: the best cards of the suit, with and without each of them, and with every special one.
  const { from, to } = flushSpan(reading)
  for (const suit of SUITS) {
    const own: TableCard[] = suited.filter((card) => card.suit === suit)
    for (let wild = 0; wild <= jokers.length; wild++) {
      const wilds = jokers.slice(0, wild)
      for (let size = Math.max(from, wild + 1); size <= Math.min(to, own.length + wild); size++) {
        const best = own.slice(0, size - wild)
        add([...wilds, ...best])
        const next = own[size - wild]
        if (next) best.forEach((_, at) => add([...wilds, ...best.map((card, i) => (i === at ? next : card))]))
        for (const rank of special) {
          const isSpecial = (card: TableCard) => !isJoker(card) && card.rank === rank
          const [star] = own.filter(isSpecial)
          const others = own.filter((card) => !isSpecial(card))
          if (star) add([...wilds, star, ...others.slice(0, size - wild - 1)])
          if (others.length >= size - wild) add([...wilds, ...others.slice(0, size - wild)])
        }
      }
    }
  }
  return [...found.values()]
}
