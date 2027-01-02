import { describe, expect, it } from 'vitest'
import { ONLINE } from './games'
import { began, MOST_LATELY, moved, stateAt } from './history'
import { Hub, tarokerBrain, warotBrain } from './hub.testing'
import { momentOf } from './room'

/** A room with one person and computer players, some way into a game. */
function inGame(game: 'taroker' | 'warot', settings: unknown, steps: number) {
  const hub = new Hub(game, 21, settings)
  const device = hub.join('Somebody Real', {}, game === 'taroker' ? tarokerBrain(3) : warotBrain(3))
  hub.say(device, { type: 'start' })
  let left = steps
  try {
    hub.play(() => {
      if (--left === 0) throw new Error('enough')
    })
  } catch (error) {
    if ((error as Error).message !== 'enough') throw error
  }
  return { hub, device }
}
const text = (value: unknown) => JSON.stringify(value)

describe('a game in a room can be played again from its beginning', () => {
  for (const [what, game, settings, steps] of [
    ['Taroker', 'taroker', {}, 350],
    ['Warot', 'warot', { players: 2 }, 350],
    ['a tournament', 'warot', { players: 4, others: 3 }, 350],
    // The end of it, where a lot has happened.
    ['a whole game of Taroker', 'taroker', {}, 9000],
  ] as const) {
    it(`${what}: to where it is, and to each of the last moves of a computer player`, () => {
      const { hub, device } = inGame(game, settings, steps)
      const { state, history } = hub.room!.play!
      expect(history!.moves.length).toBeGreaterThan(40)
      expect(text(stateAt(game, history!))).toBe(text(state))

      hub.say(device, { type: 'moves' })
      const moves = device.moves!
      expect(moves.length).toBeLessThanOrEqual(MOST_LATELY)
      // Only where to look in the log: the device has that already.
      for (const move of moves) expect(Object.keys(move).sort()).toEqual(['from', 'id', 'seat', 'to'])
      if (steps > 1000) return
      expect(moves.length).toBeGreaterThan(0)
      const moment = momentOf(hub.room!, device.key!, moves[0].id)!
      expect(moment).toMatchObject({ game, seat: hub.room!.seats.findIndex(({ kind }) => kind === 'person'), bot: { seat: moves[0].seat } })
      // It is the position the move was made in: it can be made there, and the names are gone.
      expect(ONLINE[game].apply(moment.bot!.state, moment.bot!.action).ok).toBe(true)
      expect(text(moment)).not.toContain('Somebody Real')
      expect(text(stateAt(game, moment))).toBe(text(moment.state))
    })
  }
  it('only the server gets it, and only for somebody who sits there', () => {
    const { hub, device } = inGame('warot', { players: 2 }, 120)
    expect(momentOf(hub.room!, 'somebody else', null)).toBeNull()
    const moment = momentOf(hub.room!, device.key!, 99999)!
    expect(moment.bot).toBeNull()
    hub.say(device, { type: 'badMove', id: 1, words: 'x' })
    expect(device.refusals.at(-1)).toBe('move')
  })
  it('a game from before goes on from where it is', () => {
    const { hub, device } = inGame('taroker', {}, 60)
    delete hub.room!.play!.history
    expect(momentOf(hub.room!, device.key!, null)).toMatchObject({ moves: [], bot: null })
    let left = 60
    try {
      hub.play(() => {
        if (--left === 0) throw new Error('enough')
      })
    } catch (error) {
      if ((error as Error).message !== 'enough') throw error
    }
    const { state, history } = hub.room!.play!
    expect(history!.moves.length).toBeGreaterThan(5)
    expect(text(stateAt('taroker', history!))).toBe(text(state))
  })
})

describe('the last moves', () => {
  it('are a few, each with the number of moves before it', () => {
    let history = began({})
    for (let i = 0; i < 9; i++) history = moved(moved(history, [{ type: 'a', seat: 0 }]), [{ type: 'b', seat: 1 }, { type: 'c', seat: 1 }], { seat: 1, from: i, to: i + 1, memory: null })
    expect(history.moves).toHaveLength(27)
    expect(history.lately.map(({ id, count }) => [id, count])).toEqual([10, 13, 16, 19, 22, 25].map((id) => [id, 2]))
    expect(moved(history, [])).toBe(history)
  })
  it('sorting the same hand again and again is one move', () => {
    const sorting = (seat: number, ...order: string[]) => ({ type: 'arrange', seat, order })
    let history = moved(began({}), [{ type: 'hand', seat: 0 }])
    for (const order of [['a', 'b'], ['b', 'a'], ['a', 'b']]) history = moved(history, [sorting(0, ...order)])
    history = moved(history, [sorting(1, 'c')])
    expect(history.moves).toEqual([{ type: 'hand', seat: 0 }, sorting(0, 'a', 'b'), sorting(1, 'c')])
  })
  it('a move that cannot be made any more, because a rule has changed, ends it', () => {
    const { hub } = inGame('warot', { players: 2 }, 60)
    const { start, moves } = hub.room!.play!.history!
    expect(stateAt('warot', { start, moves: [{ type: 'nonsense', seat: 0 }, ...moves] })).toBeNull()
  })
})
