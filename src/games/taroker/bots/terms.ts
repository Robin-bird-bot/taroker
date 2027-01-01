import { everyPlayingCard, isJoker, RANKS, SUITS, type Rank, type Suit } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { TableCard } from '../cards'
import { constellation } from '../constellations'
import { LONE_JOKER, rankPoints, straightSpan, flushSpan, type HandId, type ScoredCard } from '../hands'
import { barred, changeByBurdens, changeInHand, readingOf, score, type Setting } from '../scoring'
import { settingOf, type TarokerView } from '../view'
import { KINDS, type Terms } from './quick'

/*
 * What the round makes of cards and hands for one player. Nothing here knows any Constellation, Ritual or Burden by
 * name: it lays out a few sample hands and lets the rules add them up. So a changed card counts at once.
 */

const suited = (rank: Rank, suit: Suit): TableCard => ({ rank, suit })
const row = (ranks: readonly Rank[], suits: readonly Suit[]) => ranks.map((rank, i) => suited(rank, suits[i % suits.length]))
const MIXED: Suit[] = ['cups', 'pentagrams', 'wands', 'swords']
/** A low and a high example of every kind of hand. */
const SAMPLES = (suit: Suit): Partial<Record<HandId, [TableCard[], TableCard[]]>> => ({
  'royal-flush': [row(['10', 'J', 'Q', 'K', 'A'], [suit]), row(['10', 'J', 'Q', 'K', 'A'], [suit])],
  'straight-flush': [row(['3', '4', '5', '6', '7'], [suit]), row(['7', '8', '9', '10', 'J'], [suit])],
  'four-of-a-kind': [row(['5', '5', '5', '5'], MIXED), row(['10', '10', '10', '10'], MIXED)],
  'full-house': [row(['5', '5', '5', '8', '8'], MIXED), row(['10', '10', '10', '8', '8'], MIXED)],
  flush: [row(['2', '4', '6', '8', '9'], [suit]), row(['6', '8', '9', '10', 'J'], [suit])],
  straight: [row(['3', '4', '5', '6', '7'], MIXED), row(['7', '8', '9', '10', 'J'], MIXED)],
  'three-of-a-kind': [row(['5', '5', '5'], MIXED), row(['10', '10', '10'], MIXED)],
  'two-pair': [row(['5', '5', '8', '8'], MIXED), row(['10', '10', '8', '8'], MIXED)],
  pair: [row(['5', '5'], MIXED), row(['10', '10'], MIXED)],
  'high-card': [row(['5'], ['cups']), row(['10'], ['swords'])],
})

export interface Worths {
  terms: Terms
  worth: (card: TableCard) => number
  /** What their last hand of the round makes of cards and hands, when that is something else. */
  last: { terms: Terms; worth: (card: TableCard) => number } | null
}

/** Asks the rules what cards and hands are worth to somebody this round. Once for each thing that is seen. */
export function worthsFor(view: TarokerView, seat: Seat = view.you): Worths {
  const known = KNOWN.get(view) ?? []
  if (known.length === 0) KNOWN.set(view, known)
  return (known[seat] ??= ask(view, seat))
}
const KNOWN = new WeakMap<TarokerView, Worths[]>()
function ask(view: TarokerView, seat: Seat): Worths {
  const setting = settingOf(view, seat)
  const now = under(view, { ...setting, isLast: false }, 0)
  const { lastHand = 0 } = constellation(view.constellation)
  return { ...now, last: lastHand === 0 ? null : under(view, { ...setting, isLast: true }, lastHand) }
}

function under(view: TarokerView, setting: Setting, more: number): { terms: Terms; worth: (card: TableCard) => number } {
  const { constellation: sky, roll } = view
  const { works = [], burdens = [], before = [], around } = setting
  const { below, addIn } = constellation(sky)
  const reading = readingOf(works, setting.empress, sky)
  const known = new Map<TableCard, number>()
  const fresh = (card: TableCard) => {
    const { change, isAsh } = changeByBurdens(card, burdens, works)
    if (isAsh) return 0
    const start = isJoker(card) ? (reading.emptyJokers ? 0 : LONE_JOKER) : rankPoints(card.rank)
    // What it gains from hands that lie there already.
    const among = isJoker(card) || !around ? 0 : (addIn?.(card, [card], around) ?? 0)
    const all = start + changeInHand(card, sky, works, roll) + change + more + among
    // A card that may not be played is only there to be thrown away.
    if (barred({ hand: 'high-card', cards: [{ card, points: 0 }] }, sky, { ...setting, bars: {} }) !== null && isOut(view, card)) return OUT
    return below ? all : Math.max(0, all)
  }
  const worth = (card: TableCard) => {
    let value = known.get(card)
    if (value === undefined) known.set(card, (value = fresh(card)))
    return value
  }
  const terms: Terms = {
    times: [], plus: [], allowed: [], reading,
    // A Joker in a group is worth about what a plain card of that rank is.
    as: RANKS.map((rank) => (reading.emptyJokers ? 0 : SUITS.reduce((sum, suit) => sum + worth(SAMPLE_CARDS[rank][suit]), 0) / SUITS.length)),
  }
  const good = SUITS.reduce((top, suit) => (worth(SAMPLE_CARDS['9'][suit]) > worth(SAMPLE_CARDS['9'][top]) ? suit : top), SUITS[0])
  const samples = SAMPLES(good)
  const spans = { straight: straightSpan(reading).from, flush: flushSpan(reading).from }
  for (const hand of KINDS) {
    const [low, high] = samples[hand]!.map((cards) => {
      const size = Math.min(cards.length, hand === 'straight' ? spans.straight : hand === 'flush' ? Math.max(3, spans.flush) : cards.length)
      const some = cards.slice(0, size)
      const scored: ScoredCard[] = some.map((card) => ({ card, points: isJoker(card) ? LONE_JOKER : rankPoints(card.rank) }))
      return { sum: some.reduce((all, card) => all + Math.max(below ? -99 : 0, worth(card)), 0), total: score({ hand, cards: scored }, { constellation: sky, ...setting, repeats: before.includes(hand) }).total, cards: scored }
    })
    const spread = high.sum - low.sum
    const times = spread > 3 ? Math.max(0, Math.min(6, (high.total - low.total) / spread)) : 1
    terms.times.push(Math.abs(times - 1) < 0.25 ? 1 : times)
    terms.plus.push(high.total - terms.times.at(-1)! * high.sum)
    terms.allowed.push(barred({ hand, cards: high.cards }, sky, { ...setting, bars: {} }) === null || barred({ hand, cards: low.cards }, sky, { ...setting, bars: {} }) === null)
  }
  return { terms, worth }
}
/** So little that nobody would play it. */
const OUT = -50
const isOut = ({ constellation: sky }: TarokerView, card: TableCard) => {
  const { onlySuits } = constellation(sky)
  return onlySuits !== undefined && !isJoker(card) && !onlySuits.includes(card.suit)
}
const SAMPLE_CARDS = Object.fromEntries(RANKS.map((rank) => [rank, Object.fromEntries(SUITS.map((suit) => [suit, suited(rank, suit)]))])) as Record<Rank, Record<Suit, TableCard>>
export const FULL_DECK = everyPlayingCard()
