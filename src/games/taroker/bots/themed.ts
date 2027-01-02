import { isJoker, RANKS, SUITS, type Rank, type Suit } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { isFace, type TableCard } from '../cards'
import { rankPoints, type HandId, type ScoredCard } from '../hands'
import type { HandScore } from '../scoring'
import { tarotOf, type HeldTarot, type TableHand, type TarotId } from '../state'
import { belongs } from '../tarots/celestial'
import { THEMES } from '../themes'
import type { TarokerView } from '../view'
import { costOfMore, relief } from './burdens'
import { bestTotal, cardWorth, changeOn, countOf, GOOD_ENOUGH, handsNow, highest, isReal, mean, ownDeck, rivalsOf, scoreAfter, weightOf, without, worthKeeping } from './judge'

/*
 * What the 40 themed Tarots are worth to a bot. What a Tarot adds to the hand it lies on is counted by the scoring
 * itself. This is about the rest: what it asks for, what it draws, and what it does to others. All in points.
 */

/** Roughly what these are worth: one more card to choose from, one card less in a rival's hand, and another hand to play. */
const [DRAWN, LOST, ANOTHER] = [2.5, 1.5, 28]
/** How often bots play each kind of hand, out of a hundred. */
const OFTEN: Partial<Record<HandId, number>> = { 'high-card': 8, pair: 15, 'two-pair': 20, 'three-of-a-kind': 14, straight: 12, flush: 13, 'full-house': 13, 'four-of-a-kind': 3 }

/** The hand a Tarot might go on. `left` are the cards that this turn's hand does not need. */
export interface Place {
  seat: Seat
  hand: Pick<TableHand, 'hand' | 'cards' | 'total'>
  /** Where it lies on the table. Without this it is the hand about to be played. */
  index?: number
  left: TableCard[]
}
const suitOf = ({ card }: ScoredCard): Suit | undefined => (isJoker(card) ? undefined : card.suit)
const inSuits = (cards: readonly ScoredCard[], ...suits: Suit[]) => cards.filter((each) => suits.includes(suitOf(each)!)).length
const top = <T>(list: readonly T[], value: (each: T) => number): T | undefined => highest(list, value)[0]
const later = (view: TarokerView, { index }: Place) => view.players[view.you].handsLeft - (index === undefined ? 1 : 0)
/** The rivals who still have a hand to play, so that losing a card hurts them. */
const waiting = (view: TarokerView) => rivalsOf(view).filter((seat) => view.players[seat].handsLeft > 0)
/** What it means to this bot that a card of a hand on the table is worth nothing any more. */
const withoutCards = (view: TarokerView, seat: Seat, index: number, isGone: (card: TableCard) => boolean) =>
  changeOn(view, seat, index, ({ cards }) => ({ cards: cards.filter(({ card }) => !isGone(card)) })) * weightOf(view, seat)

// ---------- What is picked, which decides what it is worth ----------

/** Face cards to burn: the ones no hand needs. In the last turn that is all of them. */
export const facesToBurn = (view: TarokerView, free: TableCard[]) => {
  const faces = free.filter((card) => isReal(card) && isFace(card))
  return view.players[view.you].handsLeft < 1 ? faces : without(faces, worthKeeping({ ...view, hand: free }).filter((card) => isReal(card) && countOf(free, card.rank) > 1))
}
/** The rank that Fiery Sun burns everywhere, and what that brings: 2 for each card, less what is lost of the bot's own and more for what others lose. */
export function rankToBurn(view: TarokerView, { seat, hand, index, left }: Place): { rank: Rank; value: number } {
  const all = RANKS.map((rank) => {
    const isGone = (card: TableCard) => isReal(card) && card.rank === rank
    const onNew = index === undefined ? hand.cards.filter(({ card }) => isGone(card)) : []
    let burnt = onNew.length + countOf(left, rank) + waiting(view).length * 0.5
    let change = -onNew.reduce((sum, { points }) => sum + points, 0) - (later(view, { seat, hand, index, left }) > 0 ? 6 * countOf(left, rank) : 0)
    for (const other of view.inRound) {
      view.players[other].played.forEach(({ cards, faceDown }, i) => {
        const count = faceDown ? 0 : cards.filter(({ card }) => isGone(card)).length
        if (count === 0) return
        burnt += count
        change += withoutCards(view, other, i, isGone)
      })
    }
    return { rank, value: 2 * burnt * weightOf(view, seat) + change + waiting(view).length * 0.5 * LOST + rankPoints(rank) / 20 }
  })
  return top(all, ({ value }) => value)!
}
/** The hand to join another with: the one where the suits count for most. */
const LOOSE: Suit[] = ['cups', 'swords']
export const joined = (cards: readonly ScoredCard[]) => cards.reduce((sum, each) => sum + (suitOf(each) === undefined ? 0 : LOOSE.includes(suitOf(each)!) ? -Math.min(3, each.points) : 3), 0)
/** Cups and Swords that no hand needs. */
export const looseCards = (view: TarokerView) => without(view.hand, worthKeeping(view)).filter((card) => isReal(card) && LOOSE.includes(card.suit))

