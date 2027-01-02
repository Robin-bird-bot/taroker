import { everyPlayingCard, isJoker, RANKS, SUITS, type Rank, type SuitedCard } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import type { TableCard } from '../cards'
import { cardsOf } from '../decks'
import { constellation } from '../constellations'
import { handsPerTurn } from '../drawing'
import { LONE_JOKER, rankPoints, straightSpan } from '../hands'
import { having, worksOf } from '../rituals'
import { changeByBurdens, changeInHand, legalHands, readingOf, type HandScore } from '../scoring'
import { tarotOf, type Attached, type HeldTarot, type TableHand, type Work } from '../state'
import { TAROTS } from '../tarots'
import { fullScore, settingNow, tableHands, type TarokerView } from '../view'

/* How a bot judges cards, hands and players. It only ever knows what a person in its seat would. */

/** A hand worth this much is played straight away. Tuned by letting bots play thousands of rounds. */
export const GOOD_ENOUGH = 28

const DECK = everyPlayingCard()
/** The cards of their own deck, as far as they know it: all of it, or the ordinary one. */
export const ownDeck = (view: TarokerView): readonly TableCard[] => (view.deck ? cardsOf(view.deck) : DECK)
export const mean = (list: number[]) => list.reduce((sum, each) => sum + each, 0) / Math.max(1, list.length)
/** Best first. */
export const highest = <T>(list: readonly T[], value: (each: T) => number): T[] => list.map((each) => ({ each, value: value(each) })).sort((a, b) => b.value - a.value).map(({ each }) => each)
export const without = (cards: TableCard[], taken: TableCard[]) => cards.filter((card) => !taken.includes(card))
export const isReal = (card: TableCard): card is TableCard & SuitedCard => !isJoker(card)
export const countOf = (cards: TableCard[], rank: Rank) => cards.filter((card) => isReal(card) && card.rank === rank).length
export const myWorks = (view: TarokerView): Work[] => worksOf(view.players[view.you].active)

/** Whether this turn has room for another hand after the next one. */
export const playsTwo = ({ players, you, soFar }: TarokerView) => soFar.hands === 0 && players[you].handsLeft > 1 && handsPerTurn(players[you]) > 1

/** What a card in hand is worth this round. */
export function cardWorth(view: TarokerView, card: TableCard): number {
  const works = myWorks(view)
  const { change, isAsh } = changeByBurdens(card, view.players[view.you].burdens, works)
  if (isAsh) return isReal(card) ? 0 : 3
  const fromSky = changeInHand(card, view.constellation, works, view.roll)
  if (!isReal(card)) return Math.max(0, (readingOf(works).emptyJokers ? 0 : LONE_JOKER) + fromSky + change) + 5
  const value = rankPoints(card.rank) + fromSky + change
  return constellation(view.constellation).below ? value : Math.max(0, value)
}
/** Cards on fire are worth nothing after this turn. So playing these saves something, if there is another turn. */
export const saves = (view: TarokerView, cards: readonly TableCard[]) =>
  view.players[view.you].handsLeft < 2 ? 0 : cards.reduce((sum, card) => sum + (card.marks?.fire ? cardWorth(view, card) * FIRE : 0), 0)
/** How much of a card's worth is gone when it burns up in the hand. It can still help to make one. */
const FIRE = 0.35

/** Under both stronger forms of Crux a used Tarot comes back, so using one costs next to nothing. */
export const comeBack = ({ constellation: sky }: Pick<TarokerView, 'constellation'>) => constellation(sky).tarotsBack !== undefined

