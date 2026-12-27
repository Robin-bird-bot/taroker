import { cardId, everyPlayingCard, type PlayingCard } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { drawTo, takeCards } from '../../engine/piles'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import { firstAble, leftOf, type Seat } from '../../engine/turns'
import { handsFrom, type HandId, type HandScore } from './hands'

export const HAND_SIZE = 7
export const HANDS_PER_ROUND = 3
export const DISCARDS_PER_ROUND = 2
export const WINS_NEEDED = 3
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 4

interface Player {
  name: string
  /** Rounds won. */
  wins: number
  hand: PlayingCard[]
  draw: PlayingCard[]
  /** Cards discarded this round, newest last. Cards played this round are in `played`. */
  discards: PlayingCard[]
  played: HandScore[]
  handsLeft: number
  /** Discard turns left. One turn discards any number of cards. */
  discardsLeft: number
}

type LogEntry =
  | { type: 'play'; round: number; seat: Seat; hand: HandScore }
  | { type: 'discard'; round: number; seat: Seat; cards: PlayingCard[] }
  | { type: 'roundEnd'; round: number; winners: Seat[] }

export interface TarokerState {
  seed: Seed
  players: Player[]
  dealer: Seat
  round: number
  /** 0 in a normal round. Counts up through the extra hands that settle a tied game. */
  tiebreak: number
  /** Who is in this round: everyone, or just the tied players in a tiebreak. */
  inRound: Seat[]
  phase: 'playing' | 'roundEnd' | 'gameOver'
  turn: Seat
  /** Who won the round that just ended. Everyone who tied. */
  winners: Seat[]
  champion: Seat | null
  /** Everything that has happened, in order. */
  log: LogEntry[]
}

export type TarokerAction =
  /** `as` is the hand to make of them, when Jokers allow more than one. Left out, it is the best. */
  | { type: 'play'; seat: Seat; cards: string[]; as?: HandId }
  | { type: 'discard'; seat: Seat; cards: string[] }
  | { type: 'nextRound' }

export function createGame(names: string[], seed: Seed): TarokerState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw new Error('Taroker needs 2 to 4 players')
  const [dealer, next] = randomBelow(names.length, seed)
  const players = names.map((name) => ({
    name,
    wins: 0,
    hand: [],
    draw: everyPlayingCard(),
    discards: [],
    played: [],
    handsLeft: 0,
    discardsLeft: 0,
  }))
  const everyone = names.map((_, seat) => seat)
  return deal({
    seed: next,
    players,
    dealer,
    round: 1,
    tiebreak: 0,
    inRound: everyone,
    phase: 'playing',
    turn: dealer,
    winners: [],
    champion: null,
    log: [],
  })
}

/** Everyone in the round shuffles all their cards and draws a fresh hand. The dealer goes first. */
function deal(state: TarokerState): TarokerState {
  let { seed } = state
  const extra = state.tiebreak > 0
  const players = state.players.map((player, seat) => {
    const all = [...player.draw, ...player.hand, ...player.discards, ...player.played.flatMap(({ cards }) => cards.map(({ card }) => card))]
    if (!state.inRound.includes(seat)) {
      return { ...player, draw: all, hand: [], discards: [], played: [], handsLeft: 0, discardsLeft: 0 }
    }
    let shuffled: PlayingCard[]
    ;[shuffled, seed] = shuffle(all, seed)
    const { hand, pile } = drawTo(HAND_SIZE, [], shuffled)
    return {
      ...player,
      hand,
      draw: pile,
      discards: [],
      played: [],
      handsLeft: extra ? 1 : HANDS_PER_ROUND,
      discardsLeft: extra ? 0 : DISCARDS_PER_ROUND,
    }
  })
  const turn = firstAble(state.dealer, players.length, (seat) => players[seat].handsLeft > 0)!
  return { ...state, seed, players, turn, phase: 'playing', winners: [] }
}

export const roundScore = (player: { played: HandScore[] }) => player.played.reduce((sum, hand) => sum + hand.total, 0)

function takeTurn(state: TarokerState, action: Extract<TarokerAction, { seat: Seat }>): Outcome<TarokerState> {
  if (state.phase !== 'playing') return refused('The round is over.')
  if (action.seat !== state.turn) return refused('It is not your turn.')
  const player = state.players[action.seat]
  const cards = takeCards(player.hand, action.cards, cardId)
  if (!cards) return refused('Those cards are not in your hand.')
  if (cards.taken.length === 0) return refused('Pick at least one card.')

  let after: Player
  let entry: LogEntry
  if (action.type === 'play') {
    const possible = handsFrom(cards.taken)
    if (possible.length === 0) return refused('That is not a hand.')
    const hand = action.as === undefined ? possible[0] : possible.find(({ hand }) => hand === action.as)
    if (!hand) return refused('Those cards cannot make that hand.')
    after = { ...player, handsLeft: player.handsLeft - 1, played: [...player.played, hand] }
    entry = { type: 'play', round: state.round, seat: action.seat, hand }
  } else {
    // The rules also let a player with no hand to play throw cards away in place of a hand.
    // That cannot happen yet: any single card is a High Card. Tarots may change this in phase 4.
    if (player.discardsLeft === 0) return refused('You have no discards left.')
    after = { ...player, discardsLeft: player.discardsLeft - 1, discards: [...player.discards, ...cards.taken] }
    entry = { type: 'discard', round: state.round, seat: action.seat, cards: cards.taken }
  }
  const { hand, pile } = drawTo(HAND_SIZE, cards.rest, player.draw)
  after = { ...after, hand, draw: pile }

  const players = state.players.map((other, seat) => (seat === action.seat ? after : other))
  const next = { ...state, players, log: [...state.log, entry] }
  const turn = firstAble(leftOf(action.seat, players.length), players.length, (seat) => players[seat].handsLeft > 0)
  return allowed(turn === null ? endRound(next) : { ...next, turn })
}

