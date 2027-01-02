import type { Brain } from '../../../engine/brains'
import { randomBelow, type Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { chooseMove, chooseThemes, tidyUp } from '../bots'
import { mindOf, type Mind } from '../bots/levels'
import { newMemory, thinkAs, watch, type Memory } from '../bots/mind'
import { keyOf as idOf } from '../cards'
import { createGame, taroker, type TarokerAction } from '../rules'
import { withDecks, type OwnDeck } from '../decks'
import { STANDARD, type GameSettings } from '../settings'
import type { TarokerState } from '../state'
import type { Theme } from '../themes'

/*
 * Games between computer players, for training and for the balance test. They only play. No rule and no number is
 * changed by anything in this folder.
 */

/** Who plays: the simple player, one that does anything allowed, a level with an archetype, or a mind made up for a try. */
export type Who = 'simple' | 'random' | `${string} ${string}` | Mind
export const mindFor = (who: Exclude<Who, 'simple' | 'random'>): Mind => (typeof who === 'string' ? mindOf(brainFrom(who)) : who)
export const brainFrom = (name: string): Brain => {
  const [level, archetype] = name.split(' ')
  return { level, archetype }
}
export const nameOf = (who: Who) => (typeof who === 'string' ? who : who.name)

/** One player at a table of computer players. */
export interface Player {
  who: Who
  mind: Mind | null
  memory: Memory
}
export const seated = (who: Who, seed: Seed): Player => ({ who, mind: who === 'simple' || who === 'random' ? null : mindFor(who), memory: newMemory(seed) })

/** How long moves took, in milliseconds. */
export interface Clock {
  moves: number
  total: number
  most: number
}
export const newClock = (): Clock => ({ moves: 0, total: 0, most: 0 })

/** One move of whoever has to. Gives back the next state. */
export function step(state: TarokerState, players: Player[], clocks?: Clock[], saw?: (state: TarokerState, action: TarokerAction) => void): TarokerState {
  const [seat] = taroker.waitingFor(state)
  if (seat === undefined) return must(state, { type: 'nextRound' })
  const action = moveOf(state, seat, players[seat], clocks?.[seat])
  saw?.(state, action)
  return tidyUp(must(state, action), state.players.map((_, i) => i))
}
function must(state: TarokerState, action: TarokerAction): TarokerState {
  const result = taroker.applyAction(state, action)
  if (!result.ok) throw new Error(`Not allowed: ${result.reason} ${JSON.stringify(action)}`)
  return result.state
}
function moveOf(state: TarokerState, seat: Seat, player: Player, clock?: Clock): TarokerAction {
  if (state.phase === 'themes') return { type: 'themes', seat, themes: themesOf(player.memory.seed) }
  const view = taroker.viewFor(state, seat)
  if (player.who === 'simple') return chooseMove(view)
  if (player.who === 'random') return anything(state, seat, player)
  const began = performance.now()
  const { action, memory } = thinkAs(view, watch(player.memory, view), player.mind!)
  if (clock) {
    const took = performance.now() - began
    clock.moves++
    clock.total += took
    clock.most = Math.max(clock.most, took)
  }
  player.memory = memory
  return action
}
export const themesOf = (seed: Seed): Theme[] => chooseThemes(seed)

/** Anything that is allowed: the simple player's move now and then, and otherwise any hand. */
function anything(state: TarokerState, seat: Seat, player: Player): TarokerAction {
  const view = taroker.viewFor(state, seat)
  const [luck, seed] = randomBelow(4, player.memory.seed)
  const [at, next] = randomBelow(Math.max(1, view.hand.length), seed)
  player.memory = { ...player.memory, seed: next }
  const wild: TarokerAction = luck === 0 ? { type: 'discard', seat, cards: view.hand.slice(0, at + 1).map(idOf) } : { type: 'play', seat, cards: view.hand.slice(at, at + 1).map(idOf) }
  return !view.pending && view.phase === 'playing' && luck < 2 && taroker.applyAction(state, wild).ok ? wild : chooseMove(view)
}
/** A whole game. `luck` decides the cards and the themes, each seat its own, so that two players can change places. */
export function playGame(who: Who[], luck: Seed, settings?: GameSettings, clocks?: Clock[], saw?: (state: TarokerState, action: TarokerAction) => void, decks?: readonly OwnDeck[]): TarokerState {
  let state = createGame(who.map((_, i) => `Bot ${i + 1}`), luck, decks ? withDecks(settings ?? STANDARD) : settings, [], decks)
  const players = who.map((each, i) => seated(each, luck + i * 7919))
  for (let steps = 0; steps < 6000; steps++) {
    if (state.phase === 'gameOver') return state
    state = step(state, players, clocks, saw)
  }
  throw new Error(`Seed ${luck}: the game did not finish`)
}
