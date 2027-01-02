import { isJoker, RANKS } from '../../engine/cards'
import { randomBelow } from '../../engine/random'
import type { Seat } from '../../engine/turns'
import { goBlind } from './burdens'
import { isBlind, keyOf, nameOf, open, clean, turnBack, turnInto, type TableCard } from './cards'
import { constellation, isLimited, type ConstellationId } from './constellations'
import { drawCards, drawTarots, handSizeOf, handsPerTurn, refill, settle } from './drawing'
import { canPlayMore, letGo } from './playing'
import { RITUALS } from './rituals'
import { legalHands } from './scoring'
import { isCopy, isFool, noteSky, tarotOf, withPlayer, withSky, type HeldTarot, type RitualId, type TarokerState } from './state'
import { later, soon, turnOrder, type Task } from './tasks'
import { fullScore, returnsLeft, roundLimits, settingOf, tableHands } from './view'

/* Where the Constellation joins in with the turns of a round. What each one does is in `constellations/`. */

const skyOf = (state: Pick<TarokerState, 'constellation'>) => constellation(state.constellation)

/** A Constellation has been revealed, or taken the place of another: it rolls its number. */
export function rollFor(state: TarokerState): TarokerState {
  const { rolls } = skyOf(state)
  if (!rolls) return { ...state, roll: 0 }
  const [at, seed] = randomBelow(rolls, state.seed)
  return { ...state, seed, roll: at + 1 }
}
/** The card as it is in the deck of this round. */
export const inDeck = (state: Pick<TarokerState, 'constellation'>, card: TableCard): TableCard => {
  const turns = skyOf(state).turnsDeck
  return turns && !isJoker(card) ? turnInto(card, turns(card)) : card
}
/** Rituals in play wait for the next round, and what they still had to do does not happen. Those that have begun are used up all the same. */
export function muteRituals(state: TarokerState, hasBegun: (seat: Seat, id: RitualId) => boolean = () => false): TarokerState {
  if (!skyOf(state).noRituals) return state
  return {
    ...state,
    todo: state.todo.filter((task) => !(task.do === 'enter' || task.do === 'late' || task.do === 'start')),
    players: state.players.map((player, seat) => ({ ...player, active: player.active.map((each) => ({ ...each, waits: true as const, ...(hasBegun(seat, each.id) && { isSpent: true as const }) })) })),
  }
}

/** Another Constellation takes over for everyone, before the first turn, with everything it changes about the round. */
export function changeSky(before: TarokerState, sky: ConstellationId): TarokerState {
  const old = skyOf(before)
  const was = roundLimits(before)
  const waiting = (seat: Seat, id: RitualId) => before.todo.some((task) => task.do === 'enter' && task.seat === seat && task.ritual === id)
  let state = muteRituals(rollFor({ ...before, constellation: sky }), (seat, id) => !waiting(seat, id))
  const now = roundLimits(state)
  const { turnsDeck, extraTarots = 0 } = skyOf(state)
  for (const seat of state.inRound) {
    const player = state.players[seat]
    // Relic of Swiftness doubles the turns when it starts. That may still be to come.
    const isDoubled = handsPerTurn(before.players[seat]) > 1 && !before.todo.some((task) => task.do === 'enter' && task.seat === seat && RITUALS[task.ritual].handsPerTurn)
    const hands = (count: number) => (isDoubled && count > 1 ? count * 2 - 2 : count)
    state = withPlayer(state, seat, ({ handsLeft, discardsLeft }) => ({
      handsLeft: Math.max(handsLeft + hands(now.handsPerRound) - hands(was.handsPerRound), Math.min(handsLeft, 1)),
      discardsLeft: Math.max(discardsLeft + now.discardsPerRound - was.discardsPerRound, 0),
    }))
    if (old.turnsDeck || turnsDeck) {
      const face = (card: TableCard) => inDeck(state, old.turnsDeck ? turnBack(card) : card)
      state = withPlayer(state, seat, ({ hand, draw, discards }) => ({ hand: hand.map(face), draw: draw.map(face), discards: discards.map(face) }))
    }
    // With fewer places, the cards that came last go back on top of the draw pile.
    const [size, room] = [handSizeOf(state.players[seat], state), handSizeOf(player, before)]
    const over = Math.min(room - size, player.hand.length - size)
    if (over > 0) {
      state = withPlayer(state, seat, ({ hand, draw }) => ({ hand: hand.slice(0, -over), draw: [...hand.slice(-over).map((card) => inDeck(state, turnBack(clean(open(card))))), ...draw] }))
    } else if (size > room) state = refill(state, seat)
    state = drawTarots(settle(state, seat), seat, extraTarots)
  }
  return state
}