/** The most points that some cards from the hand can bring, crossing one card of a hand on the table. */
export function crossing(view: TarokerView, cards: readonly ScoredCard[], free: TableCard[]): { points: number; picks: TableCard[] } {
  let best = { points: 0, picks: [] as TableCard[] }
  for (const { card } of cards) {
    if (isJoker(card)) continue
    const [made] = handsNow({ ...view, soFar: { ...view.soFar, chain: undefined } }, [card, ...free]).filter((hand) => hand.cards.length > 1 && hand.cards.some((each) => each.card === card))
    if (!made) continue
    const bringing = made.total - made.cards.find((each) => each.card === card)!.points
    if (bringing > best.points) best = { points: bringing, picks: made.cards.flatMap((each) => (each.card === card ? [] : [each.card])).slice(0, 4) }
  }
  return best
}
/** The best way to swap cards of a hand on the table for others, at most four. A hand of another kind is worth 10 more. */
export function swapped(view: TarokerView, hand: Place['hand'], free: TableCard[]): { gain: number; out: TableCard[]; into: TableCard[] } {
  const there = hand.cards.map(({ card }) => card)
  let best = { gain: 0, out: [] as TableCard[], into: [] as TableCard[] }
  if (there.some((card) => card.stand)) return best
  for (const made of handsNow({ ...view, soFar: { ...view.soFar, chain: undefined } }, [...there, ...free])) {
    if (made.cards.length !== there.length) continue
    const now = made.cards.map(({ card }) => card)
    const [out, into] = [without(there, now), without(now, there)]
    const gain = made.total + (made.hand === hand.hand ? 0 : 10) - hand.total
    if (out.length > 0 && out.length <= 4 && gain > best.gain) best = { gain, out, into }
  }
  return best
}
/** The card to swap for a Tarot, to take back or to bet: whichever of a hand counts for most, or for least. */
export const topCard = (cards: readonly ScoredCard[]) => top(cards.filter(({ card }) => !card.stand), (each) => each.points)
export const lowCard = (cards: readonly ScoredCard[]) => top(cards.filter(({ card }) => !card.stand), (each) => -each.points)
/** Which card Hexed Moon should shine on, and what that does to the hand. */
export function moonlight(cards: readonly ScoredCard[], isMine: boolean): { pick: ScoredCard | undefined; change: number } {
  const change = (each: ScoredCard) => 8 - cards.reduce((sum, other) => sum + (other !== each && suitOf(other) === suitOf(each) ? Math.min(5, other.points) : 0), 0)
  const pick = top(cards.filter(({ card }) => isReal(card)), (each) => (isMine ? change(each) : -change(each)))
  return { pick, change: pick ? change(pick) : 0 }
}
/** The suit most likely to come next: they know what lies on top, or else what has not gone by yet. */
export function likelySuit(view: TarokerView, options: readonly Suit[] = SUITS): Suit {
  const [next] = view.nextCards
  if (next) return isJoker(next) ? options[0] : options.includes(next.suit) ? next.suit : options[0]
  const seen = [...view.hand, ...view.discards, ...view.players[view.you].played.flatMap(({ cards }) => cards.map(({ card }) => card))]
  return top(options, (suit) => -seen.filter((card) => isReal(card) && card.suit === suit).length)!
}
/** Plagued Devil: the card to give up for others out of the discard pile, and what the hand could then be. */
export function dug(view: TarokerView): { card: TableCard | null; gain: number } {
  const now = bestTotal(view, view.hand)
  let best: { card: TableCard | null; gain: number } = { card: null, gain: 0 }
  for (const card of view.hand) {
    if (!isReal(card) || rankPoints(card.rank) <= 5) continue
    const back = view.discards.slice(-(rankPoints(card.rank) - 5)).slice(-6)
    const gain = bestTotal(view, [...without(view.hand, [card]), ...back]) - now + Math.min(4, back.length - 1)
    if (gain > best.gain) best = { card, gain }
  }
  return best
}

