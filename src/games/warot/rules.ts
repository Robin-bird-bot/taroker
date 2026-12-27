import { everyPlayingCard, type PlayingCard } from '../../engine/cards'
import { allowed, refused, type GameRules, type Outcome } from '../../engine/game'
import { drawTo, takeCards } from '../../engine/piles'
import { randomBelow, shuffle, type Seed } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { ABILITIES, abilitiesOf, sameTargets, targetChoices, type Target } from './abilities'
import { fight, type Held } from './cards'
import {
  DECK_SIZE, HAND_SIZE, inPlay, LANES, lose, other, withLane, withPlayer,
  type Fight, type InPlay, type Lane, type LogEntry, type Pending, type Player, type Shown, type WarotState,
} from './state'

export type WarotAction =
  /** Puts a card from the hand into an empty lane: an opening card, or a turn spent playing one. */
  | { type: 'play'; seat: Seat; card: string; lane: Lane }
  | { type: 'draw'; seat: Seat }
  | { type: 'attack'; seat: Seat; lane: Lane; target: Lane }
  | { type: 'useAbility'; seat: Seat; lane: Lane; ability: string; targets: Target[] }
  /** Answers a tie. */
  | { type: 'tie'; seat: Seat; choice: 'stay' | 'die' }
  /** Answers who goes first in the next round. */
  | { type: 'first'; seat: Seat; first: Seat }
  /** This player has seen the cards being shown. */
  | { type: 'seen'; seat: Seat }
  | { type: 'nextRound' }

const EMPTY = LANES.map(() => null)

export function createGame(names: [string, string], seed: Seed): WarotState {
  const players = names.map((name, seat): Player => {
    let cards: PlayingCard[]
    ;[cards, seed] = shuffle(everyPlayingCard(), seed)
    return { name, deck: cards.slice(0, DECK_SIZE).map((card, i) => ({ key: `${seat}-${i}`, card })), hand: [], lanes: EMPTY, lost: [] }
  })
  const [first, next] = randomBelow(2, seed)
  return deal(
    { seed: next, players, round: 0, phase: 'placing', opening: [0, 0], turn: first, turns: 0, pending: null, winner: null, champion: null, log: [] },
    first,
  )
}

/** Starts a round: both draw a hand, then put down their opening cards at the same time. */
function deal(state: WarotState, first: Seat): WarotState {
  const players = state.players.map((player) => {
    const { hand, pile } = drawTo(HAND_SIZE, [], player.deck)
    return { ...player, hand, deck: pile, lanes: EMPTY }
  })
  const round = state.round + 1
  return {
    ...state,
    players,
    round,
    phase: 'placing',
    opening: players.map(({ hand }) => Math.min(LANES.length, hand.length)),
    turn: first,
    pending: null,
    winner: null,
    log: [...state.log, { type: 'round', round, first }],
  }
}

const isPlacing = (state: WarotState, seat: Seat) => state.phase === 'placing' && inPlay(state.players[seat]).length < state.opening[seat]

function waitingFor(state: WarotState): Seat[] {
  if (state.pending) return state.pending.type === 'look' ? state.pending.seats : [state.pending.seat]
  if (state.phase === 'placing') return [0, 1].filter((seat) => isPlacing(state, seat))
  return state.phase === 'playing' ? [state.turn] : []
}

const note = (state: WarotState, entry: LogEntry): WarotState => ({ ...state, log: [...state.log, entry] })

/** The turn is over. So is the round, if someone has no cards left in play. */
function endTurn(state: WarotState): WarotState {
  const empty = state.players.map((player) => inPlay(player).length === 0)
  const next = { ...state, pending: null, turns: state.turns + 1 }
  if (empty[0] && empty[1]) return endRound(next, null)
  if (empty[0] || empty[1]) return endRound(next, empty[0] ? 1 : 0)
  return { ...next, turn: other(state.turn) }
}

