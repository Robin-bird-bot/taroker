import { describe, expect, it } from 'vitest'
import type { PlayingCard } from '../../engine/cards'
import { chooseMove, newMemory, playBotGame, watch, type Memory } from './bots'
import { createGame, legalActions, warot } from './rules'
import { DECK_SIZE, type WarotState } from './state'

const GAMES = 1000

describe(`${GAMES} bot-only games`, () => {
  it('all finish, never lose or copy a card, and are not too long', () => {
    const rounds: number[] = []
    const turns: number[] = []
    for (let i = 1; i <= GAMES; i++) {
      const game = playBotGame(i * 7919)
      expect(game.phase).toBe('gameOver')
      for (const { deck, hand, lanes, lost } of game.players) {
        const keys = [...deck, ...hand, ...lanes.flatMap((held) => held ?? []), ...lost].map(({ key }) => key)
        expect(new Set(keys).size).toBe(DECK_SIZE)
        expect(keys).toHaveLength(DECK_SIZE)
      }
      rounds.push(game.round)
      turns.push(game.turns)
    }
    const average = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length
    expect(average(rounds)).toBeGreaterThan(4)
    expect(average(rounds)).toBeLessThan(9)
    expect(average(turns)).toBeLessThan(150)
  }, 60_000)

  it('only ever wait for someone who has something they may do', () => {
    for (let i = 1; i <= 40; i++) {
      playBotGame(i * 31, (state) => {
        for (const seat of [0, 1]) expect(legalActions(state, seat).length > 0).toBe(warot.waitingFor(state).includes(seat))
        // Saved as text and read back, it is the same game.
        expect(JSON.parse(JSON.stringify(state))).toEqual(state)
      })
    }
  })
  it('are the same every time for the same seed', () => {
    expect(playBotGame(42)).toEqual(playBotGame(42))
  })
})

describe('a bot', () => {
  const lane = (card: PlayingCard, key: string) => ({ key, card, faceUp: false })
  const state: WarotState = {
    ...createGame(['Ash', 'You'], 9),
    phase: 'playing',
    turn: 0,
    opening: [3, 3],
  }
  state.players = [
    { ...state.players[0], hand: [], lanes: [lane({ suit: 'cups', rank: '9' }, 'a'), lane({ suit: 'cups', rank: '4' }, 'b'), null] },
    { ...state.players[1], lanes: [lane({ suit: 'swords', rank: 'K' }, 'c'), lane({ suit: 'swords', rank: '8' }, 'd'), null] },
  ]
  const remembering = (known: Memory['known']): Memory => ({ ...newMemory(1), known, read: state.log.length })

  it('attacks a card it remembers and can beat', () => {
    const memory = remembering({ 0: { suit: 'swords', rank: 'K' }, 1: { suit: 'swords', rank: '8' } })
    for (let seed = 0; seed < 30; seed++) {
      expect(chooseMove(warot.viewFor(state, 0), { ...memory, seed }).action).toMatchObject({ type: 'attack', lane: 0, target: 1 })
    }
  })
  it('remembers what a fight showed, and forgets sometimes', () => {
    const fought = warot.applyAction(state, { type: 'attack', seat: 0, lane: 1, target: 0 })
    if (!fought.ok) throw new Error(fought.reason)
    const view = warot.viewFor(fought.state, 0)
    expect(watch(remembering({}), view).known).toEqual({ 0: { suit: 'swords', rank: 'K' } })

    const later = { ...view, pending: null, log: [...view.log, { type: 'draw' as const, seat: 0 }] }
    const kept = (recall: number) =>
      Array.from({ length: 400 }, (_, seed) => watch({ seed, known: { 0: { suit: 'swords', rank: 'K' } }, read: view.log.length }, later, recall))
        .filter(({ known }) => known[0]).length
    expect([kept(1), kept(0)]).toEqual([400, 0])
    expect(kept(0.85)).toBeGreaterThan(300)
    expect(kept(0.85)).toBeLessThan(380)
  })
  it('forgets a card that was used, because it is something else now', () => {
    const view = warot.viewFor(state, 0)
    const after = { ...view, log: [...view.log, { type: 'ability' as const, seat: 1, lane: 0, ability: 'two' }] }
    expect(watch(remembering({ 0: { suit: 'swords', rank: '2' } }), after).known).toEqual({})
  })
  it('is only ever given its own view', () => {
    expect(JSON.stringify(warot.viewFor(state, 0))).not.toContain('"K"')
  })
})
