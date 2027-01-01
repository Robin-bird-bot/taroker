import { describe, expect, it } from 'vitest'
import { BOT_KINDS } from '../../data'
import type { Brain } from '../../engine/brains'
import { sameCard, type PlayingCard } from '../../engine/cards'
import { shuffle } from '../../engine/random'
import { chooseMove, newMemory, watch, type Memory } from './bots'
import { createGame, warot, type WarotAction } from './rules'
import { STANDARD } from './settings'
import type { WarotState } from './state'
import { act } from './testing'
import { createTournament, tournament, type TournamentAction } from './tournament'
import * as many from './tournamentBots'

/* The computer players with a level and an archetype: they know no secrets, and they never get stuck. */

const { levels, archetypes } = BOT_KINDS.warot
const everyBrain: Brain[] = levels.flatMap(({ id: level }) => archetypes.map(({ id: archetype }) => ({ level, archetype })))
const GAMES = Number(process.env.GAMES ?? 0)

/** A whole game between these. `look` sees every move before it is made. */
function playOut(brains: [Brain, Brain], seed: number, look?: (state: WarotState, seat: number, memory: Memory, action: WarotAction) => void): WarotState {
  let state = createGame(['A', 'B'], seed, STANDARD)
  let memories = brains.map((brain, seat) => newMemory(seed + seat, brain))
  for (let step = 0; step < 20_000 && state.phase !== 'gameOver'; step++) {
    const views = [0, 1].map((seat) => warot.viewFor(state, seat))
    memories = memories.map((memory, seat) => watch(memory, views[seat]))
    const [seat] = warot.waitingFor(state)
    if (seat === undefined) {
      state = act(state, { type: 'nextRound' })
      continue
    }
    const { action, memory } = chooseMove(views[seat], memories[seat])
    look?.(state, seat, memories[seat], action)
    memories[seat] = memory
    state = act(state, action)
  }
  return state
}
function playTogether(brains: Brain[], seed: number) {
  let state = createTournament(brains.map((_, i) => `${i}`), seed, STANDARD)
  let memories = [...brains, { level: 'hard', archetype: 'tactical' }].map((brain, seat) => many.newMemory(seed + seat, brain))
  for (let step = 0; step < 60_000 && state.phase !== 'over'; step++) {
    const [seat] = tournament.waitingFor(state)
    const view = tournament.viewFor(state, seat)
    const { action, memory } = many.chooseMove(view, many.watch(memories[seat], view))
    memories = memories.with(seat, memory)
    const result = tournament.applyAction(state, action as TournamentAction)
    if (!result.ok) throw new Error(result.reason)
    state = result.state
  }
  return state
}

describe('a computer player', () => {
  it('moves the same whatever it cannot see', () => {
    // At many moments the other one's hand, deck and face-down cards change places with each other, and so does its own deck.
    let looked = 0
    for (const seed of [11, 12]) playOut([{ level: 'hard', archetype: 'tactical' }, { level: 'easy', archetype: 'tactical' }], seed, (state, seat, memory, action) => {
      if (state.phase !== 'playing' || state.pending || seat !== 0 || state.turns % 3 !== 0) return
      const view = warot.viewFor(state, 0)
      const [me, them] = state.players
      const known = Object.values(memory.known)
      const isHidden = (card: PlayingCard) => !known.some((one) => sameCard(one, card))
      const unseen = [...them.deck, ...them.hand.filter(({ marks }) => !marks?.revealed && !marks?.winded)].filter(({ card }) => isHidden(card))
      const [mixed] = shuffle(unseen.map(({ card }) => card), state.turns)
      const other = new Map(unseen.map(({ key }, i) => [key, mixed[i]]))
      const swapped = <T extends { key: string; card: PlayingCard }>(held: T): T => (other.has(held.key) ? { ...held, card: other.get(held.key)! } : held)
      const [deck] = shuffle(me.deck, state.turns)
      const changed: WarotState = { ...state, players: [{ ...me, deck }, { ...them, deck: them.deck.map(swapped), hand: them.hand.map(swapped) }] }
      if (JSON.stringify(warot.viewFor(changed, 0)) !== JSON.stringify(view)) return
      expect(chooseMove(warot.viewFor(changed, 0), memory).action).toEqual(action)
      looked++
    })
    expect(looked).toBeGreaterThan(8)
  }, 60_000)
  it('never gets stuck, at any level and with any archetype', () => {
    everyBrain.forEach((brain, i) => expect(playOut([brain, everyBrain[(i * 5 + 2) % everyBrain.length]], 700 + i).phase).toBe('gameOver'))
  }, 120_000)
  it.runIf(GAMES > 0)('ends every one of very many games, alone and mixed, for two to eight', () => {
    for (let i = 0; i < GAMES; i++) {
      const brains = Array.from({ length: 2 + (i % 7) }, (_, seat) => everyBrain[(i * 5 + seat * (i % 3)) % everyBrain.length])
      if (brains.length === 2) expect(playOut([brains[0], brains[1]], 9000 + i).phase).toBe('gameOver')
      else expect(playTogether(brains, 9000 + i).phase).toBe('over')
    }
  }, 3_600_000)
})
