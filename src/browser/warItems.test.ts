import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newMemory } from '../games/warot/bots'
import { newTarot } from '../games/warot/picks'
import { deal } from '../games/warot/rounds'
import type { WarotState } from '../games/warot/state'
import { having, table } from '../games/warot/testing'
import { openChrome, serveBuilt, type Chrome, type Size } from './chrome.testing'

/* Choosing War items in the built game and a real browser: two of them, a side, a number, and one that is used in the round. */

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

/** A round is about to begin, and you have five War items. */
function start(): WarotState {
  const hands = having(table({ tarots: ['sun'] }, { tarots: ['hermit', 'star'] }), { items: ['storm', 'morphing', 'revelation', 'null', 'holy'] })
  return deal({ ...hands, phase: 'between', players: hands.players.map((player) => ({ ...player, deck: player.deck.length > 20 ? player.deck : Array.from({ length: 24 }, (_, i) => ({ key: `${player.name}-${i}`, card: { rank: (['3', '5', '8', 'J'] as const)[i % 4], suit: (['cups', 'swords', 'wands'] as const)[i % 3] } })), tarots: player.tarots.map(({ id }) => newTarot(id)) })) })
}

describe.concurrent.each(SIZES)('choosing War items on %s', (_, size) => {
  it.concurrent('works with clicks alone, up to using one of them in the round', { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    const press = (selector: string) => (size.isPhone ? tab.tap(selector) : tab.press(selector))
    const stateIn = () => tab.run<WarotState | null>(`JSON.parse(localStorage.getItem('taroker.game.warot'))?.data.state ?? null`)
    try {
      await tab.open(`${site.address}#/`)
      const kept = JSON.stringify({ version: 4, data: { state: start(), memory: newMemory(1), order: [], haveMet: true } })
      await tab.run(`localStorage.setItem('taroker.game.warot', ${JSON.stringify(kept)}); localStorage.setItem('taroker.settings', '{"effects":"calm","speed":"fast"}')`)
      await tab.go('about:blank')
      await tab.open(`${site.address}#/play/warot`)
      await tab.until(`document.querySelectorAll('[data-arm]').length === 5`, 'all five are there')
      await press('[data-arm=storm]')
      await press('[data-arm=holy]')
      // There is one Battlefield at a time.
      await tab.until(`document.querySelectorAll('[data-arm][aria-pressed=true]').length === 1`, 'the other Battlefield makes way')
      await press('[data-arm=storm]')
      await press('[data-arm=morphing]')
      await press('[data-arm=revelation]')
      await press('.war-answer.yes')
      await press('[data-half=them]')
      await press('[data-choice="5"]')
      await tab.until(`JSON.parse(localStorage.getItem('taroker.game.warot')).data.state.phase === 'placing'`, 'the round begins')
      const [you, rival] = (await stateIn())!.players
      expect([you.ground ?? null, rival.ground]).toEqual([null, 'storm'])
      expect(you.plans!.map(({ id }) => id).sort()).toEqual(['morphing', 'revelation'])
      expect(you.goods!.items.toSorted()).toEqual(['holy', 'null'])
      // The cards go down, and then Morphing changes one in your hand.
      for (let lane = 0; lane < 3; lane++) {
        // The lane for the next card is outlined, as soon as everything has been turned over.
        await tab.until(`document.querySelector('.lane.you.next')?.dataset.key === 'you-${lane}'`, `lane ${lane} is next`, 20_000)
        await press(`[data-card="${(await stateIn())!.players[0].hand[2].key}"]`)
        // A mouse needs one click. With a finger the lane comes next, and then a button to be sure.
        if (!size.isPhone) continue
        await press(`.lane.you[data-target][data-key=you-${lane}] .lane-tap`)
        await press('.confirm')
      }
      await tab.until(`JSON.parse(localStorage.getItem('taroker.game.warot')).data.state.turn === 0 && document.querySelector('[data-plan=you-morphing].usable')`, 'your turn comes', 30_000)
      await press('[data-plan=you-morphing]')
      const [first] = (await stateIn())!.players[0].hand
      await press(`[data-card="${first.key}"]`)
      // A finger's first tap only makes the card large.
      if (size.isPhone) await press(`[data-card="${first.key}"]`)
      await tab.until(`!JSON.parse(localStorage.getItem('taroker.game.warot')).data.state.players[0].hand.some(({ key }) => key === ${JSON.stringify(first.key)})`, 'the card is under the deck')
      expect((await stateIn())!.turn).toBe(0)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
})
