import { isJoker, RANKS, SUITS, type SuitedCard } from '../../../engine/cards'
import { shuffle } from '../../../engine/random'
import { keyOf, type TableCard } from '../cards'
import { constellation } from '../constellations'
import { bestTotal, cardWorth, handsNow, highest, isReal, mean, ownDeck, playsTwo, saves, valueOf, without, worthKeeping } from './judge'
import { SKY_SENSE } from './skies'
import type { TarokerView } from '../view'
import type { Plan } from './tarots'

/*
 * Whether a bot throws cards away first, and which. It thinks like a person who knows the deck: "if I keep these, what
 * would I probably get?" For that it deals itself a few hands from the cards that it has not seen yet.
 */

/**
 * How often it imagines drawing new cards. Always the same ones for each way to throw away, so that those compare fairly.
 * Not so often with many cards, because each time takes longer then.
 */
const triesWith = (cards: number) => (cards <= 8 ? 12 : 6)
/**
 * How many more points a new hand must be expected to bring to give up a discard for it. More while there are more hands
 * to play than discards. Aiming for a number, less will do: whoever is done last cannot be pushed away from it by others.
 */
const COST = { always: 1, short: 6, aiming: -3 }

/** Cards of their deck that they have not seen this round, in some order. */
function unseen(view: TarokerView, n: number): TableCard[] {
  const { you, players, hand, discards, nextCards, constellation: sky, log } = view
  const turned = constellation(sky).turnsDeck
  const seen = new Map<string, number>()
  const nameOf = (card: TableCard) => (isJoker(card) ? 'joker' : `${card.rank} ${card.suit}`)
  for (const card of [...hand, ...discards, ...nextCards, ...players[you].played.flatMap(({ cards }) => cards.map(({ card }) => card))]) seen.set(nameOf(card), (seen.get(nameOf(card)) ?? 0) + 1)
  const left = ownDeck(view).map((card): TableCard => (turned && !isJoker(card) ? turned(card) : card)).filter((card) => {
    const times = seen.get(nameOf(card)) ?? 0
    if (times > 0) seen.set(nameOf(card), times - 1)
    return times === 0
  })
  return [...nextCards, ...shuffle(left, (log.length + 1) * 7919 + you * 101 + n * 104729)[0]]
}

/** What a turn with these cards comes to. */
function turnTotal(view: TarokerView, cards: TableCard[]): number {
  const options = handsNow(view, cards)
  const [best] = options
  if (constellation(view.constellation).target !== undefined) {
    const { score, handsLeft } = view.players[view.you]
    return Math.max(...options.map(({ total }) => valueOf(view, score + total, handsLeft - 1)), valueOf(view, score, handsLeft - 1))
  }
  if (!best) return 0
  return best.total + (playsTwo(view) ? bestTotal(view, without(cards, best.cards.map(({ card }) => card))) : 0)
}

/** Parts of the hand that could be worth building on. */
function starts(view: TarokerView, plan: Plan | null): TableCard[][] {
  const { hand } = view
  const jokers = hand.filter(isJoker)
  const suited = hand.filter(isReal)
  const [suit] = highest(SUITS.map((each) => suited.filter((card) => card.suit === each)), (cards) => cards.length * 100 + sum(view, cards))
  const [rank] = highest(RANKS.map((each) => suited.filter((card) => card.rank === each)), (cards) => cards.length * 100 + sum(view, cards))
  const pairs = suited.filter((card) => suited.some((other: SuitedCard) => other !== card && other.rank === card.rank))
  const ways = [
    worthKeeping(view),
    plan ? plan.hand.cards.map(({ card }) => card) : [],
    [...jokers, ...suit],
    [...jokers, ...rank],
    [...jokers, ...pairs],
    [...jokers, ...highest(suited, (card) => cardWorth(view, card)).slice(0, 2)],
    jokers,
  ]
  const seen = new Set<string>()
  return ways.filter((cards) => {
    const name = cards.map(keyOf).sort().join()
    if (cards.length >= hand.length || seen.has(name)) return false
    seen.add(name)
    return true
  })
}
const sum = (view: TarokerView, cards: TableCard[]) => cards.reduce((all, card) => all + cardWorth(view, card), 0)

/** What to expect when they may go on throwing away: they stop as soon as they hold more than they can still hope for. */
function hoped(totals: number[], goes: number): number {
  let value = mean(totals)
  for (let left = goes - 1; left > 0; left--) value += (mean(totals.map((total) => Math.max(total, value))) - value) * Math.min(1, left)
  return value
}

/** The cards to throw away before playing, or none. `plan` is what they would play now, if they can play anything. */
export function worthTossing(view: TarokerView, plan: Plan | null): TableCard[] {
  const { you, players, hand, blind, handSize, constellation: sky } = view
  const { handsLeft, discardsLeft } = players[you]
  const { sees, target } = constellation(sky)
  const sense = SKY_SENSE[sky] ?? {}
  if (sense.waits?.(view)) return hand.length > 0 ? leastUseful(view) : []
  // On the way to a number, only the last hand has to fit.
  if (target !== undefined && handsLeft > 1) return []
  // The last hand gets its cards anyway when they wait for them, so the discards are for the others.
  const goes = discardsLeft / Math.max(1, sense.waits ? handsLeft - 1 : handsLeft)
  const tries = triesWith(handSize)
  const deals = Array.from({ length: tries }, (_, n) => unseen(view, n))
  const { loses = 0 } = sense
  const now = plan ? plan.worth + saves(view, plan.hand.cards.map(({ card }) => card)) : -Infinity
  const cost = target === undefined ? COST.always + COST.short * Math.max(0, 1 / Math.max(goes, 0.2) - 1) : COST.aiming
  const ways = (loses >= hand.length ? [[]] : starts(view, plan)).flatMap((kept) => {
    const spare = without(hand, kept)
    if (spare.length <= loses && loses < hand.length) return []
    // What goes at the end of the turn need not be thrown away now.
    const thrown = loses > 0 ? highest(spare, (card) => -cardWorth(view, card)).slice(0, Math.max(1, spare.length - loses)) : spare
    const drawn = Math.max(0, handSize - kept.length - blind.length)
    return [{ kept, thrown, seen: drawn + (sees?.(drawn) ?? 0), needs: now + cost + (sense.tossCost?.(view, thrown) ?? 0), totals: [] as number[] }]
  })
  type Way = (typeof ways)[number]
  const look = (way: Way, from: number, to: number) => {
    for (const deal of deals.slice(from, to)) way.totals.push(turnTotal(view, [...way.kept, ...deal.slice(0, way.seen)]))
  }
  const gain = ({ totals, needs }: Way) => hoped(totals, goes) - needs
  // A quick look at each of them, and a longer one at those that could be worth it.
  const quick = Math.ceil(tries / 4)
  for (const way of ways) look(way, 0, quick)
  const promising = highest(ways, gain).slice(0, 2).filter((way) => gain(way) > -FAR)
  for (const way of promising) look(way, quick, tries)
  const [best] = highest(promising, gain)
  return best && gain(best) > 0 ? best.thrown : []
}
/** A quick look can be this many points off. */
const FAR = 15

/** At least one card. */
function leastUseful(view: TarokerView): TableCard[] {
  const spare = without(view.hand, worthKeeping(view))
  return spare.length > 0 ? spare : highest(view.hand, (card) => -cardWorth(view, card)).slice(0, 1)
}
