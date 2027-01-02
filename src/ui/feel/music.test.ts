import { beforeEach, expect, it, vi } from 'vitest'

const played: string[] = []
const tell: (() => void)[] = []
let isAllowed = false
vi.mock('./sound', () => ({ audio: () => (isAllowed ? {} : null), onAudio: (act: () => void) => void tell.push(act), quietly: (make: () => unknown) => make() }))
vi.mock('./player', () => ({
  playerFor: () => ({ play: (piece: string, mix: object) => void played.push(`${piece}: ${Object.keys(mix).join(' ')}`), stop: () => void played.push('stop'), setVolume() {}, duck() {}, unduck() {} }),
}))
const { playMusic, musicOfShop, musicOfSide, musicOfSky } = await import('./music')
const { updateSettings } = await import('../settings')

beforeEach(() => void (played.length = 0))

it('waits until the browser allows sound, and then plays what the screen wants by then', () => {
  musicOfSide(null)
  playMusic('menu-warot')
  expect(played).toEqual([])
  isAllowed = true
  for (const each of tell) each()
  expect(played).toEqual(['menu-warot: menu-warot'])
})
it('goes on when the next screen wants the same', () => {
  playMusic('menu-warot')
  expect(played).toEqual([])
})
it('grows with the Constellation, only at Taroker’s table, and starts small in the next game', () => {
  musicOfSky('planet')
  playMusic('table-taroker')
  musicOfSky('planet')
  musicOfSky('anomaly')
  musicOfSky('basic')
  playMusic('table-warot')
  expect(played).toEqual(['table-taroker: table-taroker', 'table-taroker: table-taroker table-rising table-cosmic', 'table-taroker: table-taroker', 'table-warot: table-warot'])
})
it('the shop has a tune of its own over the menu, until somebody leaves it', () => {
  playMusic('menu-taroker')
  played.length = 0
  const close = musicOfShop('taroker')
  expect(played).toEqual(['menu-taroker: menu-taroker shop-taroker'])
  close()
  expect(played.at(-1)).toBe('menu-taroker: menu-taroker')
  // Whoever goes from the shop straight to a table is not taken back to the menu.
  const leave = musicOfShop('warot')
  playMusic('table-warot')
  leave()
  expect(played.at(-1)).toBe('table-warot: table-warot')
})
it('is silent at 0, apart from the sounds, and comes back', () => {
  updateSettings({ sound: 0 })
  expect(played).toEqual([])
  updateSettings({ music: 0 })
  playMusic('menu-taroker')
  expect(new Set(played)).toEqual(new Set(['stop']))
  updateSettings({ music: 40 })
  expect(played.at(-1)).toBe('menu-taroker: menu-taroker')
})
