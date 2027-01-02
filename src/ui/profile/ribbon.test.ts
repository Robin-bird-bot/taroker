import { describe, expect, it } from 'vitest'
import { standOf } from './befriend'
import { freeSpot } from './ribbon'

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height })
const RIBBON = { width: 200, height: 50, top: 0 }

describe('where the ribbon goes', () => {
  it('the middle, if nothing is there or everything is lower down', () => {
    expect(freeSpot(RIBBON, 1000, [])).toBe(400)
    expect(freeSpot(RIBBON, 1000, [box(300, 50, 400, 200)])).toBe(400)
  })
  it('beside the cards, as near to the middle as it can', () => {
    const left = freeSpot(RIBBON, 1000, [box(300, 20, 250, 200)])
    expect(left).toBeGreaterThanOrEqual(550)
    expect(left).toBeLessThan(560)
    expect(freeSpot(RIBBON, 1000, [box(450, 20, 550, 200)])).toBeLessThanOrEqual(250)
  })
  it('rather on a button than on a card', () => {
    const left = freeSpot(RIBBON, 500, [box(0, 0, 260, 100)], [box(300, 0, 200, 40)])
    expect(left).toBeGreaterThanOrEqual(260)
  })
  it('never leaves the screen, also when it is as wide as that', () => {
    expect(freeSpot(RIBBON, 180, [box(0, 0, 50, 50)])).toBe(0)
    expect(freeSpot(RIBBON, 420, [box(0, 0, 215, 50)])).toBe(220)
  })
})

describe('what stands beside a friend', () => {
  const now = new Date(2027, 0, 10, 15).getTime()
  const friend = (more: object) => ({ username: 'ben', face: null, bell: true, isOnline: false, doing: null, seen: null, ...more })
  it('what they do', () => {
    const on = (doing: object) => standOf(friend({ isOnline: true, doing }), now)
    expect([on({ at: 'menu' }), on({ at: 'alone', game: 'warot' }), on({ at: 'playing', game: 'taroker' }), on({ at: 'table', game: 'warot' }), on({ at: 'watching', game: 'warot' })]).toEqual(['In the menu', 'Playing Warot', 'Playing Taroker', 'Open table in Warot', 'Watching Warot'])
  })
  it('when they were last there', () => {
    const ago = (minutes: number) => standOf(friend({ seen: now - minutes * 60_000 }), now)
    expect([ago(0), ago(59), ago(60), ago(23 * 60 + 59), ago(24 * 60), ago(40 * 60), ago(3 * 1440), ago(100 * 1440)]).toEqual(['1 min ago', '59 min ago', '1 h ago', '23 h ago', 'yesterday', '2 days ago', '3 days ago', 'a while ago'])
    expect(standOf(friend({}), now)).toBe('Offline')
  })
})