/** Everyone tied for the highest score wins the round. */
function endRound(state: TarokerState): TarokerState {
  const best = Math.max(...state.inRound.map((seat) => roundScore(state.players[seat])))
  const winners = state.inRound.filter((seat) => roundScore(state.players[seat]) === best)
  const extra = state.tiebreak > 0
  const players = state.players.map((player, seat) =>
    !extra && winners.includes(seat) ? { ...player, wins: player.wins + 1 } : player,
  )
  const ended = { ...state, players, winners, log: [...state.log, { type: 'roundEnd' as const, round: state.round, winners }] }
  const left = stillTied(ended)
  return left.length === 1 ? { ...ended, phase: 'gameOver', champion: left[0] } : { ...ended, phase: 'roundEnd' }
}

/** Players who could still take the game: those with enough wins, or whoever tied the last tiebreak. */
const stillTied = (state: Pick<TarokerState, 'players' | 'tiebreak' | 'winners'>): Seat[] =>
  state.tiebreak > 0
    ? state.winners
    : state.players.flatMap((player, seat) => (player.wins >= WINS_NEEDED ? [seat] : []))

function nextRound(state: TarokerState): Outcome<TarokerState> {
  if (state.phase === 'gameOver') return refused('The game is over.')
  if (state.phase !== 'roundEnd') return refused('This round is not finished.')
  const dealer = leftOf(state.dealer, state.players.length)
  const tied = stillTied(state)
  if (tied.length > 1) return allowed(deal({ ...state, dealer, tiebreak: state.tiebreak + 1, inRound: tied }))
  return allowed(deal({ ...state, dealer, round: state.round + 1 }))
}

export interface PublicPlayer {
  name: string
  wins: number
  score: number
  played: HandScore[]
  handsLeft: number
  discardsLeft: number
  /** How many cards they hold. Which ones stays hidden. */
  cardsInHand: number
}
export type PublicLogEntry =
  | Exclude<LogEntry, { type: 'discard' }>
  | { type: 'discard'; round: number; seat: Seat; count: number }

/** What one player can see. */
export interface TarokerView {
  you: Seat
  hand: PlayingCard[]
  /** How many cards you have left to draw. Never which ones, or their order. */
  cardsToDraw: number
  /** Your own discard pile, newest last. Nobody else sees it. */
  discards: PlayingCard[]
  players: PublicPlayer[]
  dealer: Seat
  round: number
  tiebreak: number
  inRound: Seat[]
  phase: TarokerState['phase']
  turn: Seat
  winners: Seat[]
  champion: Seat | null
  /** True when the round just finished must be followed by a tiebreak. */
  tiebreakNext: boolean
  log: PublicLogEntry[]
}

function viewFor(state: TarokerState, seat: Seat): TarokerView {
  const { dealer, round, tiebreak, inRound, phase, turn, winners, champion } = state
  return {
    you: seat,
    hand: state.players[seat].hand,
    cardsToDraw: state.players[seat].draw.length,
    discards: state.players[seat].discards,
    players: state.players.map((player) => ({
      name: player.name,
      wins: player.wins,
      score: roundScore(player),
      played: player.played,
      handsLeft: player.handsLeft,
      discardsLeft: player.discardsLeft,
      cardsInHand: player.hand.length,
    })),
    dealer,
    round,
    tiebreak,
    inRound,
    phase,
    turn,
    winners,
    champion,
    tiebreakNext: phase === 'roundEnd' && stillTied(state).length > 1,
    // Discards are face down: others see how many, not which.
    log: state.log.map((entry) =>
      entry.type === 'discard'
        ? { type: 'discard', round: entry.round, seat: entry.seat, count: entry.cards.length }
        : entry,
    ),
  }
}

export const taroker: GameRules<TarokerState, TarokerAction, TarokerView> = {
  applyAction: (state, action) => (action.type === 'nextRound' ? nextRound(state) : takeTurn(state, action)),
  viewFor,
  waitingFor: (state) => (state.phase === 'playing' ? [state.turn] : []),
}

export const playAction = (seat: Seat, cards: PlayingCard[], as?: HandId): TarokerAction => ({
  type: 'play',
  seat,
  cards: cards.map(cardId),
  ...(as && { as }),
})
export const discardAction = (seat: Seat, cards: PlayingCard[]): TarokerAction => ({
  type: 'discard',
  seat,
  cards: cards.map(cardId),
})
