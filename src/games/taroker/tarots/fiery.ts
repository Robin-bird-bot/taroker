import { isJoker, RANKS, type Rank, type Suit } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { handOver, isFace, keyOf, open, type TableCard } from '../cards'
import { refill, takeIn } from '../drawing'
import { placeOf, type HandId } from '../hands'
import { noteTarot, withPlayer, type HandRef, type PlayedHand, type TarokerState } from '../state'
import type { THEMED_TAROTS } from '../themes'
import type { Landed, TarotEffect } from './effect'
import { ask, changeHand, changeTarot, handOf, landedOf, oneOf, putUnder, rob, settlePoints } from './onHand'
import { needsDeck, twoSuits } from './parts'

/* Fiery Tarots: about scoring. They leave Burned behind. */

const STRAIGHTS: HandId[] = ['straight', 'straight-flush', 'royal-flush']
const isLoose = ({ suit }: { suit?: Suit }) => suit === 'cups' || suit === 'swords'
const looseCards = (cards: TableCard[]) => cards.filter((card) => !isJoker(card) && isLoose(card))
const faceKeys = (cards: TableCard[]) => cards.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)

/** Two hands become one, with both bonuses and all Tarots. It goes by the name of the better one. */
function join(state: TarokerState, on: HandRef, other: PlayedHand, isBetter: boolean): TarokerState {
  const partsOf = ({ parts, hand, size, empress }: PlayedHand) => parts ?? [{ hand, size, ...(empress && { empress }) }]
  const next = withPlayer(state, on.seat, ({ played }) => ({ played: played.filter(({ id }) => id !== other.id) }))
  return changeHand(next, on, (hand) => ({
    hand: isBetter ? other.hand : hand.hand,
    cards: [...hand.cards, ...other.cards],
    tarots: [...hand.tarots, ...other.tarots],
    size: hand.size + other.size,
    parts: [...partsOf(hand), ...partsOf(other)],
    ...((hand.hits || other.hits) && { hits: [...(hand.hits ?? []), ...(other.hits ?? [])] }),
  }))
}
function joinWith(state: TarokerState, { by, on }: Landed, id: string): TarokerState {
  const [mine, other] = [handOf(state, on)!, handOf(state, { seat: on.seat, id: Number(id) })!]
  const worth = ({ cards }: PlayedHand) => cards.reduce((sum, { points }) => sum + points, 0)
  const isBetter = placeOf(other.hand) < placeOf(mine.hand) || (other.hand === mine.hand && worth(other) > worth(mine))
  return noteTarot(join(state, on, other, isBetter), by, 'fiery-lovers', other.cards.length)
}
const joinable = (played: readonly PlayedHand[], id?: number) => played.filter((hand) => hand.id !== id && !hand.faceDown && hand.cards.length > 0)

/** Whoever sits beside a player in this round, on the left and then on the right. */
const neighbors = ({ inRound, players }: Pick<TarokerState, 'inRound' | 'players'>, seat: Seat): Seat[] => {
  const round = players.map((_, i) => (seat + i) % players.length).filter((other) => inRound.includes(other) && other !== seat)
  return [...new Set([round[0], round[round.length - 1]])]
}
/** Cards go to a neighbour, who loses as many others by chance. */
function pass(state: TarokerState, by: Seat, to: Seat, keys: string[]): TarokerState {
  const cards = state.players[by].hand.filter((card) => keys.includes(keyOf(card)))
  let { seed } = state
  const lost: TableCard[] = []
  for (let i = 0; i < cards.length && lost.length < state.players[to].hand.length; i++) {
    let card: TableCard
    ;[card, seed] = oneOf(state.players[to].hand.filter((each) => !lost.includes(each)), seed)
    lost.push(card)
  }
  let next = withPlayer({ ...state, seed }, by, ({ hand }) => ({ hand: hand.filter((card) => !cards.includes(card)) }))
  next = withPlayer(next, to, ({ hand, discards }) => ({ hand: hand.filter((card) => !lost.includes(card)), discards: [...discards, ...lost.map(open)] }))
  next = takeIn(next, to, cards.map((card) => handOver(card, by, to)))
  return refill(noteTarot(next, by, 'fiery-wheel', cards.length, { at: to }), by)
}