// ---- drawing

/** How many cards more someone sees when they draw this many. As many have to go again. */
export const seesMore = (state: TarokerState, count: number) => skyOf(state).sees?.(count) ?? 0
/** They have seen more cards than they may keep, so some of the new ones go. */
export function sift(state: TarokerState, { seat, had, count }: Extract<Task, { do: 'sift' }>): TarokerState {
  const player = state.players[seat]
  const fresh = player.hand.map(keyOf).filter((key) => !had.includes(key))
  const over = Math.min(count, player.hand.length - handSizeOf(player, state), fresh.length)
  if (over <= 0) return state
  return { ...state, pending: { type: 'pick', sky: state.constellation, seat, of: 'hand', options: fresh, min: over, max: over } }
}
/** The same for the first cards of the round, once everyone has chosen their Rituals. */
export function seeFirst(state: TarokerState): TarokerState {
  const tasks: Task[] = []
  for (const seat of turnOrder(state)) {
    const count = Math.min(seesMore(state, handSizeOf(state.players[seat], state)), state.players[seat].draw.length)
    if (count === 0) continue
    const names = state.players[seat].hand.map(nameOf)
    state = goBlind(drawCards(state, seat, count), seat, (card) => !names.includes(nameOf(card)), false)
    tasks.push({ do: 'sift', seat, had: [], count })
  }
  return soon(state, ...tasks)
}

// ---- a turn

/** The Constellation's part in the start of a turn. */
export function skyStarts(before: TarokerState, seat: Seat): TarokerState {
  const state = skyOf(before).turnStarts?.(before, seat) ?? before
  return withSky(state, seat, () => ({ held: state.players[seat].hand.map(nameOf) }))
}
/**
 * Used Tarots come back to the hand of whoever played them, but no Fools, and none more often than the Constellation says.
 * One that lies on a hand goes on doing what it does there, as a copy that belongs to no deck.
 */
export function giveBack(state: TarokerState, seat: Seat): TarokerState {
  const back: HeldTarot[] = []
  const { used, returned = {} } = state.players[seat].sky
  const rests = used.filter((held) => !isFool(held) && returnsLeft({ constellation: state.constellation, returned }, held) === 0)
  used.forEach((held, i) => {
    if (isFool(held) || rests.includes(held)) return
    const lies = state.players.some(({ played }) => played.some(({ tarots }) => tarots.some((each) => each.held === held && each.by === seat)))
    const { usedTarots, tarotDeck } = state.players[seat]
    if (lies) {
      const copy: HeldTarot = `${tarotOf(held)}~${state.log.length}.${i + 1}` as HeldTarot
      const players = state.players.map((player) => ({
        ...player,
        played: player.played.map((hand) => ({ ...hand, tarots: hand.tarots.map((each) => (each.held === held && each.by === seat ? { ...each, held: copy } : each)) })),
      }))
      state = { ...state, players }
    } else if (!usedTarots.includes(held) && !tarotDeck.includes(held) && !isCopy(held)) return
    back.push(held)
  })
  const next = withPlayer(state, seat, ({ tarots, usedTarots, tarotDeck, sky }) => ({
    tarots: [...tarots, ...back],
    usedTarots: usedTarots.filter((held) => !back.includes(held)),
    tarotDeck: tarotDeck.filter((held) => !back.includes(held)),
    sky: { ...sky, used: [], ...(back.length > 0 && { returned: { ...returned, ...Object.fromEntries(back.map((held) => [held, (returned[held] ?? 0) + 1])) } }) },
  }))
  const told = back.length > 0 ? noteSky(next, seat, 'back', { tarots: back.length, own: { tarots: back } }) : next
  return rests.length > 0 ? noteSky(told, seat, 'rests', { tarots: rests.length, own: { tarots: rests } }) : told
}

