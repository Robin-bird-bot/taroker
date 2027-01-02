import { isJoker, type Rank, type Suit } from '../../../engine/cards'
import { keyOf, type TableCard } from '../cards'
import type { ConstellationId } from '../constellations'
import { rankPoints } from '../hands'
import { changeInHand } from '../scoring'
import { ritualOf, type RitualId, type TarotId } from '../state'
import type { Answer } from '../tarots'
import type { PublicPending, TarokerView } from '../view'
import { worthNow } from './altar'
import { answerTarot } from './asked'
import { bestTotal, cardWorth, countOf, GOOD_ENOUGH, handsNow, highest, isReal, without, worthKeeping } from './judge'

/* How a bot answers what cards ask. */

type Pick = Extract<PublicPending, { type: 'pick'; ritual: RitualId }>

/** Tarots worth copying, best first. */
const WANTED: TarotId[] = [
  'hermit', 'judgement', 'strength', 'devil', 'moon', 'tower', 'magician', 'fool', 'temperance', 'world', 'justice', 'star', 'chariot', 'lovers', 'hierophant', 'high-priestess',
  'emperor', 'empress', 'death', 'hanged-man', 'sun', 'wheel-of-fortune',
]
const rankWorth = (view: TarokerView, rank: Rank) => rankPoints(rank) + changeInHand({ suit: 'cups', rank }, view.constellation, [], view.roll)
const suitWorth = (view: TarokerView, suit: Suit) => changeInHand({ suit, rank: '9' }, view.constellation, [], view.roll)
const inSuit = (view: TarokerView, suit: Suit) => view.hand.filter((card) => isReal(card) && card.suit === suit).length

/** How good each option is for a Ritual that asks for one thing. The best ones are picked. */
const LIKES: Partial<Record<RitualId, (view: TarokerView, option: string, pending: Pick) => number>> = {
  // Tome of Traitors and Sigil of Antirank: low ranks, but not those they hold more than one of.
  79: (view, rank) => -rankWorth(view, rank as Rank) - 6 * Math.max(0, countOf(view.hand, rank as Rank) - 1),
  58: (view, rank) => -rankPoints(rank as Rank) - 6 * Math.max(0, countOf(view.hand, rank as Rank) - 1),
  // Tome of Stonewall: what the Constellation takes the most from, and then what they hold.
  80: (view, rank) => (rankPoints(rank as Rank) - rankWorth(view, rank as Rank)) * 3 + countOf(view.hand, rank as Rank) * 2 + rankPoints(rank as Rank) / 10,
  // Tome of Portals: a rank to build on.
  235: (view, rank) => countOf(view.hand, rank as Rank) * 8 + rankWorth(view, rank as Rank),
  // Tome of Nightmares hits everyone, so not a rank they hold themselves.
  237: (view, rank) => -countOf(view.hand, rank as Rank) * 12 + rankPoints(rank as Rank) / 10,
  // Sigil of Antisuit
  57: (view, suit) => -inSuit(view, suit as Suit) * 3 - suitWorth(view, suit as Suit),
  // Tome of Secrets: first whose, then which.
  83: (view, option, { of }) => (of === 'players' ? view.players[Number(option)].tarotsInHand : -WANTED.indexOf(option as TarotId) - (view.tarots.some((held) => held === option) ? 6 : 0)),
  // Tome of Morphing and Tome of Rituals
  81: (view, id) => worthNow(view, Number(id)),
  236: (view, id) => worthNow(view, Number(id)),
  // Relic of Stars
  69: (view, sky) => bestTotal(view, view.hand, [], sky as ConstellationId),
}

/** Whether a card would do more for a hand than one from the draw pile. */
const helps = (view: TarokerView, card: TableCard, hand = view.hand) =>
  isJoker(card) || cardWorth(view, card) >= 10 || countOf(hand, card.rank) > 0 || hand.filter((other) => isReal(other) && other.suit === card.suit).length >= 3

