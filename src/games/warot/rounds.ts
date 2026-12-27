import { drawTo } from '../../engine/piles'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { mark, plain, type Held } from './cards'
import { NO_MANA } from './mana'
import { effectOf } from './numbers'
import { firstTarots, LOSER_PICKS_FROM, offers, WINNER_PICKS_FROM } from './picks'
import {
  eachInPlay, HAND_SIZE, inPlay, LANES, MAX_TAROTS, note, OPENING_CARDS, other, STEPS, TAROT_IDS, withPlayer,
  type Player, type Step, type TarotId, type WarotState,
} from './state'
import { TAROTS, type TarotEffect } from './tarots'

const lanesFor = (player: Player) => LANES + player.tarots.reduce((sum, { id }) => sum + (TAROTS[id].lanes ?? 0), 0)

/** Lets every Tarot of a player do what it does at this moment, always in the same order. */
function eachTarot(state: WarotState, seat: Seat, moment: 'roundStarts' | 'turnStarts'): WarotState {
  const owned = new Set<TarotId>(state.players[seat].tarots.map(({ id }) => id))
  return TAROT_IDS.filter((id) => owned.has(id)).reduce((next, id) => (TAROTS[id] as TarotEffect)[moment]?.(next, seat) ?? next, state)
}

/** Starts a round: both draw a hand, then put down their opening cards at the same time. `turn` says who goes first. */
export function deal(state: WarotState): WarotState {
  const players = state.players.map((player): Player => {
    const { hand, pile } = drawTo(HAND_SIZE, [], player.deck.map(plain))
    return {
      ...player, hand, deck: pile, lost: player.lost.map(plain), lanes: Array.from({ length: lanesFor(player) }, () => null),
      mana: NO_MANA, tower: null, used: [], begun: false, rally: null, todo: [],
    }
  })
  const round = state.round + 1
  const next = note(
    { ...state, players, round, phase: 'placing', opening: players.map(({ hand }) => Math.min(OPENING_CARDS, hand.length)), pending: null, winner: null },
    { type: 'round', round, first: state.turn },
  )
  return [0, 1].reduce((now, seat) => eachTarot(now, seat, 'roundStarts'), next)
}

/** The first turn of a round is a turn like any other, except that no card has waited in the hand for a turn yet. */
export function startTurn(state: WarotState, seat: Seat): WarotState {
  const player = state.players[seat]
  const { hand, begun, rally } = player
  const waited = (held: Held) => (begun ? (effectOf(player, held.card)?.turnInHand?.(held) ?? held) : held)
  let next = note({ ...state, turn: seat }, { type: 'turn', seat })
  next = withPlayer(next, seat, { used: [], begun: true, hand: hand.map(waited), rally: rally && { ...rally, now: true } })
  next = eachInPlay(next, seat, (held) => effectOf(player, held.card)?.turnInPlay?.(held) ?? held)
  return eachTarot(next, seat, 'turnStarts')
}

/** The turn is over. So is the round, if someone has no cards left in play. */
export function endTurn(state: WarotState): WarotState {
  const empty = state.players.map((player) => inPlay(player).length === 0)
  let next: WarotState = { ...state, pending: null, turns: state.turns + 1 }
  // A Rallying Cry works for one turn. One that began during this turn is still to come.
  if (next.players[state.turn].rally?.now) next = withPlayer(next, state.turn, { rally: null })
  if (empty[0] && empty[1]) return endRound(next, null)
  if (empty[0] || empty[1]) return endRound(next, empty[0] ? 1 : 0)
  return startTurn(next, other(state.turn))
}

function endRound(state: WarotState, winner: Seat | null): WarotState {
  const players = state.players.map((player, seat): Player => {
    const after = { ...player, hand: [], lanes: player.lanes.map(() => null), mana: NO_MANA, tower: null, used: [], rally: null }
    if (seat === winner) return { ...after, deck: [...player.deck, ...[...inPlay(player), ...player.hand].map(plain)] }
    return { ...after, lost: [...player.lost, ...player.hand] }
  })
  // What was Hidden stays hidden until the next round begins. Everything else on the cards is over.
  const settled = players.map((player) => ({ ...player, lost: player.lost.map((held) => mark(plain(held), { hidden: held.marks?.hidden })) }))
  // Losing a round with no cards left in the deck loses the game. If both do, it is a draw.
  const out = settled.map((player, seat) => seat !== winner && player.deck.length === 0)
  const isOver = out[0] || out[1]
  return note(
    { ...state, players: settled, winner, phase: isOver ? 'gameOver' : 'roundEnd', champion: isOver && !(out[0] && out[1]) ? (out[0] ? 1 : 0) : null },
    { type: 'roundEnd', round: state.round, winner },
  )
}

// ---- between rounds

/** Both pick their first Tarot. */
export function beforeTheGame(state: WarotState): WarotState {
  return [0, 1].reduce((now, seat) => {
    const [options, next] = firstTarots(now, seat)
    return withPlayer(next, seat, { todo: [{ type: 'pick', options }] })
  }, state)
}

/**
 * What everyone does after a round. The loser first gets whatever their Tarots give for losing, then both pick a
 * card and put their perks on their Tarots, and then the loser picks who goes first. If nobody won, both lost,
 * and a coin flip decides who goes first.
 */
export function betweenRounds(state: WarotState): WarotState {
  let next: WarotState = { ...state, phase: 'between' }
  for (const seat of [0, 1]) {
    const hasLost = seat !== state.winner
    const [options, after] = offers(next, seat, hasLost ? LOSER_PICKS_FROM : WINNER_PICKS_FROM)
    const gifts = hasLost ? state.players[seat].tarots.flatMap(({ id }) => TAROTS[id].lostRound?.(state, seat) ?? []) : []
    const todo: Step[] = [...gifts, { type: 'pick', options }, { type: 'arrange', attaching: null }]
    if (hasLost && state.winner !== null) todo.push({ type: 'first' })
    next = withPlayer(after, seat, { todo: todo.sort((a, b) => STEPS.indexOf(a.type) - STEPS.indexOf(b.type)) })
  }
  if (state.winner !== null) return next
  const [first, seed] = randomBelow(2, next.seed)
  return { ...next, seed, turn: first }
}

/** Whose steps come first. Players on the same kind of step do it at the same time. */
export function busyBetween(state: WarotState): Seat[] {
  const order = state.players.map(({ todo }) => (todo.length > 0 ? STEPS.indexOf(todo[0].type) : Infinity))
  const now = Math.min(...order)
  return now === Infinity ? [] : [0, 1].filter((seat) => order[seat] === now)
}

const hasToArrange = ({ spare, tarots }: Player) => spare.length > 0 || tarots.length > MAX_TAROTS
/** This player has done their first step. Deals the next round once nobody has anything left to do. */
export function stepDone(state: WarotState, seat: Seat): WarotState {
  const player = state.players[seat]
  let todo = player.todo.slice(1)
  if (todo[0]?.type === 'arrange' && !hasToArrange(player)) todo = todo.slice(1)
  const next = withPlayer(state, seat, { todo })
  return busyBetween(next).length > 0 ? next : deal(next)
}
