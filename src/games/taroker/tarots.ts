import { isJoker, type Rank } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { handOver, isNumber, keyOf, type CardFacts, type TableCard } from './cards'
import type { Working } from './scoring'
import { withPlayer, type Pending, type TarokerState, type TarotId } from './state'
import type { TarokerView } from './view'

/** The picked cards, or the picked rank. */
export interface Answer {
  cards?: string[]
  rank?: Rank
}
/** What came of an answer: the new state and what to write in the log, or why it is not allowed. */
type Answered = { state: TarokerState; cards: number; rank?: Rank; at?: Seat } | string

export interface TarotEffect {
  /**
   * How it may be played.
   * - `alone`: by itself, before playing a hand or discarding
   * - `on`: on any hand on the table
   * - `on-or-with`: on any hand on the table, or as part of the hand being played
   * - `player`: at a rival
   */
  play: 'alone' | 'on' | 'on-or-with' | 'player'
  /** Only goes on a High Card. */
  highCardOnly?: true
  /** Needs one or more face cards from your hand, which burn with it. */
  burnsFaces?: true

  /** What each card in the hand gains or loses. */
  card?: (card: CardFacts, working: Working) => number
  /** Doubles each card, after everything else has changed it. */
  doubles?: true
  /** What the whole hand gains or loses. */
  hand?: (cards: CardFacts[], working: Working) => number
  /** Throws every other Tarot off the hand. */
  clears?: true
  /** Its effect is on this player's other hands. */
  reaches?: true

  /** Why it cannot be played by itself right now, if it cannot. */
  problem?: (view: TarokerView) => string | null
  /** What happens when it is played by itself, or at `target`. */
  use?: (state: TarokerState, seat: Seat, target: Seat) => TarokerState
  /** What happens once its choice is answered. */
  answer?: (state: TarokerState, pending: Pending, answer: Answer) => Answered
  /** Playing it uses the turn. */
  endsTurn?: true
}

const suit = (wanted: CardFacts['suit']): TarotEffect => ({ play: 'on-or-with', card: (card) => (card.suit === wanted ? 3 : 0) })
const draws = (count: number) => (state: TarokerState, seat: Seat) =>
  withPlayer(state, seat, ({ hand, draw }) => ({ hand: [...hand, ...draw.slice(0, count)], draw: draw.slice(count) }))

/** Asks about the top cards of a draw pile. Fewer than `count` are shown when the pile is nearly empty. */
const lookAt = (tarot: TarotId, count: number, pick: 'keep-one' | 'discard-any') => (state: TarokerState, seat: Seat, from: Seat): TarokerState => ({
  ...state,
  pending: { type: 'cards', tarot, seat, from, count: Math.min(count, state.players[from].draw.length), pick },
})
/** Sorts the shown cards into picked and not picked. Null if something else was picked. */
function split(state: TarokerState, pending: Pending, keys: string[] = []) {
  if (pending.type !== 'cards') return null
  const { draw } = state.players[pending.from]
  const shown = draw.slice(0, pending.count)
  const picked = shown.filter((card) => keys.includes(keyOf(card)))
  if (picked.length !== keys.length) return null
  return { picked, others: shown.filter((card) => !picked.includes(card)), below: draw.slice(pending.count) }
}
/** Discards the picked cards and puts the rest back in the same order. */
function discardPicked(state: TarokerState, pending: Pending, { cards }: Answer): Answered {
  const sorted = split(state, pending, cards)
  if (!sorted || pending.type !== 'cards') return 'Pick from the cards you were shown.'
  const next = withPlayer(state, pending.from, (player) => ({
    draw: [...sorted.others, ...sorted.below],
    discards: [...player.discards, ...sorted.picked],
  }))
  return { state: next, cards: sorted.picked.length, ...(pending.from !== pending.seat && { at: pending.from }) }
}

const hasRank = (rank: Rank) => (card: TableCard) => !isJoker(card) && card.rank === rank
const holdsRank = (state: TarokerState, seat: Seat, rank: Rank) => state.players[seat].hand.some(hasRank(rank))
const needsRank = (view: TarokerView) => (view.hand.every(isJoker) ? 'You hold no card with a rank.' : null)
const needsDeck = (view: TarokerView) => (view.players[view.you].cardsToDraw === 0 ? 'Your draw pile is empty.' : null)