/** The Constellation's part in the end of a turn, before anyone draws back up. */
export function skyEnds(before: TarokerState, seat: Seat): TarokerState {
  const { grows, turnEnds } = skyOf(before)
  let state = grows ? withSky(before, seat, ({ grown }) => ({ grown: grown + grows })) : before
  state = finish(state, seat)
  return turnEnds?.(state, seat) ?? state
}
/** Once somebody has enough points, everyone else has one more turn. What a King has given comes on top of that, for everybody. */
function finish(state: TarokerState, seat: Seat): TarokerState {
  const { race } = skyOf(state)
  if (race === undefined || state.raceOver) return state
  const hasWon = (other: Seat) => fullScore(state.players[other], tableHands(state.players[other], state)) >= race
  const first = hasWon(seat) ? seat : turnOrder(state).find(hasWon)
  if (first === undefined) return state
  const players = state.players.map((player, other) => ({ ...player, handsLeft: (other === first ? 0 : Math.min(player.handsLeft - (player.sky.kept ?? 0), 1)) + (player.sky.kept ?? 0) }))
  return noteSky({ ...state, players, raceOver: true }, first, 'won', { points: race })
}
/** What comes on top of drawing back up. It is only of use to someone who has another turn. */
export function skyDrew(state: TarokerState, seat: Seat): TarokerState {
  const { sky, handsLeft, draw } = state.players[seat]
  if (handsLeft === 0) return withSky(state, seat, () => ({ extra: 0, wishes: 0 }))
  const cards = Math.min(sky.extra, draw.length)
  if (sky.extra > 0) {
    const next = withSky(state, seat, () => ({ extra: 0 }))
    return soon(cards > 0 ? drawCards(noteSky(next, seat, 'gave', { cards }), seat, cards) : next, { do: 'skyDrew', seat })
  }
  if (sky.wishes === 0) return state
  const next = soon(withSky(state, seat, ({ wishes }) => ({ wishes: wishes - 1 })), { do: 'skyDrew', seat })
  return { ...next, pending: { type: 'pick', sky: state.constellation, seat, of: 'ranks', options: [...RANKS], min: 1, max: 1 } }
}

/**
 * Nobody is ever stuck. Someone who sees no hand they may play, and can discard nothing, may discard for a play turn
 * instead (Wyatt, 1 January 2027). With nothing left to draw, the round is over for them. Another hand in the same turn is
 * let go. Cards they cannot see do not count: nobody has to guess, and what is said here gives nothing away.
 */
export function unstick(state: TarokerState): TarokerState {
  const { race } = skyOf(state)
  const hasLimits = isLimited(state.constellation)
  if (state.phase !== 'playing' || state.pending || (!hasLimits && !race)) return state
  const seat = state.turn
  const { hand, draw, discardsLeft } = state.players[seat]
  const isOver = () => later(noteSky(withPlayer(state, seat, () => ({ handsLeft: 0 })), seat, 'stuck'), { do: 'nextTurn', seat })
  if (hand.length === 0) return race && draw.length === 0 ? isOver() : state
  const isFresh = state.soFar.hands === 0 && !state.soFar.trance
  if (!hasLimits || (isFresh && discardsLeft > 0)) return state
  if (legalHands(hand.filter((card) => !isBlind(card)), state.constellation, settingOf(state, seat)).length > 0) return state
  if (canPlayMore(state)) return letGo(state, seat)
  if (draw.length === 0) return isOver()
  return noteSky(withPlayer({ ...state, soFar: { ...state.soFar, helped: true } }, seat, () => ({ discardsLeft: 1 })), seat, 'helped')
}
/** Takes back the discard that was lent, if the turn went on without it. */
export function unlend(state: TarokerState, seat: Seat): TarokerState {
  const { helped, ...soFar } = state.soFar
  return helped ? withPlayer({ ...state, soFar }, seat, ({ discardsLeft }) => ({ discardsLeft: discardsLeft - 1 })) : state
}
