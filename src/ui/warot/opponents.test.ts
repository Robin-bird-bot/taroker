import { beforeEach, describe, expect, it, vi } from 'vitest'
import { COLOR_NAMES, nameOf } from '../../engine/people'

let kept: Record<string, string>
/** Loads everything afresh, as reloading the page does. */
const reload = async () => {
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => void (kept[key] = value), removeItem: (key: string) => void delete kept[key] })
  return { ...(await import('./opponents')), ...(await import('../table/people')) }
}
beforeEach(() => void (kept = {}))

describe('the computer players at the table for a game of Warot alone', () => {
  it('is one the first time, and afterwards as many as last time', async () => {
    const table = await reload()
    table.newOpponents()
    expect(table.opponents()).toHaveLength(1)
    for (let i = 0; i < 9; i++) table.addOpponent()
    expect(table.opponents()).toHaveLength(7)
    table.removeOpponent(1)
    const again = await reload()
    again.newOpponents()
    expect(again.opponents()).toHaveLength(6)
    // The last one stays.
    for (let i = 0; i < 9; i++) again.removeOpponent(0)
    expect(again.opponents()).toHaveLength(1)
  })
  it.each(['nonsense', '-3', '99', '"2"', 'null'])('is a number of them that can be, whatever was saved: %s', async (text) => {
    kept['taroker.opponents'] = text
    const table = await reload()
    table.newOpponents()
    expect([1, 7]).toContain(table.opponents().length)
  })
  it('are somebody new each time, never like you, and no two of them alike', async () => {
    kept['taroker.opponents'] = '7'
    const { newOpponents, opponents, myPeople } = await reload()
    const seen = new Set<string>()
    for (let i = 0; i < 60; i++) {
      newOpponents()
      const all = [myPeople()[0], ...opponents()]
      // You are the Magician, which leaves six Normal characters for seven of them. Whoever is there twice says its colour.
      expect([new Set(all.map(nameOf)).size, new Set(all.map(({ color }) => color)).size]).toEqual([8, 8])
      seen.add(opponents().map(({ character }) => character).join())
    }
    expect(seen.size).toBeGreaterThan(55)
  })
  it('stay when you come back from choosing who you are, and only whoever is like you now becomes somebody else', async () => {
    kept['taroker.opponents'] = '4'
    const { newOpponents, keepOpponents, opponents, myPeople, changePerson } = await reload()
    newOpponents()
    const before = opponents()
    keepOpponents()
    expect(opponents()).toEqual(before)
    changePerson(0, { character: before[2].character, color: before[1].color })
    keepOpponents()
    const now = opponents()
    expect([now[0], now[3]]).toEqual([before[0], before[3]])
    expect([now[1].character, now[2].color]).toEqual([before[1].character, before[2].color])
    const all = [myPeople()[0], ...now]
    expect([new Set(all.map(({ character }) => character)).size, new Set(all.map(({ color }) => color)).size, all.every(({ color }) => color < COLOR_NAMES.length)]).toEqual([5, 5, true])
  })
})