/** Everything each Tarot does at 1 star. */
export const TAROTS: Record<TarotId, TarotEffect> = {
  fool: {
    play: 'alone',
    use(state, seat) {
      const [color, seed] = randomBelow(2, state.seed)
      const joker: TableCard = { joker: color === 0 ? 1 : 2, extra: state.log.length }
      return withPlayer({ ...state, seed }, seat, ({ hand }) => ({ hand: [...hand, joker] }))
    },
  },
  magician: {
    play: 'alone',
    problem: needsDeck,
    use: lookAt('magician', 4, 'keep-one'),
    answer(state, pending, { cards }) {
      const sorted = split(state, pending, cards)
      if (!sorted || sorted.picked.length !== 1) return 'Keep one of the cards you were shown.'
      const next = withPlayer(state, pending.seat, (player) => ({
        hand: [...player.hand, ...sorted.picked],
        draw: sorted.below,
        discards: [...player.discards, ...sorted.others],
      }))
      return { state: next, cards: sorted.others.length }
    },
  },
  'high-priestess': {
    play: 'alone',
    problem: needsDeck,
    use: lookAt('high-priestess', 3, 'discard-any'),
    answer: discardPicked,
  },
  empress: { play: 'on-or-with', card: (card) => (card.rank === 'Q' ? 3 : isNumber(card) ? -2 : 0) },
  emperor: { play: 'on-or-with', card: (card) => (card.rank === 'K' ? 3 : isNumber(card) ? -3 : 0) },
  hierophant: suit('swords'),
  lovers: suit('pentagrams'),
  chariot: suit('cups'),
  strength: { play: 'on-or-with', clears: true, card: () => 2 },
  hermit: { play: 'on-or-with', highCardOnly: true, doubles: true },
  'wheel-of-fortune': {
    play: 'alone',
    endsTurn: true,
    use: (state, seat) => withPlayer(state, seat, ({ extraDraws }) => ({ extraDraws: extraDraws + 3 })),
  },
  justice: {
    play: 'alone',
    problem: needsRank,
    use: (state, seat) => ({ ...state, pending: { type: 'rank', tarot: 'justice', seat } }),
    answer(state, { seat }, { rank }) {
      if (!rank || !holdsRank(state, seat, rank)) return 'Pick a rank from your hand.'
      const givers = state.inRound.filter((other) => other !== seat)
      const given = givers.flatMap((other) => state.players[other].hand.filter(hasRank(rank)).map((card) => handOver(card, other, seat)))
      const players = state.players.map((player, other) => {
        if (other === seat) return { ...player, hand: [...player.hand, ...given] }
        return givers.includes(other) ? { ...player, hand: player.hand.filter((card) => !hasRank(rank)(card)) } : player
      })
      return { state: { ...state, players }, cards: given.length, rank }
    },
  },
  'hanged-man': {
    play: 'player',
    use: lookAt('hanged-man', 5, 'discard-any'),
    answer: discardPicked,
  },
  death: {
    play: 'alone',
    use: (state, seat) => withPlayer(state, seat, ({ discardsLeft }) => ({ discardsLeft: discardsLeft + 1 })),
  },
  temperance: {
    play: 'alone',
    problem: (view) => (view.tarotsToDraw === 0 ? 'Your Tarot deck is empty.' : null),
    use: (state, seat) =>
      withPlayer(state, seat, ({ tarots, tarotDeck }) => ({ tarots: [...tarots, ...tarotDeck.slice(0, 2)], tarotDeck: tarotDeck.slice(2) })),
  },
  devil: { play: 'on', burnsFaces: true, hand: (_, { burned = 0 }) => -5 * burned },
  tower: { play: 'alone', problem: needsDeck, use: draws(2) },
  star: suit('wands'),
  moon: { play: 'on', hand: (cards) => -2 * new Set(cards.flatMap((card) => card.suit ?? [])).size },
  sun: {
    play: 'alone',
    problem: needsRank,
    use: (state, seat) => ({ ...state, pending: { type: 'rank', tarot: 'sun', seat } }),
    answer(state, { seat }, { rank }) {
      if (!rank || !holdsRank(state, seat, rank)) return 'Pick a rank from your hand.'
      const gone = hasRank(rank)
      let cards = 0
      const players = state.players.map((player, other) => {
        if (!state.inRound.includes(other)) return player
        const lost = player.hand.filter(gone)
        cards += lost.length
        return { ...player, hand: player.hand.filter((card) => !gone(card)), discards: [...player.discards, ...lost] }
      })
      return { state: { ...state, players }, cards, rank }
    },
  },
  judgement: { play: 'on', hand: () => -6 },
  world: { play: 'on-or-with', highCardOnly: true, reaches: true, card: (card, { rank }) => (rank && card.rank === rank ? 5 : 0) },
}
