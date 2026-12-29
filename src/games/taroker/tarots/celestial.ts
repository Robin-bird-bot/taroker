import { cardId, isJoker, RANKS } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { keyOf, lift, mark, type TableCard } from '../cards'
import { drawCards, dropCards, takeIn } from '../drawing'
import { valued } from '../hands'
import { swap } from '../rituals/onTheTable'
import { noteTarot, withPlayer, type PlayedHand, type TarokerState } from '../state'
import type { THEMED_TAROTS } from '../themes'
import { inDeck } from '../underSky'
import { roundScore, tableHands, type TarokerView } from '../view'
import type { TarotEffect } from './effect'
import { ask, changeHand, handOf } from './onHand'
import { needsDeck, needsFreshTurn, twoSuits } from './parts'

/* Celestial Tarots: they look into your deck. They leave Blind behind. */

const top = (state: TarokerState, seat: Seat, count: number) => state.players[seat].draw.slice(0, count)
/** Cards leave the draw pile. The rest stays in its order. */
const takeOut = (state: TarokerState, seat: Seat, cards: TableCard[]) => withPlayer(state, seat, ({ draw }) => ({ draw: draw.filter((card) => !cards.includes(card)) }))
/** Cards go from the draw pile straight to the discard pile. */
const throwAway = (state: TarokerState, seat: Seat, cards: TableCard[]) =>
  withPlayer(takeOut(state, seat, cards), seat, ({ discards }) => ({ discards: [...discards, ...cards] }))
const named = (cards: TableCard[], keys: string[]) => keys.map((key) => cards.find((card) => keyOf(card) === key)!)

/** How many cards Celestial Judgement draws. */
const JUDGED = 5
/** Whether a card belongs in a hand on the table: at the end of a straight, in the suit of a flush, or of a rank it has. */
export function belongs(card: TableCard, { hand, cards, faceDown }: Pick<PlayedHand, 'hand' | 'cards' | 'faceDown'>): boolean {
  if (faceDown || cards.length === 0) return false
  if (isJoker(card)) return true
  const ranks = cards.map(({ card: each, as }) => (isJoker(each) ? as?.rank : each.rank))
  const inSuit = cards.every(({ card: each }) => isJoker(each) || each.suit === card.suit)
  // They lie from high to low. An Ace goes on after a King and before a 2.
  const [high, low] = [ranks[0], ranks.at(-1)]
  const [above, below] = [high && high !== 'A' && (high === 'K' ? 'A' : RANKS[RANKS.indexOf(high) + 1]), low && low !== 'A' && RANKS[RANKS.indexOf(low) - 1]]
  const isAtEdge = card.rank === above || card.rank === below
  if (hand === 'straight') return isAtEdge
  if (hand === 'flush') return inSuit
  if (hand === 'straight-flush' || hand === 'royal-flush') return isAtEdge && inSuit
  return ranks.includes(card.rank)
}
const isAbove = (card: TableCard, { hand, cards: [first] }: PlayedHand) =>
  hand.includes('straight') && !isJoker(card) && !isJoker(first.card) && (card.rank === 'A' ? first.card.rank === 'K' : RANKS.indexOf(card.rank) === RANKS.indexOf(first.card.rank) + 1)
/** Puts a card into whichever of a player's hands gains most from it. Null when it fits none. */
function add(state: TarokerState, seat: Seat, card: TableCard): TarokerState | null {
  const worth = (now: TarokerState) => roundScore(tableHands(now.players[seat], now))
  const ways = state.players[seat].played
    .filter((hand) => belongs(card, hand))
    .map(({ id }) => changeHand(state, { seat, id }, (hand) => ({ cards: isAbove(card, hand) ? [valued(card), ...hand.cards] : [...hand.cards, valued(card)] })))
  return ways.length > 0 ? ways.reduce((best, way) => (worth(way) > worth(best) ? way : best)) : null
}

const stands = (card: TableCard) => (each: PlayedHand['cards'][number]) =>
  isJoker(each.card) && each.card.veil !== undefined && !isJoker(card) &&
  (each.as?.rank ?? each.as?.suit) !== undefined && (each.as?.rank ?? card.rank) === card.rank && (each.as?.suit ?? card.suit) === card.suit

