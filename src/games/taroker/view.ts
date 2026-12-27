import { isJoker, RANKS, type Rank } from '../../engine/cards'
import type { Seat } from '../../engine/turns'
import { isFace, keyOf, type TableCard } from './cards'
import { constellation, type ConstellationId } from './constellations'
import { score, type Working } from './scoring'
import {
  DISCARDS_PER_ROUND,
  HAND_SIZE,
  HANDS_PER_ROUND,
  WINS_NEEDED,
  type LogEntry,
  type Pending,
  type PlayedHand,
  type Player,
  type TableHand,
  type TarokerState,
  type TarotId,
} from './state'
import { TAROTS } from './tarots'

/** The Tarots at work on one of a player's hands, oldest first. The World on another of their hands reaches it too. */
export function worksOn(played: readonly PlayedHand[], index: number): Working[] {
  const own = played[index].tarots.map(({ tarot, cards, at }) => ({ at, tarot, ...(cards.length > 0 && { burned: cards.length }) }))
  const reached = played.flatMap((hand, i) => {
    const card = hand.cards[0].card
    if (i === index || isJoker(card)) return []
    return hand.tarots.filter(({ tarot }) => TAROTS[tarot].reaches).map(({ tarot, at }) => ({ at, tarot, rank: card.rank }))
  })
  return [...own, ...reached].sort((a, b) => a.at - b.at).map(({ at: _, ...working }) => working)
}

/** A player's hands on the table, with their scores as they are now. */
export const tableHands = ({ played, handsLeft }: Pick<Player, 'played' | 'handsLeft'>, sky: ConstellationId): TableHand[] =>
  played.map((hand, i) => ({
    ...score(hand, { constellation: sky, isLast: handsLeft === 0 && i === played.length - 1, tarots: worksOn(played, i) }),
    tarots: hand.tarots,
  }))

export const roundScore = (hands: readonly TableHand[]) => hands.reduce((sum, hand) => sum + hand.total, 0)

export interface PublicPlayer {
  name: string
  wins: number
  constellations: ConstellationId[]
  score: number
  played: TableHand[]
  handsLeft: number
  discardsLeft: number
  /** How many cards they hold. Which ones stays hidden. */
  cardsInHand: number
  /** How many cards they have left to draw. Never which ones, or their order. */
  cardsToDraw: number
  tarotsInHand: number
}
export type PublicLogEntry =
  | Exclude<LogEntry, { type: 'discard' }>
  | { type: 'discard'; round: number; seat: Seat; count: number }

/** A choice, as one player sees it. Only the one who must answer sees the cards. */
export type PublicPending =
  | { type: 'cards'; tarot: TarotId; seat: Seat; from: Seat; cards: TableCard[]; pick: 'keep-one' | 'discard-any' }
  | { type: 'rank'; tarot: TarotId; seat: Seat; ranks: Rank[] }

/** What one player can see. */
export interface TarokerView {
  you: Seat
  hand: TableCard[]
  /** Your own Tarots. Others only see how many. */
  tarots: TarotId[]
  /** How many are left in your Tarot deck. */
  tarotsToDraw: number
  /** Your own discard pile, newest last. Nobody else sees it. */
  discards: TableCard[]
  players: PublicPlayer[]
  dealer: Seat
  round: number
  tiebreak: number
  inRound: Seat[]
  phase: TarokerState['phase']
  turn: Seat
  pending: PublicPending | null
  constellation: ConstellationId
  /** How many cards you draw back up to, and how many turns a round has. The Constellation can change them. */
  handSize: number
  handsPerRound: number
  discardsPerRound: number
  winners: Seat[]
  champion: Seat | null
  /** True when the round just finished must be followed by a tiebreak. */
  tiebreakNext: boolean
  log: PublicLogEntry[]
}

/** The numbers this round is played with. */
export function roundLimits({ constellation: sky, tiebreak }: Pick<TarokerState, 'constellation' | 'tiebreak'>) {
  const { extraCards = 0, extraPlays = 0 } = constellation(sky)
  return {
    handSize: HAND_SIZE + extraCards,
    handsPerRound: (tiebreak > 0 ? 1 : HANDS_PER_ROUND) + extraPlays,
    discardsPerRound: tiebreak > 0 ? 0 : DISCARDS_PER_ROUND,
  }
}

