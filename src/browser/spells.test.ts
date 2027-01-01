import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newMemory } from '../games/warot/bots'
import type { WarotState } from '../games/warot/state'
import { table, tomes } from '../games/warot/testing'
import { openChrome, serveBuilt, type Chrome, type Size } from './chrome.testing'

/* Both ways to cast a spell, in the built game and a real browser: click the tome and then the target, or drag it there. */

const SIZES: [string, Size][] = [
  ['a computer', { width: 1440, height: 900, isPhone: false }],
  ['a phone held sideways', { width: 844, height: 390, isPhone: true }],
  ['a small phone held sideways', { width: 667, height: 331, isPhone: true }],
  ['a phone held upright', { width: 390, height: 844, isPhone: true }],
  ['a small phone held upright', { width: 375, height: 640, isPhone: true }],
]

let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt(), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

const start = () =>
  tomes(table({ lanes: ['7S', '9S', 'KS'], hand: ['5S', '6P'], deck: ['4S', '5P'], mana: { red: 1, blue: 2, white: 1 } }, { lanes: ['8C', 'QC', '9C'], hand: ['3W'] }), 'firebolt summon manabolt')
const them = (lane: number) => `.lane[data-key="them-${lane}"]`
/** What lies over a lane of theirs can be let go on, and a click goes to what is in it. */
const inLane = (lane: number) => `${them(lane)} .lane-tap`

describe.concurrent.each(SIZES)('casting on %s', (_, size) => {
  it.concurrent('works with a click on the tome and one on the card, and by dragging it there', { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    const press = (selector: string) => (size.isPhone ? tab.tap(selector) : tab.press(selector))
    const stateIn = () => tab.run<WarotState | null>(`JSON.parse(localStorage.getItem('taroker.game.warot'))?.data.state ?? null`)
    const begin = async () => {
      await tab.open(`${site.address}#/`)
      const kept = JSON.stringify({ version: 4, data: { state: start(), memory: newMemory(1), order: [], haveMet: true } })
      await tab.run(`localStorage.setItem('taroker.game.warot', ${JSON.stringify(kept)}); localStorage.setItem('taroker.settings', '{"effects":"calm","speed":"fast"}')`)
      await tab.go('about:blank')
      await tab.open(`${site.address}#/play/warot`)
      await tab.until(`document.querySelectorAll('.spell-tome.usable').length === 3`)
    }
    const isUsed = (name: string) => tab.until(`![...document.querySelectorAll('.spell-tome')].some((tome) => tome.ariaLabel.startsWith(${JSON.stringify(name)}))`, `${name} is used`)
    const wounds = async () => (await stateIn())!.players[1].lanes.map((held) => held?.marks?.wounds ?? 0)
    try {
      await begin()
      await press('[data-tome=firebolt]')
      await tab.until(`document.querySelectorAll('.lane.them[data-target]').length === 3`)
      await press(inLane(1))
      await isUsed('Firebolt')
      expect(await wounds()).toEqual([0, 4, 0])

      await begin()
      await tab.drag('[data-tome=firebolt]', inLane(2))
      await isUsed('Firebolt')
      expect(await wounds()).toEqual([0, 0, 4])

      // One that needs no target is let go anywhere over the table.
      await begin()
      await tab.drag('[data-tome=summon]', '.lane.you .lane-tap')
      await isUsed('Summon')
      expect((await stateIn())!.players[0].hand).toHaveLength(3)

      // How much mana is asked after the target. Going back takes nothing.
      await begin()
      await press('[data-tome=manabolt]')
      await tab.until(`document.querySelector('.spell-open')`)
      await press(inLane(0))
      await press('[data-answer=back]')
      await tab.until(`!document.querySelector('[data-answer]')`)
      await press('[data-tome=manabolt]')
      await tab.until(`document.querySelector('.spell-open')`)
      await press(inLane(0))
      await press('[data-answer=mana-4]')
      await isUsed('Manabolt')
      expect(await wounds()).toEqual([5, 0, 0])
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
})