export const CELESTIAL: Record<(typeof THEMED_TAROTS)['celestial'][number], TarotEffect> = {
  'celestial-justice': {
    play: 'on-or-with',
    card: twoSuits('swords', 'wands'),
    lands(state, at) {
      const cards = top(state, at.by, handOf(state, at.on)!.cards.length)
      return ask(state, at, 'deck', cards.map(keyOf), [0, cards.length])
    },
    picked: (state, { seat }, picks) => noteTarot(throwAway(state, seat, named(state.players[seat].draw, picks)), seat, 'celestial-justice', picks.length),
  },
  'celestial-magician': {
    play: 'alone',
    problem: needsDeck,
    use(state, seat, _, held) {
      const cards = top(state, seat, 6)
      const count = Math.min(3, cards.length)
      return ask(state, { by: seat, held }, 'deck', cards.map(keyOf), [count, count])
    },
    picked: (state, { seat }, picks) => noteTarot(throwAway(state, seat, named(state.players[seat].draw, picks)), seat, 'celestial-magician', picks.length),
  },
  'celestial-hermit': {
    play: 'alone',
    problem: (view) => needsFreshTurn(view) ?? needsDeck(view),
    use(state, seat) {
      const next = withPlayer(state, seat, ({ hand, handsLeft }) => ({ aside: hand, hand: [], handsLeft: handsLeft - 1 }))
      return drawCards({ ...next, soFar: { ...next.soFar, trance: true, chain: [] } }, seat, 10)
    },
  },
  'celestial-moon': {
    play: 'alone',
    problem: needsDeck,
    use(state, seat, _, held) {
      const { draw } = state.players[seat]
      const last = draw.findIndex((card) => !isJoker(card) && (card.suit === 'wands' || card.suit === 'swords'))
      const cards = (last < 0 ? draw : draw.slice(0, last + 1)).map((card) => mark(card, { shone: (card.marks?.shone ?? 0) + 1 }))
      const shone = withPlayer(state, seat, () => ({ draw: [...cards, ...draw.slice(cards.length)] }))
      return ask(shone, { by: seat, held }, 'deck', cards.map(keyOf), [0, cards.length], { step: 'throw' })
    },
    picked(state, { seat, held, step, options }, picks) {
      if (step === 'order') return noteTarot(withPlayer(state, seat, ({ draw }) => ({ draw: [...named(draw, picks), ...draw.slice(picks.length)] })), seat, 'celestial-moon', 0)
      const left = options.filter((key) => !picks.includes(key))
      const thrown = throwAway(state, seat, named(state.players[seat].draw, picks))
      const next = picks.length > 0 || left.length < 2 ? noteTarot(thrown, seat, 'celestial-moon', picks.length) : thrown
      return left.length < 2 ? next : ask(next, { by: seat, held }, 'deck', left, [left.length, left.length], { isOrder: true, step: 'order' })
    },
  },
  'celestial-star': {
    play: 'alone',
    problem: (view) => (view.players[view.you].cardsInHand === 0 ? 'You have no cards to trade.' : needsDeck(view)),
    use(state, seat, _, held) {
      const { hand, draw } = state.players[seat]
      return ask(state, { by: seat, held }, 'hand', hand.map(keyOf), [1, draw.length], { step: 'trade' })
    },
    shows: (state, { seat, step, memo, options }) => (step === 'keep' ? top(state, seat, memo.length) : state.players[seat].hand.filter((card) => options.includes(keyOf(card)) && !card.marks?.blind)),
    picked(state, { seat, held, step, memo }, picks) {
      if (step === 'trade') return ask(state, { by: seat, held }, 'offer', ['new', 'old'], [1, 1], { step: 'keep', memo: picks })
      const cards = top(state, seat, memo.length)
      const isKept = picks[0] === 'new'
      const next = isKept ? takeIn(dropCards(takeOut(state, seat, cards), seat, memo), seat, cards) : throwAway(state, seat, cards)
      return noteTarot(next, seat, 'celestial-star', isKept ? cards.length : 0)
    },
  },
  'celestial-empress': {
    play: 'alone',
    problem: ({ soFar }) => (soFar.empress ? 'She is with you already.' : null),
    use: (state) => ({ ...state, soFar: { ...state.soFar, empress: true } }),
  },
  'celestial-judgement': {
    play: 'alone',
    problem: (view) => (view.players[view.you].played.some(({ faceDown, cards }) => !faceDown && cards.length > 0) ? needsDeck(view) : 'You have no hand on the table.'),
    use(state, seat, _, held) {
      const cards = top(state, seat, JUDGED)
      const fits = cards.filter((card) => state.players[seat].played.some((hand) => belongs(card, hand)))
      return fits.length === 0
        ? noteTarot(throwAway(state, seat, cards), seat, 'celestial-judgement', 0, { own: { cards } })
        : ask(state, { by: seat, held }, 'deck', fits.map(keyOf), [0, fits.length])
    },
    shows: (state, { seat }) => top(state, seat, JUDGED),
    picked(state, { seat }, picks) {
      const cards = top(state, seat, JUDGED)
      const picked = cards.filter((card) => picks.includes(keyOf(card)))
      let next = throwAway(takeOut(state, seat, picked), seat, cards.filter((card) => !picked.includes(card)))
      let count = 0
      for (const card of picked) {
        // Of two cards for the same place, the second does not fit any more. It goes with the rest.
        const added = add(next, seat, card)
        next = added ?? withPlayer(next, seat, ({ discards }) => ({ discards: [...discards, card] }))
        if (added) count++
      }
      return noteTarot(next, seat, 'celestial-judgement', count)
    },
  },
  'celestial-fool': {
    play: 'alone',
    problem: needsDeck,
    use(state, seat) {
      const cards = top(state, seat, 2)
      const first = state.log.length * 10
      // A Joker acts as one already, so there is nothing to hide.
      const hidden = cards.map((card, i): TableCard => (isJoker(card) ? card : { joker: i === 0 ? 1 : 2, veil: first + i }))
      const real = Object.fromEntries(cards.flatMap((card, i) => (isJoker(card) ? [] : [[first + i, card.was ?? cardId(card)]])))
      return takeIn({ ...takeOut(state, seat, cards), veiled: { ...state.veiled, ...real } }, seat, hidden)
    },
    options: (view: TarokerView) =>
      view.hand.flatMap((card) =>
        view.players[view.you].played.flatMap((hand, index) => hand.cards.flatMap((each, i) => (stands(card)(each) ? [{ cards: [keyOf(card)], on: { seat: view.you, hand: index, card: i } }] : []))),
      ),
    power(state, seat, { cards: [key], on }) {
      const [next, took] = swap(state, seat, key, { ...on!, card: on!.card! })
      const real = inDeck(state, lift(took, state.veiled[took.veil!]))
      return noteTarot(takeIn(next, seat, [real]), seat, 'celestial-fool', 1, { own: { cards: [real] } })
    },
  },
}
