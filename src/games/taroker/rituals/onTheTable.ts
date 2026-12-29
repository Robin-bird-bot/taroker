import { isJoker, type Rank, type SuitedCard } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { handOver, keyOf, type TableCard } from '../cards'
import { valued, type ScoredCard } from '../hands'
import { isCopy, withPlayer, type Attached, type PlayedHand, type Spot, type TarokerState } from '../state'
import type { TarokerView } from '../view'
import type { PowerUse } from './effect'

/*
 * Card powers that change hands on the table. A changed hand keeps its type and its bonus: only the values of its
 * cards are counted again. Nobody can reach into a hand that lies face down, but its own player can.
 */

type CardSpot = Spot & { card: number }

const isReal = (card: TableCard): card is TableCard & SuitedCard => !isJoker(card)
/** Every card on the table that `fits`, in the hands you can see of these players. */
function spots(view: TarokerView, seats: Seat[], fits: (each: ScoredCard) => boolean): CardSpot[] {
  return seats.flatMap((seat) =>
    view.players[seat].played.flatMap((hand, index) => hand.cards.flatMap((each, card) => (fits(each) ? [{ seat, hand: index, card }] : []))),
  )
}
const rivals = ({ inRound, you }: TarokerView) => inRound.filter((seat) => seat !== you)

const changeHand = (state: TarokerState, { seat, hand }: Spot, change: (old: PlayedHand) => Partial<PlayedHand>) =>
  withPlayer(state, seat, ({ played }) => ({ played: played.map((old, i) => (i === hand ? { ...old, ...change(old) } : old)) }))
const loseCard = (state: TarokerState, seat: Seat, key: string) => withPlayer(state, seat, ({ hand }) => ({ hand: hand.filter((card) => keyOf(card) !== key) }))

/** Tome of Transport: a card of the rank for a number or face card in one of your hands. */
export const swaps = (view: TarokerView, ranks: Rank[]): PowerUse[] =>
  view.hand.filter(isReal).filter((card) => ranks.includes(card.rank)).flatMap((card) =>
    spots(view, [view.you], ({ card: old }) => isReal(old) && old.rank !== 'A' && old.rank !== card.rank).map((on) => ({ cards: [keyOf(card)], on })),
  )
/** Sigil of Thieves: your own card for a rival's Joker, if it is what the Joker stands for. */
export const thefts = (view: TarokerView): PowerUse[] =>
  view.hand.filter(isReal).flatMap((card) =>
    spots(view, rivals(view), ({ card: old, as }) => isJoker(old) && !old.stand && as?.rank === card.rank && (as.suit === undefined || as.suit === card.suit)).map((on) => ({ cards: [keyOf(card)], on })),
  )
/** Puts a card from the hand in the place of one on the table. Gives back the card that came off, and the one that went on. */
export function swap(state: TarokerState, seat: Seat, key: string, on: CardSpot): [TarokerState, took: TableCard, put: TableCard] {
  const card = state.players[seat].hand.find((held) => keyOf(held) === key)!
  const took = handOver(state.players[on.seat].played[on.hand].cards[on.card].card, on.seat, seat)
  const put = handOver(card, seat, on.seat)
  const next = changeHand(loseCard(state, seat, key), on, ({ cards }) => ({ cards: cards.map((each, i) => (i === on.card ? valued(put) : each)) }))
  return [next, took, put]
}

/** Tome of Attraction: a rival's card of the rank, to one of your hands that has the rank too. */
export function pulls(view: TarokerView, ranks: Rank[]): PowerUse[] {
  const fits = ({ card }: ScoredCard) => isReal(card) && ranks.includes(card.rank)
  const mine = view.players[view.you].played.flatMap((hand, i) => (!hand.faceDown && hand.cards.some(fits) ? [i] : []))
  return spots(view, rivals(view), fits).flatMap((on) => mine.map((to) => ({ cards: [], on, to })))
}
export function pull(state: TarokerState, seat: Seat, on: CardSpot, to: number): [TarokerState, took: TableCard] {
  const old = state.players[on.seat].played[on.hand].cards[on.card].card
  const card = handOver(old, on.seat, seat)
  const taken = changeHand(state, on, ({ cards }) => ({ cards: cards.filter((_, i) => i !== on.card) }))
  // It goes beside the cards of its own rank.
  const next = changeHand(taken, { seat, hand: to }, ({ cards }) => {
    const last = cards.findLastIndex(({ card: other }) => isReal(other) && isReal(old) && other.rank === old.rank)
    return { cards: [...cards.slice(0, last + 1), valued(card), ...cards.slice(last + 1)] }
  })
  return [next, card]
}

/** Sigil of Sacrifice: a King for a Tarot on a rival's hand, a Joker for one on your own. */
export function offerings(view: TarokerView): PowerUse[] {
  const tarotsOf = (seats: Seat[]): Spot[] =>
    seats.flatMap((seat) => view.players[seat].played.flatMap((hand, index) => hand.tarots.map((_, tarot) => ({ seat, hand: index, tarot }))))
  return view.hand.flatMap((card) => {
    const targets = isJoker(card) ? tarotsOf([view.you]) : card.rank === 'K' ? tarotsOf(rivals(view)) : []
    return targets.map((on) => ({ cards: [keyOf(card)], on }))
  })
}
/**
 * Tarots leave a hand. They count as used, and what lay under them is discarded. Copies are simply gone. One that took
 * the place of a card leaves nothing there.
 */
export function throwOff(state: TarokerState, on: Spot, goes: (tarot: Attached, index: number) => boolean): TarokerState {
  const gone = state.players[on.seat].played[on.hand].tarots.filter(goes)
  let next = changeHand(state, on, ({ tarots, cards }) => ({
    tarots: tarots.filter((tarot) => !gone.includes(tarot)),
    cards: cards.filter(({ card }) => !card.stand || !gone.some(({ pick }) => pick === keyOf(card))),
  }))
  for (const { held, by, cards } of gone) {
    next = withPlayer(next, by, (player) => ({ usedTarots: isCopy(held) ? player.usedTarots : [...player.usedTarots, held], discards: [...player.discards, ...cards] }))
  }
  return next
}