function endRound(state: WarotState, winner: Seat | null): WarotState {
  const players = state.players.map((player, seat) => {
    const left = inPlay(player).map(({ key, card }) => ({ key, card }))
    return seat === winner
      ? { ...player, deck: [...player.deck, ...left, ...player.hand], hand: [], lanes: EMPTY }
      : { ...player, lost: [...player.lost, ...player.hand], hand: [], lanes: EMPTY }
  })
  // Losing a round with no cards left in the deck loses the game. If both do, it is a draw.
  const out = players.map((player, seat) => seat !== winner && player.deck.length === 0)
  const isOver = out[0] || out[1]
  return note(
    { ...state, players, winner, phase: isOver ? 'gameOver' : 'roundEnd', champion: isOver && !(out[0] && out[1]) ? (out[0] ? 1 : 0) : null },
    { type: 'roundEnd', round: state.round, winner },
  )
}

/** The loser picks who goes first. If nobody won, a coin flip does. */
function nextRound(state: WarotState): Outcome<WarotState> {
  if (state.phase !== 'roundEnd') return refused('The round is not over.')
  if (state.winner !== null) return allowed({ ...state, phase: 'choosing', pending: { type: 'first', seat: other(state.winner) } })
  const [first, seed] = randomBelow(2, state.seed)
  return allowed(deal({ ...state, seed }, first))
}

/** Shows cards to someone, and waits until they have seen them. */
const show = (state: WarotState, look: Omit<Extract<Pending, { type: 'look' }>, 'type'>): WarotState => ({ ...state, pending: { type: 'look', ...look } })

function attack(state: WarotState, move: Fight): Outcome<WarotState> {
  const { seat, lane, target } = move
  const mine = state.players[seat].lanes[lane]
  const theirs = state.players[other(seat)].lanes[target]
  if (!mine) return refused('You have no card in that lane.')
  if (!theirs) return refused('There is no card in that lane to attack.')
  const winner = fight(mine.card, theirs.card)
  if (winner === 'tie') return allowed({ ...state, pending: { type: 'tie', seat, fight: move, shown: faces(state, move, false, false) } })
  return allowed(settle(state, move, winner === 'defender', winner === 'attacker'))
}

const faces = (state: WarotState, { seat, lane, target }: Fight, attackerLost: boolean, defenderLost: boolean): Shown[] => [
  { seat, lane, card: state.players[seat].lanes[lane]!.card, lost: attackerLost },
  { seat: other(seat), lane: target, card: state.players[other(seat)].lanes[target]!.card, lost: defenderLost },
]

/** Destroys whoever lost a fight, and shows both cards before a survivor turns back over. */
function settle(state: WarotState, move: Fight, attackerLost: boolean, defenderLost: boolean, tie?: 'stay' | 'die'): WarotState {
  const shown = faces(state, move, attackerLost, defenderLost)
  const lost = shown.filter((card) => card.lost).map(({ seat, card }) => ({ seat, card }))
  let next = state
  if (attackerLost) next = lose(next, move.seat, move.lane)
  if (defenderLost) next = lose(next, other(move.seat), move.target)
  next = note(next, { type: 'attack', ...move, ...(tie && { tie }), lost })
  return show(next, { seats: [0, 1], why: 'fight', fight: move, shown })
}

