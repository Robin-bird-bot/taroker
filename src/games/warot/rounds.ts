import { drawTo } from '../../engine/piles'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { itself, mark, plain, turnBack, type Held } from './cards'
import { NO_MANA } from './mana'
import { changedBy } from './numbers'
import { firstTarots, offers } from './picks'
import { settingsOf, startsWithTarot, type WarotSettings } from './settings'
import {
  eachInPlay, first, inPlay, LANES, note, OPENING_CARDS, other, QUIET_TURNS, STEPS, TAROT_IDS, withPlayer,
  type Player, type Step, type TarotId, type WarotState,
} from './state'
import { TAROTS, type TarotEffect } from './tarots'

const lanesFor = (player: Player) => LANES + player.tarots.reduce((sum, { id }) => sum + (TAROTS[id].lanes ?? 0), 0)

/** Lets every Tarot of a player do what it does at this moment, always in the same order. */
function eachTarot(state: WarotState, seat: Seat, moment: 'roundStarts' | 'turnStarts'): WarotState {
  const owned = new Set<TarotId>(state.players[seat].tarots.map(({ id }) => id))
  return TAROT_IDS.filter((id) => owned.has(id)).reduce((next, id) => (TAROTS[id] as TarotEffect)[moment]?.(next, seat) ?? next, state)
}

/** How many cards a player still has, wherever they are. */
export const cardsLeft = ({ deck, hand, lanes }: Player) => deck.length + hand.length + inPlay({ lanes }).length

/** Starts a round: both fill their hand, then put down their opening cards at the same time. `turn` says who goes first, and `isPicked` that somebody chose that. */
export function deal({ before: _, ...state }: WarotState, isPicked = false): WarotState {
  const players = state.players.map((player): Player => {
    // After a draw they agreed on, there are still cards in the hand.
    const { hand, pile } = drawTo(settingsOf(state).hand, player.hand, player.deck.map(itself))
    return {
      ...player, hand, deck: pile, lost: player.lost.map(plain), lanes: Array.from({ length: lanesFor(player) }, () => null),
      mana: NO_MANA, tower: null, used: [], begun: false, rally: null, asksDraw: false, todo: [],
    }
  })
  const round = state.round + 1
  const next = note(
    { ...state, players, round, phase: 'placing', opening: players.map(({ hand }) => Math.min(OPENING_CARDS, hand.length)), pending: null, tasks: [], quiet: 0, winner: null, had: state.players.map(cardsLeft) },
    { type: 'round', round, first: state.turn, ...(!isPicked && { coin: true }) },
  )
  return [0, 1].reduce((now, seat) => eachTarot(now, seat, 'roundStarts'), next)
}

/** The first turn of a round is a turn like any other, except that no card has waited in the hand for a turn yet. */
export function startTurn(state: WarotState, seat: Seat): WarotState {
  const player = state.players[seat]
  const { hand, begun, rally } = player
  const waited = (held: Held) => (begun ? changedBy(player, held, 'turnInHand') : held)
  let next = note({ ...state, turn: seat }, { type: 'turn', seat })
  next = withPlayer(next, seat, { used: [], begun: true, hand: hand.map(waited), rally: rally && { ...rally, now: true } })
  next = eachTarot(eachInPlay(next, seat, (held) => changedBy(player, held, 'turnInPlay')), seat, 'turnStarts')
  // Time Bombs go off before anything else. That can end the round.
  const bombs = inPlay(next.players[seat]).filter(({ marks }) => marks?.bomb)
  return bombs.length > 0 ? first(next, ...bombs.map(({ key }) => ({ do: 'time-bomb' as const, seat, key })), { do: 'checkRound' }) : next
}

/** Whatever lasts for a number of this player's turns has one less to go. */
function wearOff(state: WarotState, seat: Seat): WarotState {
  let next = state
  const worn = (held: Held, lane: number | null): Held => {
    const { effects, copyFor } = held.marks ?? {}
    const now = effects?.some(({ turns }) => turns)
      ? mark(held, { effects: effects.flatMap((effect) => (effect.turns === undefined ? [effect] : effect.turns > 1 ? [{ ...effect, turns: effect.turns - 1 }] : [])) })
      : held
    if (copyFor === undefined) return now
    if (copyFor > 1) return mark(now, { copyFor: copyFor - 1 })
    const real = turnBack(now)
    next = note(next, { type: 'turnedBack', seat, lane, from: held.card, into: real.card })
    return real
  }
  const { lanes, hand } = state.players[seat]
  const change = { lanes: lanes.map((held, lane) => held && worn(held, lane)), hand: hand.map((held) => worn(held, null)) }
  return withPlayer(next, seat, change)
}

/** The turn is over. So is the round, if someone has no cards left in play. */
export function endTurn(state: WarotState): WarotState {
  let next: WarotState = wearOff({ ...state, pending: null, tasks: [], turns: state.turns + 1 }, state.turn)
  // A Rallying Cry works for one turn. One that began during this turn is still to come.
  if (next.players[state.turn].rally?.now) next = withPlayer(next, state.turn, { rally: null })
  const over = checkRound(next)
  if (over) return over
  // With no cards left to draw or play, a round could go on for ever.
  const isStuck = next.players.every(({ deck, hand }) => deck.length + hand.length === 0)
  next = { ...next, quiet: isStuck ? next.quiet + 1 : 0 }
  return next.quiet >= QUIET_TURNS ? endRound(next, null, 'quiet') : startTurn(next, other(state.turn))
}

