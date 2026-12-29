import type { Seat } from '../../../engine/turns'
import { randomBelow } from '../../../engine/random'
import { isJoker } from '../../../engine/cards'
import { keyOf, open, type TableCard } from '../cards'
import { settle } from '../drawing'
import { valued, type ScoredCard } from '../hands'
import { throwOff } from '../rituals/onTheTable'
import { withPlayer, type Attached, type HandRef, type HeldTarot, type PickOf, type PlayedHand, type TarokerState, type TarotPick, tarotOf } from '../state'
import type { Landed } from './effect'

/* What the themed Tarots have in common: asking something, and changing hands on the table. */

/** Asks the player of a Tarot to pick from a list. With too little to pick from, nothing is asked. */
export const ask = (
  state: TarokerState,
  { by, held, on }: { by: Seat; held: HeldTarot; on?: HandRef },
  of: PickOf,
  options: string[],
  [min, max]: [number, number] = [1, 1],
  more: Partial<Pick<TarotPick, 'step' | 'memo' | 'isOrder'>> = {},
): TarokerState =>
  options.length < Math.max(min, 1)
    ? state
    : { ...state, pending: { type: 'pick', tarot: tarotOf(held), held, seat: by, of, options, min, max: Math.min(max, options.length), memo: [], ...(on && { on }), ...more } }
/** Where the Tarot of a question lies. */
export const landedOf = ({ seat, held, on }: TarotPick): Landed => ({ by: seat, held, on: on! })

export const indexOf = (state: TarokerState, { seat, id }: HandRef) => state.players[seat].played.findIndex((hand) => hand.id === id)
export const handOf = (state: TarokerState, { seat, id }: HandRef): PlayedHand | undefined => state.players[seat].played.find((hand) => hand.id === id)
export const changeHand = (state: TarokerState, { seat, id }: HandRef, change: (hand: PlayedHand) => Partial<PlayedHand>): TarokerState =>
  withPlayer(state, seat, ({ played }) => ({ played: played.map((hand) => (hand.id === id ? { ...hand, ...change(hand) } : hand)) }))
const isAt = ({ by, held }: Landed) => (tarot: Attached) => tarot.held === held && tarot.by === by
/** Where a Tarot lies now. Hands can be joined or leave the table. */
export function find(state: TarokerState, at: Landed): Landed | null {
  const hand = state.players[at.on.seat].played.find(({ tarots }) => tarots.some(isAt(at)))
  return hand ? { ...at, on: { seat: at.on.seat, id: hand.id } } : null
}
/** Changes the Tarot itself, wherever it lies. */
export function changeTarot(state: TarokerState, at: Landed, change: (tarot: Attached) => Partial<Attached>): TarokerState {
  const now = find(state, at)
  return now ? changeHand(state, now.on, ({ tarots }) => ({ tarots: tarots.map((tarot) => (isAt(at)(tarot) ? { ...tarot, ...change(tarot) } : tarot)) })) : state
}
/** What a Tarot does to the whole hand is settled now. */
export const settlePoints = (state: TarokerState, at: Landed, points: number) => changeTarot(state, at, () => ({ points }))
/** Cards from the hand of its player go under the Tarot. */
export function putUnder(state: TarokerState, at: Landed, keys: string[]): [TarokerState, TableCard[]] {
  const isPicked = (card: TableCard) => keys.includes(keyOf(card))
  const cards = state.players[at.by].hand.filter(isPicked).map(open)
  const next = withPlayer(state, at.by, ({ hand }) => ({ hand: hand.filter((card) => !isPicked(card)) }))
  return [changeTarot(next, at, (tarot) => ({ cards: [...tarot.cards, ...cards] })), cards]
}

/** Cards leave the hands of these players for their discard piles. Gives back how many. */
export function rob(state: TarokerState, seats: Seat[], fits: (card: TableCard) => boolean): [TarokerState, number] {
  let count = 0
  for (const seat of seats) {
    const lost = state.players[seat].hand.filter(fits)
    count += lost.length
    state = withPlayer(state, seat, ({ hand, discards }) => ({ hand: hand.filter((card) => !lost.includes(card)), discards: [...discards, ...lost.map(open)] }))
  }
  return [state, count]
}
/** Cards leave the hands these players have on the table. Nobody can reach into one that lies face down. */
export function purge(state: TarokerState, seats: Seat[], fits: (each: ScoredCard) => boolean): [TarokerState, number] {
  let count = 0
  for (const seat of seats) {
    for (const { id, faceDown, cards } of state.players[seat].played) {
      const lost = faceDown ? [] : cards.filter(fits)
      if (lost.length === 0) continue
      count += lost.length
      state = changeHand(state, { seat, id }, () => ({ cards: cards.filter((each) => !lost.includes(each)) }))
      state = withPlayer(state, seat, ({ discards }) => ({ discards: [...discards, ...lost.map(({ card }) => card).filter((card) => !card.stand)] }))
    }
  }
  return [state, count]
}
/** A hand leaves the table for the discard pile, and its player gets a turn to play one back. */
export function giveUp(state: TarokerState, on: HandRef): TarokerState {
  const next = throwOff(state, { seat: on.seat, hand: indexOf(state, on) }, () => true)
  const cards = handOf(next, on)!.cards.map(({ card }) => card)
  return withPlayer(next, on.seat, ({ played, discards, handsLeft }) => ({
    played: played.filter(({ id }) => id !== on.id),
    discards: [...discards, ...cards],
    handsLeft: handsLeft + 1,
  }))
}
/** Trades cards of a hand on the table for cards its own player holds, the first for the first. The kind of hand stays. */
export function trade(state: TarokerState, on: HandRef, lying: string[], held: string[]): TarokerState {
  const { hand } = state.players[on.seat]
  const came = held.map((key) => open(hand.find((card) => keyOf(card) === key)!))
  const went = lying.map((key) => handOf(state, on)!.cards.find(({ card }) => keyOf(card) === key)!.card)
  const next = changeHand(state, on, ({ cards }) => ({ cards: cards.map((each) => (went.includes(each.card) ? valued(came[went.indexOf(each.card)]) : each)) }))
  return settle(withPlayer(next, on.seat, () => ({ hand: [...hand.filter((card) => !held.includes(keyOf(card))), ...went] })), on.seat)
}

export function oneOf<T>(list: readonly T[], seed: number): [T, number] {
  const [at, next] = randomBelow(list.length, seed)
  return [list[at], next]
}
/** The suits in some cards. A Joker has none. */
export const suitsIn = (cards: readonly TableCard[]) => [...new Set(cards.flatMap((card) => (isJoker(card) ? [] : [card.suit])))]
export const rivalsOf = ({ inRound }: Pick<TarokerState, 'inRound'>, seat: Seat) => inRound.filter((other) => other !== seat)