export const FIERY: Record<(typeof THEMED_TAROTS)['fiery'][number], TarotEffect> = {
  'fiery-justice': {
    play: 'on-or-with',
    card: twoSuits('pentagrams', 'wands'),
    hand: (_, __, { hand }) => (hand === 'high-card' || STRAIGHTS.includes(hand) ? 6 : 0),
  },
  'fiery-emperor': {
    play: 'on-or-with',
    card: (card, _, { faces }) => (isFace(card) && !faces.every(isFace) ? 3 : 0),
    hand: (faces) => (faces.length > 0 && faces.every(isFace) ? 10 : 0),
  },
  'fiery-devil': {
    play: 'on-or-with',
    fits: (_, { left }) => (faceKeys(left).length === 0 ? 'You need a face card in your hand to burn.' : null),
    lands(state, at) {
      const faces = faceKeys(state.players[at.by].hand.filter((card) => card.marks?.blind === undefined))
      return ask(state, at, 'hand', faces, [1, faces.length])
    },
    picked: (state, pending, picks) => noteTarot(putUnder(state, landedOf(pending), picks)[0], pending.seat, 'fiery-devil', picks.length),
    hand: (_, { burned = 0 }) => 4 * burned,
  },
  'fiery-chariot': {
    play: 'on-or-with',
    mine: true,
    lands(state, { held, on, isNew }) {
      const { hands, more = 0, pairs = [] } = state.soFar
      // It is about two hands of this turn: the one it is played with, or the last one so far, and the next.
      const first = isNew ? hands : Math.max(0, hands - 1)
      return { ...state, soFar: { ...state.soFar, more: more + 1, pairs: [...pairs, { held, on, first }] } }
    },
    pairs: (first, second) => 4 * first.filter((suit) => second.includes(suit)).length,
  },
  'fiery-sun': {
    play: 'on-or-with',
    lands: (state, at) => ask(state, at, 'ranks', [...RANKS]),
    picked(state, pending, picks) {
      const [rank] = picks as Rank[]
      const [next, count] = rob(state, state.inRound, (card) => !isJoker(card) && card.rank === rank)
      return settlePoints(noteTarot(next, pending.seat, 'fiery-sun', count, { rank, points: count }), landedOf(pending), count)
    },
  },
  'fiery-lovers': {
    play: 'on-or-with',
    mine: true,
    fits: ({ players, you }, { isNew }) => (joinable(players[you].played).length < (isNew ? 1 : 2) ? 'You need two hands on the table.' : null),
    card: ({ suit }) => (suit === undefined ? 0 : isLoose({ suit }) ? -3 : 3),
    lands(state, at) {
      const others = joinable(state.players[at.by].played, at.on.id).map(({ id }) => String(id))
      return others.length === 1 ? joinWith(state, at, others[0]) : ask(state, at, 'hands', others)
    },
    picked: (state, pending, [id]) => joinWith(state, landedOf(pending), id),
  },
  'fiery-wheel': {
    play: 'alone',
    problem: ({ hand }) => (looseCards(hand).length === 0 ? 'You hold no Cups or Swords.' : null),
    use(state, seat, _, held) {
      const keys = looseCards(state.players[seat].hand.filter((card) => card.marks?.blind === undefined)).map(keyOf)
      return ask(state, { by: seat, held }, 'hand', keys, [1, keys.length], { step: 'cards' })
    },
    picked(state, { seat, held, step, memo }, picks) {
      if (step === 'who') return pass(state, seat, Number(picks[0]), memo)
      const near = neighbors(state, seat)
      return near.length === 1 ? pass(state, seat, near[0], picks) : ask(state, { by: seat, held }, 'players', near.map(String), [1, 1], { step: 'who', memo: picks })
    },
  },
  'fiery-fool': {
    play: 'on-or-with',
    fits: (view) => needsDeck(view),
    lands(state, at) {
      const [top] = state.players[at.by].draw
      if (!top) return state
      const next = withPlayer(state, at.by, ({ draw }) => ({ draw: draw.slice(1) }))
      return noteTarot(changeTarot(next, at, () => ({ cards: [top] })), at.by, 'fiery-fool', 1)
    },
    card: (card, { cards = [] }) =>
      cards.reduce((sum, top) => sum + (isJoker(top) ? 0 : (card.rank === top.rank ? 6 : 0) + (card.suit === top.suit ? 3 : 0)), 0),
  },
}