/** The end of the round, if someone has no cards left in play. */
export function checkRound(state: WarotState): WarotState | null {
  const empty = state.players.map((player) => inPlay(player).length === 0)
  if (empty[0] && empty[1]) return endRound(state, null)
  return empty[0] || empty[1] ? endRound(state, empty[0] ? 1 : 0) : null
}

/** A round nobody wins is lost for both, with their cards in play. If they agreed on that, they keep the cards in their hand. */
export function endRound(state: WarotState, winner: Seat | null, draw?: 'asked' | 'quiet'): WarotState {
  const players = state.players.map((player, seat): Player => {
    const after = { ...player, hand: [], lanes: player.lanes.map(() => null), mana: NO_MANA, tower: null, used: [], rally: null, asksDraw: false, sore: winner !== null && seat !== winner }
    if (seat === winner) return { ...after, deck: [...player.deck, ...[...inPlay(player), ...player.hand].map(itself)] }
    if (draw === 'asked') return { ...after, hand: player.hand.map(itself), lost: [...player.lost, ...inPlay(player)] }
    return { ...after, lost: [...player.lost, ...inPlay(player), ...player.hand] }
  })
  // What was Hidden stays hidden until the next round begins. Everything else on the cards is over.
  const settled = players.map((player) => ({ ...player, lost: player.lost.map((held) => mark(plain(held), { hidden: held.marks?.hidden })) }))
  // Losing a round with no cards left in the deck loses the game. If both do, it is a draw. Cards somebody kept can still be played.
  const out = settled.map((player, seat) => seat !== winner && cardsLeft(player) === 0)
  const isOver = !state.inTournament && (out[0] || out[1])
  return note(
    { ...state, players: settled, winner, pending: null, tasks: [], phase: isOver ? 'gameOver' : 'roundEnd', champion: isOver && !(out[0] && out[1]) ? (out[0] ? 1 : 0) : null, wins: state.wins.map((wins, seat) => wins + (seat === winner ? 1 : 0)) },
    { type: 'roundEnd', round: state.round, winner, ...(draw && { draw }) },
  )
}

// ---- between rounds

const asTheyAre = ({ players }: WarotState) => players.map(({ tarots, spare }) => ({ tarots, spare }))

/** Both pick their first Tarot, if there is one to begin with. */
export function beforeTheGame(state: WarotState): WarotState {
  if (!startsWithTarot(settingsOf(state))) return state
  return [0, 1].reduce<WarotState>((now, seat) => {
    const [options, seed] = firstTarots(settingsOf(state), now.players[seat], now.seed)
    return withPlayer({ ...now, seed }, seat, { todo: [{ type: 'pick', options }] })
  }, { ...state, before: asTheyAre(state) })
}

/**
 * What everyone does after a round, each at their own pace. The loser first gets whatever their Tarots give for
 * losing. Everyone takes a card, puts perks on Tarots and says when they are ready. Then the loser picks who goes
 * first. If nobody won, both lost, and a coin flip decides who goes first. In a tournament the next round is against
 * somebody else, so who goes first is asked later, and whoever has no cards left has nothing more to do.
 */
export function betweenRounds(state: WarotState): WarotState {
  const { pick, lose, most } = settingsOf(state)
  let next: WarotState = { ...state, phase: 'between', before: asTheyAre(state) }
  for (const seat of [0, 1]) {
    if (cardsLeft(state.players[seat]) === 0) continue
    const hasLost = seat !== state.winner
    const [options, after] = offers(next, seat, hasLost ? lose : pick)
    const gifts = hasLost ? state.players[seat].tarots.flatMap(({ id }) => TAROTS[id].lostRound?.(state, seat) ?? []) : []
    const { spare, tarots } = state.players[seat]
    // With nothing to take and nothing to decide there is no such step.
    const hasToArrange = options.length > 0 || spare.length > 0 || tarots.length > most
    const todo: Step[] = [...gifts, ...(hasToArrange ? [{ type: 'arrange' as const, options: options.length > 0 ? options : null, attaching: null }] : [])]
    if (hasLost && state.winner !== null && !state.inTournament) todo.push({ type: 'first' })
    next = withPlayer(after, seat, { todo: todo.sort((a, b) => STEPS.indexOf(a.type) - STEPS.indexOf(b.type)) })
  }
  if (state.inTournament) return next
  if (state.winner === null) {
    const [first, seed] = randomBelow(2, next.seed)
    next = { ...next, seed, turn: first }
  }
  return busyBetween(next).length > 0 ? next : deal(next)
}

/**
 * Everyone who still has something to do. Nobody waits for what the other does, with one exception: when both lost,
 * one takes a card back before the other may look at that deck.
 */
export function busyBetween(state: WarotState): Seat[] {
  const now = state.players.map(({ todo }) => todo[0]?.type)
  return [0, 1].filter((seat) => now[seat] !== undefined && !(now[seat] === 'judge' && now[1 - seat] === 'takeBack'))
}

/** With this there is nothing left to put anywhere or to delete. */
export const isSettled = ({ spare, tarots }: Player, { most }: WarotSettings) => spare.length === 0 && tarots.length <= most
/** This player has done their first step. Deals the next round once nobody has anything left to do. In a tournament only saying who goes first comes right before a round. */
export function stepDone(state: WarotState, seat: Seat): WarotState {
  const [done, ...todo] = state.players[seat].todo
  const next = withPlayer(state, seat, { todo })
  return busyBetween(next).length > 0 || (state.inTournament && done.type !== 'first') ? next : deal(next, state.inTournament || state.winner !== null)
}
