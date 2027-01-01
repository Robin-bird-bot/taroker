import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BOT_KINDS } from '../../../data'
import type { Brain } from '../../../engine/brains'
import { playGame } from '../balance/play'
import { taroker, type TarokerAction } from '../rules'
import { withPlayer, type Player, type TarokerState, type TarotId } from '../state'
import { act, hold, start, table } from '../testing'
import { guess } from './guess'
import { bestMoves, hardness, newMemory, think, THROWS, watch } from './mind'

/* The computer players that think: they know no secrets, they never get stuck, and they see what is worth doing. */

beforeAll(() => void (THROWS.on = true))
afterAll(() => void (THROWS.on = false))

const { levels, archetypes } = BOT_KINDS.taroker
const everyBrain: Brain[] = levels.flatMap(({ id: level }) => archetypes.map(({ id: archetype }) => ({ level, archetype })))
const nameOf = ({ level, archetype }: Brain) => `${level} ${archetype}` as const
const GAMES = Number(process.env.GAMES ?? 0)

describe('a thinking player', () => {
  it('moves the same whatever the cards are that it cannot see', () => {
    // At many moments in a game, everything it cannot see is dealt anew. What it is shown and what it does stay the same.
    let looked = 0
    for (const seed of [3, 4]) {
      playGame(['hard tactical', 'easy hostile', 'simple'], seed, undefined, undefined, (state, action) => {
        if (!('seat' in action) || state.phase === 'themes' || (state.log.length + action.seat) % 7 !== 0) return
        const view = taroker.viewFor(state, action.seat)
        const other = taroker.viewFor(guess(view, 99), action.seat)
        const memory = watch(newMemory(5, { level: 'hard', archetype: 'tactical' }), view)
        if (view.pending) return
        expect(other.hand).toEqual(view.hand)
        expect(other.players).toEqual(view.players)
        expect(think(other, memory)).toEqual(think(view, memory))
        looked++
      })
    }
    expect(looked).toBeGreaterThan(20)
  }, 60_000)
  it('thinks the same way twice, and keeps plain data', () => {
    const view = taroker.viewFor({ ...start(3, 8), turn: 0 }, 0)
    const memory = newMemory(12, { level: 'hard', archetype: 'gambler' })
    expect(think(view, memory)).toEqual(think(view, memory))
    expect(JSON.parse(JSON.stringify(think(view, memory).memory))).toEqual(think(view, memory).memory)
  })
  it('can say which moves it thinks best, and how hard the choice is', () => {
    let ranked = 0
    playGame(['hard tactical', 'easy gambler', 'normal steady'], 21, undefined, undefined, (state, action) => {
      if (!('seat' in action) || state.phase === 'themes') return
      const view = taroker.viewFor(state, action.seat)
      const memory = newMemory(3, { level: (['hard', 'easy', 'normal'] as const)[action.seat], archetype: 'steady' })
      const list = bestMoves(view, memory)
      const hard = hardness(view, memory)
      expect(hard).toBeGreaterThanOrEqual(0)
      expect(hard).toBeLessThanOrEqual(1)
      expect(list.length).toBeLessThanOrEqual(5)
      if (list.length === 0) return
      ranked++
      expect(list[0].action).toEqual(think(view, memory).action)
      const worths = list.map(({ worth }) => worth)
      expect(worths).toEqual([...worths].sort((a, b) => b - a))
      expect(Math.min(...worths)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...worths)).toBeLessThanOrEqual(1)
      for (const { action: move } of list) expect(taroker.applyAction(state, move).ok).toBe(true)
    })
    expect(ranked).toBeGreaterThan(20)
  }, 60_000)
  it('never cheats itself into a move that is not allowed, and every game ends', () => {
    // The player of games stops at the first move that the rules refuse.
    everyBrain.forEach((brain, i) => {
      const others = [everyBrain[(i * 4 + 1) % everyBrain.length], everyBrain[(i * 7 + 3) % everyBrain.length]].map(nameOf)
      const tables = [[nameOf(brain), nameOf(brain)], [nameOf(brain), ...others]]
      expect(playGame(tables[i % 2], 500 + i).phase).toBe('gameOver')
    })
  }, 60_000)
  it.runIf(GAMES > 0)('ends every one of very many games', () => {
    for (let i = 0; i < GAMES; i++) {
      const who = Array.from({ length: 2 + (i % 3) }, (_, seat) => nameOf(everyBrain[(i * 5 + seat * (1 + (i % 4))) % everyBrain.length]))
      expect(playGame(who, 9000 + i).phase).toBe('gameOver')
    }
  }, 3_600_000)
})

