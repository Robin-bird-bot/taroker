import { expect, it } from 'vitest'
import { taroker } from '../../games/taroker/rules'
import { STANDARD } from '../../games/taroker/settings'
import { start } from '../../games/taroker/testing'
import { sceneOf, undealt } from './sight'
import { isUnseen, newGame, seen } from './store'

it('knows when the first round of a new game still has to be dealt on the table', () => {
  expect(isUnseen(0)).toBe(false)
  newGame(2, { ...STANDARD, burdens: 'off' }, 7)
  expect([isUnseen(0), isUnseen(1)]).toEqual([false, true])
  seen()
  expect(isUnseen(1)).toBe(false)
})
it('starts that from a table with no cards and no Constellation on it', () => {
  const scene = sceneOf(taroker.viewFor(start(3), 0))
  const before = undealt(scene)
  expect([before.hand, before.tarots, before.isSkyHidden, before.isUndealt]).toEqual([[], [], true, true])
  expect(scene.hand.length).toBeGreaterThan(0)
})