/** The part of a hand most likely to grow into something. Jokers are always kept. */
export function worthKeeping(view: TarokerView): TableCard[] {
  const jokers = view.hand.filter(isJoker)
  const suited = view.hand.filter(isReal)
  const worth = (cards: TableCard[]) => cards.reduce((sum, card) => sum + cardWorth(view, card), 0)
  const longest = <Card extends TableCard>(groups: Card[][]) =>
    groups.reduce((best, group) => (group.length > best.length || (group.length === best.length && worth(group) > worth(best)) ? group : best), [])
  const sameRank = longest(RANKS.map((rank) => suited.filter((card) => card.rank === rank)))
  const sameSuit = longest(SUITS.map((suit) => suited.filter((card) => card.suit === suit)))
  const run = longest(RUNS.map((ranks) => ranks.flatMap((rank) => suited.find((card) => card.rank === rank) ?? [])))
  const with_ = (cards: TableCard[]) => [...jokers, ...cards]
  // One card short of a straight or a flush.
  const near = straightSpan(readingOf(myWorks(view), false, view.constellation)).from - 1

  // For two hands in one turn, every pair counts.
  if (playsTwo(view)) {
    const pairs = suited.filter((card) => countOf(suited, card.rank) >= 2)
    if (pairs.length >= 3) return with_(pairs)
  }
  if (with_(sameRank).length >= 3) return with_(sameRank)
  if (with_(sameSuit).length >= near) return with_(sameSuit)
  if (with_(run).length >= near) return with_(run)
  if (sameRank.length >= 2) return with_(sameRank)
  return with_(sameSuit)
}
/** Every five ranks in a row, from Ace-low to Ace-high. */
const RUNS: Rank[][] = Array.from({ length: 10 }, (_, start) => Array.from({ length: 5 }, (_, i) => RANKS[(start + i) % RANKS.length]))

/** Every hand these cards could make now, best first. `more` are Rituals to imagine in play as well. */
export function handsNow(view: TarokerView, cards = view.hand, more: Work[] = [], sky = view.constellation): HandScore[] {
  const isOwn = cards === view.hand && more.length === 0 && sky === view.constellation
  const before = isOwn && KNOWN.get(view.hand)
  if (before && before.players === view.players && before.soFar === view.soFar) return before.hands
  const setting = settingNow(view)
  const hands = legalHands(cards, sky, { ...setting, works: [...setting.works!, ...more] })
  if (isOwn) KNOWN.set(view.hand, { players: view.players, soFar: view.soFar, hands })
  return hands
}
/** A bot looks at its own hand many times in one turn. As long as nothing around it changes, once is enough. */
const KNOWN = new WeakMap<TableCard[], Pick<TarokerView, 'players' | 'soFar'> & { hands: HandScore[] }>()
export const bestTotal = (view: TarokerView, cards: TableCard[], more?: Work[], sky?: TarokerView['constellation']) => handsNow(view, cards, more, sky)[0]?.total ?? 0

/** What a player's hands would score in all if they were these. */
export const scoreAfter = (view: TarokerView, seat: Seat, played: Omit<TableHand, 'name' | 'steps' | 'total'>[], handsLeft = view.players[seat].handsLeft) =>
  fullScore(view.players[seat], tableHands({ ...view.players[seat], played, handsLeft }, view))
/** How much one change to a hand on the table would change its player's score. */
export function changeOn(view: TarokerView, seat: Seat, index: number, change: (hand: TableHand) => Partial<TableHand>): number {
  const { played } = view.players[seat]
  return scoreAfter(view, seat, played.map((hand, i) => (i === index ? { ...hand, ...change(hand) } : hand))) - scoreAfter(view, seat, played)
}

export const rulesOf = (held: HeldTarot) => TAROTS[tarotOf(held)]
/** A Tarot as it would lie on somebody's hand. */
export const attached = (view: TarokerView, held: HeldTarot, seat: Seat, cards: TableCard[] = []): Attached => ({
  tarot: tarotOf(held),
  held,
  by: view.you,
  cards,
  at: view.log.length,
  ...(seat !== view.you && having(myWorks(view), 'reverses').length > 0 && { war: true }),
})

export const rivalsOf = ({ inRound, you }: TarokerView) => inRound.filter((seat) => seat !== you)
/** How close a rival is to beating everyone. */
export const threat = ({ players }: TarokerView, seat: Seat) => players[seat].score + players[seat].handsLeft * 25 + players[seat].wins * 5
/**
 * What a score is worth to the bot. More is better, but when the Constellation has a target, only how close it is
 * counts. With hands still to play, that is how close it is to the way there.
 */
export function valueOf(view: TarokerView, score: number, handsLeft: number): number {
  const { target } = constellation(view.constellation)
  return target === undefined ? score : -Math.abs(target - handsLeft * EACH - score)
}
/** What a hand can easily be made to bring when somebody aims for a number. */
const EACH = 18

/** What a change to a player's score means to this bot: its own counts in full, and whoever is ahead counts against it most. */
export function weightOf(view: TarokerView, seat: Seat): number {
  if (seat === view.you) return 1
  return view.players[seat].score === Math.max(...rivalsOf(view).map((other) => view.players[other].score)) ? -1 : -0.6
}