// ---------- On a hand ----------

const giveUp = (_: TarokerView, { index, hand }: Place) => (index === undefined ? -99 : ANOTHER - 2 - hand.total)

/** What a Tarot on a hand brings apart from what it adds to that hand. What it does to others is weighed here already. */
export const MORE: Partial<Record<TarotId, (view: TarokerView, place: Place) => number>> = {
  'fiery-devil': (view, { seat, left }) => 4 * facesToBurn(view, left).length * weightOf(view, seat),
  'fiery-sun': (view, place) => rankToBurn(view, place).value,
  'fiery-lovers': (view, { index }) =>
    Math.max(-99, ...view.players[view.you].played.flatMap(({ cards, faceDown }, i) => (i === index || faceDown || cards.length === 0 ? [] : [joined(cards)]))),
  'fiery-fool': (view, { seat, hand: { cards } }) => {
    const [next] = view.nextCards
    const adds = ({ card }: ScoredCard) => (!next ? 1.2 : isReal(card) && isReal(next) ? (card.rank === next.rank ? 6 : 0) + (card.suit === next.suit ? 3 : 0) : 0)
    return cards.reduce((sum, each) => sum + adds(each), 0) * weightOf(view, seat)
  },
  'celestial-justice': (view, place) => (later(view, place) > 0 ? 0.7 * place.hand.cards.length : 0),
  // A hand about to be played is the best one already.
  'corrupted-priestess': (view, { hand, left, index }) => (index === undefined ? -99 : swapped(view, hand, left).gain),
  'corrupted-tower': (view, { hand, left }) => crossing(view, hand.cards, left).points,
  'corrupted-temperance': (view) => relief(view, 'later', THEMES),
  'plagued-justice': (view, place) => {
    const hands = view.players.reduce((sum, { played }) => sum + played.length, 0) + (place.index === undefined ? 1 : 0)
    return later(view, place) > 0 ? DRAWN * Math.min(5, hands) : 0
  },
  'plagued-hermit': (view, place) => DRAWN * Math.max(0, view.players[view.you].handsLeft - 1) + (place.seat === view.you ? 0 : 0.5),
  'plagued-priestess': (view, { seat, hand, left }) => -weightOf(view, seat) * Math.min(hand.total, toBury(view, left).reduce((sum, card) => sum + cardWorth(view, card), 0)),
  'plagued-world': giveUp,
  'plagued-death': (view, place) => giveUp(view, place) + (place.index === undefined ? 0 : fallen(view, place.index)),
  'plagued-chariot': (view, { seat }) => {
    if (view.players[seat].burdens.length > 0) return 0
    // They keep it: 5 more every round, for as long as nothing takes it away.
    return seat === view.you ? 4 - costOfMore(view, 'plagued', 1) : -3
  },
  'plagued-fool': (view, { seat, hand: { cards }, index }) => (index === undefined || seat === view.you ? -99 : 0.75 * withoutCards(view, seat, index, (card) => card === topCard(cards)?.card)),
  'hexed-justice': (view, { hand: { cards } }) => (waiting(view).length > 0 ? LOST * inSuits(cards, 'cups', 'wands') : 0),
  'hexed-moon': (view, { seat, hand: { cards } }) => moonlight(cards, seat === view.you).change * weightOf(view, seat),
  'hexed-hierophant': (_, { hand: { cards } }) => {
    const low = cards.filter((each) => suitOf(each) === 'swords' || suitOf(each) === 'pentagrams').map((each) => each.points).sort((a, b) => a - b)
    return low.reduce((sum, value, i) => sum + Math.max(0, (LAST_CARDS[i] ?? 0) - value), 0)
  },
  'hexed-hanged-man': (view, { seat, hand: { cards }, index }) => {
    // On somebody else's hand there is nothing to lose: they pay for the wrong guess.
    if (seat !== view.you && index !== undefined) return withoutCards(view, seat, index, (card) => card === topCard(cards)?.card) + DRAWN
    return 0.28 * 2 * DRAWN - 0.72 * (lowCard(cards)?.points ?? 0)
  },
  'hexed-star': (view, { seat, hand: { hand }, index }) => {
    if (seat !== view.you) return -99
    const same = view.inRound.flatMap((other) => view.players[other].played.flatMap((each, i) => (each.hand === hand && !(other === seat && i === index) ? [other] : [])))
    if (same.length > 0) return same.reduce((sum, other) => sum - 5 * weightOf(view, other), 0)
    const still = view.inRound.reduce((sum, other) => sum + view.players[other].handsLeft, 0) - (index === undefined ? 1 : 0)
    const alone = (1 - (OFTEN[hand] ?? 1) / 100) ** still
    return 10 * alone + (1 - alone) * 3
  },
}
/** The cards that go under a rival's hand with Plagued Priestess: the highest that are free. */
export const toBury = (view: TarokerView, free: TableCard[]) => {
  const spare = view.players[view.you].handsLeft < 1 ? free : without(free, worthKeeping({ ...view, hand: free }).slice(0, 2))
  return [...spare].sort((a, b) => cardWorth(view, b) - cardWorth(view, a)).slice(0, 4)
}
/** What usually lies in the hand when a round is over, best first. */
const LAST_CARDS = [13, 12, 10, 9, 7]
/** What Plagued Death does to every other hand when this one is given up: its ranks leave the table. */
function fallen(view: TarokerView, index: number): number {
  const ranks = view.players[view.you].played[index].cards.flatMap(({ card }) => (isJoker(card) ? [] : [card.rank]))
  return view.inRound.reduce((sum, seat) => {
    const { played } = view.players[seat]
    const after = played.map((hand, i) => (seat === view.you && i === index ? hand : { ...hand, cards: hand.cards.filter(({ card }) => isJoker(card) || !ranks.includes(card.rank)) }))
    return sum + (scoreAfter(view, seat, after) - scoreAfter(view, seat, played)) * weightOf(view, seat)
  }, 0)
}
export const moreFrom = (view: TarokerView, held: HeldTarot, place: Place) => MORE[tarotOf(held)]?.(view, place) ?? 0

