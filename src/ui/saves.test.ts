import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseMove } from '../games/taroker/bots'
import { taroker } from '../games/taroker/rules'
import { STANDARD } from '../games/taroker/settings'

/** A browser's storage, as far as the game uses it. */
function fakeStorage(kept: Record<string, string>) {
  return {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => void (kept[key] = value),
    removeItem: (key: string) => void delete kept[key],
  }
}
let kept: Record<string, string>
/** Loads the stores afresh, as reloading the page does. */
const reload = async () => {
  vi.resetModules()
  vi.stubGlobal('localStorage', fakeStorage(kept))
  return { taroker: await import('./taroker/store'), warot: await import('./warot/store'), saves: await import('./saves') }
}
beforeEach(() => {
  kept = {}
})

describe('saving', () => {
  it('keeps a game after every move, and goes on from there after a reload', async () => {
    const before = await reload()
    before.taroker.newGame(2, { ...STANDARD, handSize: 9, burdens: 'rare' }, 7)
    for (let i = 0; i < 4; i++) {
      const { state } = JSON.parse(kept['taroker.game.taroker']).data
      const [seat] = taroker.waitingFor(state)
      const action = chooseMove(taroker.viewFor(state, seat))
      const result = taroker.applyAction(state, action)
      expect(before.taroker.act(action)).toBe(true)
      if (result.ok) expect(JSON.parse(kept['taroker.game.taroker']).data.state).toEqual(result.state)
    }
    const saved = kept['taroker.game.taroker']
    const after = await reload()
    // The game that was read back plays on, and is saved again.
    after.taroker.arrangeHand([])
    expect(kept['taroker.game.taroker']).toBe(saved)
  })
  it('keeps both games apart', async () => {
    const { taroker, warot } = await reload()
    taroker.newGame(1, STANDARD, 3)
    warot.newGame(3)
    warot.leaveGame()
    expect(Object.keys(kept).filter((key) => key.startsWith('taroker.game.'))).toEqual(['taroker.game.taroker'])
  })
  it.each([
    ['an older version', '{"version":0,"data":{}}'],
    ['a damaged one', '{"version":1,"data":{"state":{"players":[]}}}'],
    ['nonsense', 'oops'],
  ])('drops %s with a message, never a crash', async (_, text) => {
    kept = { 'taroker.game.taroker': text, 'taroker.game.warot': text }
    const { taroker, warot, saves } = await reload()
    expect(kept).toEqual({})
    expect(taroker.act({ type: 'nextRound' })).toBe(false)
    expect(warot.act({ type: 'nextRound' })).toBe(false)
    expect(saves.droppedSaves()).toEqual(expect.arrayContaining(['taroker', 'warot']))
    saves.forgetDropped()
    expect(saves.droppedSaves()).toEqual([])
  })
  it('works without storage', async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', undefined)
    const { newGame, act } = await import('./taroker/store')
    newGame(1, STANDARD, 3)
    expect(act({ type: 'nextRound' })).toBe(false)
  })
})