describe('what a good player sees', () => {
  const turn = (hand: string, tarots: TarotId[] = [], change: Partial<Player> = {}): TarokerState => withPlayer(hold({ ...start(3, 5), turn: 0, dealer: 1 }, 0, hand, tarots), 0, () => change)
  const move = (state: TarokerState, level = 'hard'): TarokerAction => think(taroker.viewFor(state, 0), newMemory(1, { level, archetype: 'tactical' })).action

  it('keeps four cards to a flush and throws the rest away', () => {
    const action = move(turn('Kc Jc 8c 5c 3p 4s 2w'))
    expect(action.type).toBe('discard')
    expect(action.type === 'discard' && [...action.cards].sort()).toEqual(['pentagrams-3', 'swords-4', 'wands-2'])
  })
  it('throws nothing away when its last hand wins the round for sure', () => {
    let state = turn('Kc Kp Ks Qc Qp 3s 2w', [], { handsLeft: 1, discardsLeft: 2, turns: 2 })
    state = table(table(state, 1, '9c'), 2, '8c')
    state = withPlayer(withPlayer(state, 1, () => ({ handsLeft: 0, discardsLeft: 0 })), 2, () => ({ handsLeft: 0, discardsLeft: 0 }))
    expect(move(state)).toMatchObject({ type: 'play' })
  })
  it('goes on looking when what it holds cannot win any more', () => {
    let state = turn('Kc Jc 8c 5c 3p 4s 2w', [], { handsLeft: 1, discardsLeft: 1, turns: 4 })
    state = table(table(state, 1, 'Ac Ap 5c 5s'), 2, '8c')
    state = withPlayer(withPlayer(state, 1, () => ({ handsLeft: 0, discardsLeft: 0 })), 2, () => ({ handsLeft: 0, discardsLeft: 0 }))
    expect(move(state)).toMatchObject({ type: 'discard' })
  })
  it('still throws cards away with Relic of Swiftness, since the second hand comes out of what the first one leaves', () => {
    const SWIFTNESS = 63
    let [tosses, rounds] = [0, 0]
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const before = start(2, seed)
      let state = withPlayer(before, 0, ({ handsLeft, discardsLeft }) => ({ active: [{ id: SWIFTNESS }], handsLeft: handsLeft + 1, discardsLeft: discardsLeft + 1 }))
      rounds++
      for (let i = 0; i < 300 && state.phase === 'playing' && state.round === before.round; i++) {
        const [seat] = taroker.waitingFor(state)
        const view = taroker.viewFor(state, seat)
        const { action } = think(view, newMemory(seed * 100 + i, { level: 'hard', archetype: 'tactical' }))
        if (seat === 0 && action.type === 'discard') tosses++
        state = act(state, action)
      }
    }
    // It has three. Before it understood this, it threw cards away about once in three rounds.
    expect(tosses / rounds).toBeGreaterThan(1.5)
  }, 60_000)
  it('uses a Tarot on whoever stands between it and the round', () => {
    // 57 against 59, and Judgement takes 6.
    let state = turn('9c 9p 4s 3w 2c Js 7w', ['judgement'], { handsLeft: 1, discardsLeft: 0, turns: 4 })
    state = table(table(table(state, 0, 'Kc Kp Ks'), 1, '5c 5p'), 2, 'Ap Ac As 9w 9s')
    state = withPlayer(withPlayer(state, 1, () => ({ handsLeft: 0, discardsLeft: 0 })), 2, () => ({ handsLeft: 0, discardsLeft: 0 }))
    const action = move(state)
    expect(action).toMatchObject({ type: 'tarot', tarot: 'judgement', on: { seat: 2, hand: 0 } })
    act(state, action)
  })
  it('keeps its Tarots when the round is won without them', () => {
    let state = turn('Kc Kp Ks Qc Qp 3s 2w', ['judgement', 'star'], { handsLeft: 1, discardsLeft: 0, turns: 4 })
    state = table(table(state, 1, '9c'), 2, '8c')
    state = withPlayer(withPlayer(state, 1, () => ({ handsLeft: 0, discardsLeft: 0 })), 2, () => ({ handsLeft: 0, discardsLeft: 0 }))
    const action = move(state)
    expect(action).toMatchObject({ type: 'play' })
    expect(action).not.toHaveProperty('tarots')
  })
})