function useAbility(state: WarotState, { seat, lane, ability: id, targets }: Extract<WarotAction, { type: 'useAbility' }>): Outcome<WarotState> {
  const held = state.players[seat].lanes[lane]
  if (!held) return refused('You have no card in that lane.')
  const ability = ABILITIES[id]
  if (!ability || !abilitiesOf(state, seat, held).includes(id)) return refused('That card cannot do that.')
  const reason = ability.canUse(state, seat, lane)
  if (reason) return refused(reason)
  if (!targetChoices(state, seat, lane, ability.targets).some((way) => sameTargets(way, targets))) return refused('Pick something it can be used on.')

  const { state: after, show: shown } = ability.resolve(state, { seat, lane, targets })
  let next = after
  const used = next.players[seat].lanes[lane]
  if (used && ability.after === 'discarded') next = lose(next, seat, lane)
  if (used && ability.after === 'faceUp') next = withLane(next, seat, lane, { ...used, faceUp: true })
  next = note(next, { type: 'ability', seat, lane, ability: id, ...(ability.after === 'discarded' && { lost: held.card }) })
  if (shown) return allowed(show(next, { seats: shown.to, why: 'ability', shown: shown.cards }))
  return allowed(ability.cost === 'turn' ? endTurn(next) : next)
}

function play(state: WarotState, seat: Seat, key: string, lane: Lane): Outcome<WarotState> {
  const player = state.players[seat]
  const cards = takeCards(player.hand, [key], (card) => card.key)
  if (!cards) return refused('That card is not in your hand.')
  if (player.lanes[lane] !== null) return refused('That lane is not empty.')
  const down = withLane(withPlayer(state, seat, { hand: cards.rest }), seat, lane, { ...cards.taken[0], faceUp: false })
  if (state.phase === 'placing') {
    // Turns begin once both sides have put down their opening cards.
    return allowed(waitingFor(down).length > 0 ? down : { ...down, phase: 'playing' })
  }
  return allowed(endTurn(note(down, { type: 'play', seat, lane })))
}

function answer(state: WarotState, pending: Pending, action: Exclude<WarotAction, { type: 'nextRound' }>): Outcome<WarotState> {
  const { seat } = action
  if (pending.type === 'first' && action.type === 'first') {
    return action.first === 0 || action.first === 1 ? allowed(deal(state, action.first)) : refused('Pick one of the two players.')
  }
  if (pending.type === 'tie' && action.type === 'tie') {
    const die = action.choice === 'die'
    return allowed(settle({ ...state, pending: null }, pending.fight, die, die, action.choice))
  }
  if (pending.type === 'look' && action.type === 'seen') {
    const seats = pending.seats.filter((waiting) => waiting !== seat)
    if (seats.length > 0) return allowed({ ...state, pending: { ...pending, seats } })
    // An ability that does not use up the turn leaves the player to go on.
    const used = state.log.at(-1)!
    const isFree = used.type === 'ability' && ABILITIES[used.ability].cost === 'nothing'
    return allowed(isFree ? { ...state, pending: null } : endTurn(state))
  }
  return refused('Something else has to be answered first.')
}

function applyAction(state: WarotState, action: WarotAction): Outcome<WarotState> {
  if (action.type === 'nextRound') return nextRound(state)
  const { seat } = action
  if (state.phase === 'roundEnd' || state.phase === 'gameOver') return refused('The round is over.')
  if (!waitingFor(state).includes(seat)) return refused(state.phase === 'placing' ? 'The other player is still placing cards.' : 'It is not your turn.')
  if (state.pending) return answer(state, state.pending, action)
  if (action.type === 'play') return play(state, seat, action.card, action.lane)
  if (state.phase === 'placing') return refused('Put down your opening cards first.')
  switch (action.type) {
    case 'draw': {
      const { hand, deck } = state.players[seat]
      if (deck.length === 0) return refused('Your deck is empty.')
      const drawn = drawTo(hand.length + 1, hand, deck)
      return allowed(endTurn(note(withPlayer(state, seat, { hand: drawn.hand, deck: drawn.pile }), { type: 'draw', seat })))
    }
    case 'attack':
      return attack(state, { seat, lane: action.lane, target: action.target })
    case 'useAbility':
      return useAbility(state, action)
    default:
      return refused('There is nothing to answer.')
  }
}