/** Players who could still take the game: those with enough wins, or whoever tied the last tiebreak. */
export const stillTied = (state: Pick<TarokerState, 'players' | 'tiebreak' | 'winners'>): Seat[] =>
  state.tiebreak > 0 ? state.winners : state.players.flatMap((player, seat) => (player.wins >= WINS_NEEDED ? [seat] : []))

export const ranksHeld = (hand: readonly TableCard[]): Rank[] => RANKS.filter((rank) => hand.some((card) => !isJoker(card) && card.rank === rank))

function pendingFor(state: TarokerState, pending: Pending, seat: Seat): PublicPending {
  const mine = pending.seat === seat
  if (pending.type === 'rank') return { ...pending, ranks: mine ? ranksHeld(state.players[seat].hand) : [] }
  const { count, ...rest } = pending
  return { ...rest, cards: mine ? state.players[pending.from].draw.slice(0, count) : [] }
}

export function viewFor(state: TarokerState, seat: Seat): TarokerView {
  const { dealer, round, tiebreak, inRound, phase, turn, winners, champion, pending } = state
  const you = state.players[seat]
  return {
    you: seat,
    hand: you.hand,
    tarots: you.tarots,
    tarotsToDraw: you.tarotDeck.length,
    discards: you.discards,
    players: state.players.map((player) => {
      const played = tableHands(player, state.constellation)
      return {
        name: player.name,
        wins: player.wins,
        constellations: player.constellations,
        score: roundScore(played),
        played,
        handsLeft: player.handsLeft,
        discardsLeft: player.discardsLeft,
        cardsInHand: player.hand.length,
        cardsToDraw: player.draw.length,
        tarotsInHand: player.tarots.length,
      }
    }),
    dealer,
    round,
    tiebreak,
    inRound,
    phase,
    turn,
    pending: pending && pendingFor(state, pending, seat),
    constellation: state.constellation,
    ...roundLimits(state),
    winners,
    champion,
    tiebreakNext: phase === 'roundEnd' && stillTied(state).length > 1,
    // Discards are face down: others see how many, not which.
    log: state.log.map((entry) => (entry.type === 'discard' ? { type: 'discard', round: entry.round, seat: entry.seat, count: entry.cards.length } : entry)),
  }
}

/** Where a Tarot is aimed: a hand on the table or a player. `cards` are the face cards The Devil burns. */
export interface Aim {
  on?: { seat: Seat; hand: number }
  at?: Seat
  cards?: string[]
}

/** Why no Tarot at all can be played right now, or null when they can. */
export function noTarotsNow(view: TarokerView): string | null {
  if (view.phase !== 'playing') return 'The round is over.'
  if (view.turn !== view.you) return 'It is not your turn.'
  if (view.pending) return 'Finish your choice first.'
  if (constellation(view.constellation).noTarots) return 'No Tarots may be played this round.'
  return null
}

/** Why this Tarot cannot go on that hand or at that player, or null when it can. The Devil's cards are not looked at. */
export function cannotAim(view: TarokerView, tarot: TarotId, { on, at }: Aim): string | null {
  const effect = TAROTS[tarot]
  if (effect.play === 'player') {
    if (at === undefined || at === view.you || !view.inRound.includes(at)) return 'Pick a rival.'
    return view.players[at].cardsToDraw === 0 ? 'Their draw pile is empty.' : null
  }
  if (effect.play === 'alone') return 'That Tarot is played by itself.'
  const hand = on && view.players[on.seat]?.played[on.hand]
  if (!hand) return 'Pick a hand on the table.'
  return effect.highCardOnly && hand.hand !== 'high-card' ? 'That only goes on a High Card.' : null
}

/** Why a Tarot cannot be played like this, or null when it can. The rules, the table and the bots all ask here. */
export function tarotRefusal(view: TarokerView, tarot: TarotId, aim: Aim = {}): string | null {
  const never = noTarotsNow(view)
  if (never) return never
  if (!view.tarots.includes(tarot)) return 'You do not hold that Tarot.'
  const { play, problem, burnsFaces } = TAROTS[tarot]
  if (play === 'alone') return problem?.(view) ?? null
  if (burnsFaces) {
    const faces = view.hand.filter((card) => !isJoker(card) && isFace(card)).map(keyOf)
    const { cards = [] } = aim
    if (cards.length === 0 || new Set(cards).size !== cards.length || !cards.every((key) => faces.includes(key))) return 'Pick one or more face cards with it.'
  }
  return cannotAim(view, tarot, aim)
}