// ---------- By itself ----------

const JOKERS: TableCard[] = [{ joker: 1, extra: -1 }, { joker: 2, extra: -2 }]
/** What Hexed Fool takes from the others' hands on the table, once it stands for a rank. */
function hexedAway(view: TarokerView, { cards }: HandScore): number {
  const rank = cards.find(({ card }) => card === JOKERS[0])?.as?.rank
  if (!rank) return 0
  return rivalsOf(view).reduce((sum, seat) => sum + view.players[seat].played.reduce((all, _, i) => all + withoutCards(view, seat, i, (card) => isReal(card) && card.rank === rank), 0), 0) + waiting(view).length * 0.5 * LOST
}

/** What a Tarot that is played by itself would bring right now. `best` is what the best hand scores as it is. */
export const ALONE: Partial<Record<TarotId, (view: TarokerView, best: number) => number>> = {
  // The second hand comes out of what the first one leaves and three more cards.
  'fiery-chariot': (view) => {
    const [first] = handsNow(view)
    return first ? Math.max(12, bestTotal(view, without(view.hand, first.cards.map(({ card }) => card))) + 5) : 0
  },
  'fiery-wheel': (view, best) => (best < GOOD_ENOUGH + 6 ? (DRAWN + LOST) * looseCards(view).length : 0),
  'celestial-magician': (view) => (view.players[view.you].handsLeft > 1 ? 5 : 0),
  'celestial-hermit': () => 62 - ANOTHER,
  'celestial-moon': (view) => (view.players[view.you].handsLeft > 1 ? 6 : 0),
  'celestial-star': (_, best) => Math.min(14, (GOOD_ENOUGH + 8 - best) * 0.7),
  'celestial-empress': (view, best) => bestTotal({ ...view, soFar: { ...view.soFar, empress: true } }, view.hand) - best,
  'celestial-judgement': (view) => {
    const mine = view.players[view.you].played
    const adds = (card: TableCard) => (mine.some((hand) => belongs(card, hand)) ? cardWorth(view, card) : 0)
    return 5 * mean(ownDeck(view).map(adds))
  },
  'celestial-fool': (view, best) => bestTotal(view, [...view.hand, ...JOKERS]) - best,
  'corrupted-hanged-man': (_, best) => (best < 14 ? 0 : 38),
  'corrupted-hierophant': (_, best) => Math.min(16, Math.max(4, GOOD_ENOUGH + 14 - best)),
  'plagued-devil': (view) => dug(view).gain,
  // About eight new cards for the whole hand.
  'hexed-magician': (_, best) => Math.min(14, 25 - best),
  'hexed-emperor': (view) => (view.tarotsToDraw >= 5 ? 3 : 0),
  'hexed-fool': (view, best) => {
    const [with_] = handsNow(view, [...view.hand, JOKERS[0]])
    return with_ ? with_.total - best + hexedAway(view, with_) : 0
  },
}