/** Rituals that ask for cards, or for something in an order. */
const ANSWERS: Partial<Record<RitualId, (view: TarokerView, pending: Pick) => string[]>> = {
  // Relic of Undeath
  60: (view, { cards }) => [cards.some((card) => helps(view, card)) ? 'discards' : 'draw'],
  // Relic of Foresight
  61: (view) => (bestTotal(view, view.hand) < GOOD_ENOUGH ? without(view.hand, worthKeeping(view)).map(keyOf) : []),
  // Relic of Time: the most useful cards on top.
  62: (view, { cards }) => highest(cards, (card) => (helps(view, card) ? 20 : 0) + cardWorth(view, card)).map(keyOf),
  // Relic of Choice: whatever the hand misses least.
  67: (view, { cards }) => highest(cards, (card) => bestTotal(view, without(view.hand, [card])) - cardWorth(view, card) / 100).slice(0, 1).map(keyOf),
  // Sigil of Shifting: from the suit they hold least of into the one they hold most of.
  217: (view, { options }) => {
    const suits = highest(options as Suit[], (suit) => inSuit(view, suit) * 3 + suitWorth(view, suit))
    return [suits.at(-1)!, suits[0]]
  },
  // Tome of Dimensions: Jokers, high cards, and ranks they have more than one of.
  243: (_, { cards }) => cards.filter((card) => isJoker(card) || rankPoints(card.rank) >= 10 || countOf(cards, card.rank) > 1).map(keyOf),
}

const pickFor = (view: TarokerView, pending: Pick): string[] => {
  const { ritual, options, min } = pending
  const likes = LIKES[ritualOf(ritual)]
  const picks = ANSWERS[ritualOf(ritual)]?.(view, pending) ?? (likes ? highest(options, (option) => likes(view, option, pending)) : options).slice(0, min)
  // Blind cards can be picked, but there is nothing to say for or against them.
  return picks.length >= min ? picks : [...picks, ...options.filter((option) => !picks.includes(option))].slice(0, min)
}

/** What the Constellation asks: a rank to build on, or cards to part with. */
function pickForSky(view: TarokerView, { of, options, min }: Extract<PublicPending, { type: 'pick'; sky: ConstellationId }>): string[] {
  if (of === 'ranks') return highest(options as Rank[], (rank) => countOf(view.hand, rank) * 8 + rankWorth(view, rank)).slice(0, min)
  const best = handsNow(view)[0]?.cards.map(({ card }) => card) ?? []
  const kept = worthKeeping(view)
  // One that nobody can see is worth about as much as any card.
  const useOf = (key: string) => {
    const card = view.hand.find((each) => keyOf(each) === key)
    return card ? (best.includes(card) ? 40 : 0) + (kept.includes(card) ? 20 : 0) + cardWorth(view, card) : 8
  }
  return highest(options, (key) => -useOf(key)).slice(0, min)
}

/** A valuable rank that this turn's best hand does not need. */
export function spareRank(view: TarokerView, used: TableCard[]): Rank | null {
  const spare = without(view.hand, used).filter(isReal).filter((card) => countOf(used, card.rank) === 0)
  const [best] = highest(spare, (card) => cardWorth(view, card))
  return best && cardWorth(view, best) >= 10 ? best.rank : null
}

/** Picks what a card asks for. `used` are the cards of the best hand they hold. */
export function answer(view: TarokerView, pending: PublicPending, used: TableCard[]): Answer {
  const { hand } = view
  if (pending.type === 'pick') return { picks: pending.tarot ? answerTarot(view, pending) : pending.sky ? pickForSky(view, pending) : pickFor(view, pending) }
  if (pending.type === 'rank') {
    const worth = (rank: Rank) => cardWorth(view, hand.find((card) => isReal(card) && card.rank === rank)!)
    // Justice builds on the biggest group. The Sun gives up something this hand does not need.
    if (pending.tarot === 'justice') return { rank: highest(pending.ranks, (rank) => countOf(hand, rank) * 20 + worth(rank))[0] }
    return { rank: spareRank(view, used) ?? highest(pending.ranks, (rank) => -countOf(hand, rank) * worth(rank))[0] }
  }
  const { cards, from, pick } = pending
  if (pick === 'keep-one') return { cards: highest(cards, (card) => bestTotal(view, [...hand, card]) + cardWorth(view, card) / 100).slice(0, 1).map(keyOf) }
  if (from !== view.you) return { cards: cards.filter((card) => cardWorth(view, card) >= 10).map(keyOf) }
  return { cards: cards.filter((card) => !helps(view, card)).map(keyOf) }
}