/** Everything a player may do right now. Bots pick from it, and the table lights up what is in it. */
export function legalActions(state: WarotState, seat: Seat): WarotAction[] {
  if (!waitingFor(state).includes(seat)) return []
  const { pending } = state
  if (pending?.type === 'first') return [0, 1].map((first) => ({ type: 'first', seat, first }))
  if (pending?.type === 'tie') return (['stay', 'die'] as const).map((choice) => ({ type: 'tie', seat, choice }))
  if (pending) return [{ type: 'seen', seat }]
  const { hand, lanes, deck } = state.players[seat]
  const plays = lanes.flatMap((held, lane) => (held ? [] : hand.map(({ key }): WarotAction => ({ type: 'play', seat, card: key, lane }))))
  if (state.phase === 'placing') return plays
  const targets = state.players[other(seat)].lanes.flatMap((held, lane) => (held ? [lane] : []))
  const mine = lanes.flatMap((held, lane) => (held ? [{ held, lane }] : []))
  return [
    ...(deck.length > 0 ? [{ type: 'draw' as const, seat }] : []),
    ...plays,
    ...mine.flatMap(({ lane }) => targets.map((target): WarotAction => ({ type: 'attack', seat, lane, target }))),
    ...mine.flatMap(({ held, lane }) =>
      abilitiesOf(state, seat, held)
        .filter((ability) => ABILITIES[ability].canUse(state, seat, lane) === null)
        .flatMap((ability) =>
          targetChoices(state, seat, lane, ABILITIES[ability].targets).map((chosen): WarotAction => ({ type: 'useAbility', seat, lane, ability, targets: chosen })),
        ),
    ),
  ]
}

/** A card in play as one player sees it. `card` is null when it is face down to them. */
export interface SeenInPlay {
  card: PlayingCard | null
  /** Turned face up for good. */
  faceUp: boolean
}

export interface WarotView {
  you: Seat
  hand: Held[]
  /** What each of your cards in play can do, by lane, including what it cannot do right now and why. */
  abilities: { id: string; name: string; text: string; reason: string | null }[][]
  players: {
    name: string
    cardsInDeck: number
    cardsInHand: number
    lanes: (SeenInPlay | null)[]
    lost: PlayingCard[]
  }[]
  round: number
  phase: WarotState['phase']
  opening: number[]
  turn: Seat
  turns: number
  /** What the game is waiting for. `shown` is empty for a player who may not see those cards. */
  pending: Pending | null
  winner: Seat | null
  champion: Seat | null
  /** What you may do now. */
  actions: WarotAction[]
  log: LogEntry[]
}

function viewFor(state: WarotState, you: Seat): WarotView {
  const { round, phase, opening, turn, turns, pending, winner, champion, log } = state
  const seen = (held: InPlay | null, seat: Seat): SeenInPlay | null =>
    held && { card: seat === you || held.faceUp ? held.card : null, faceUp: held.faceUp }
  // Once a player has seen the cards, they are gone from their view, even while the other is still looking.
  const maySee = pending?.type === 'tie' || (pending?.type === 'look' && pending.seats.includes(you))
  return {
    you,
    hand: state.players[you].hand,
    abilities: state.players[you].lanes.map((held, lane) =>
      held
        ? abilitiesOf(state, you, held).map((id) => {
            const { name, text, canUse } = ABILITIES[id]
            return { id, name, text, reason: canUse(state, you, lane) }
          })
        : [],
    ),
    players: state.players.map(({ name, deck, hand, lanes, lost }, seat) => ({
      name,
      cardsInDeck: deck.length,
      cardsInHand: hand.length,
      lanes: lanes.map((held) => seen(held, seat)),
      lost: lost.map(({ card }) => card),
    })),
    round,
    phase,
    opening,
    turn,
    turns,
    pending: pending && 'shown' in pending && !maySee ? { ...pending, shown: [] } : pending,
    winner,
    champion,
    actions: legalActions(state, you),
    log,
  }
}

export const warot: GameRules<WarotState, WarotAction, WarotView> = { applyAction, viewFor, waitingFor }
