import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { random } from '../engine/random'
import { playBotGame } from '../games/taroker/bots'
import { STANDARD } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import { staysFor } from '../ui/table/staysFor'
import { openChrome, serveBuilt, type Chrome } from './chrome.testing'

/* What a computer player says has to stay long enough to be read, while the others go on playing at the fastest speed. Until
   January 2027 the next thing that moved on the table took it away. */

let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt(), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

/** A game of four in which three computer players are about to have their turns, one after the other. */
function beforeTheirTurns(): TarokerState {
  let found: TarokerState | null = null
  playBotGame(4, 5, undefined, (state) => {
    if (!found && state.round >= 2 && state.phase === 'playing' && !state.pending && state.turn === 1 && state.tiebreak === 0) found = state
  }, undefined, { ...STANDARD, wins: 5 })
  return found!
}
/** With this luck everybody says something about everything. */
const talkative = Array.from({ length: 5000 }, (_, seed) => seed).find((seed) => random(seed)[0] < 0.002)! / 2 ** 31

describe('what a computer player says', () => {
  it.each(['full', 'off'])('stays for 2.6 seconds and 60 ms for each letter in a fast game, with effects %s', { timeout: 60_000 }, async (effects) => {
    const tab = await chrome.newTab({ width: 1440, height: 900, isPhone: false })
    await tab.open(`${site.address}#/game/taroker`)
    const data = { state: beforeTheirTurns(), order: [], closed: [] }
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ speed: 'fast', effects: '${effects}' })); localStorage.setItem('taroker.game.taroker', ${JSON.stringify(JSON.stringify({ version: 10, data }))}); 0`)
    await tab.open(`${site.address}?again#/play/taroker`)
    await tab.run(`window.bubbles = []; window.moves = 0; Math.random = () => ${talkative}
      new MutationObserver((all) => {
        for (const { addedNodes, removedNodes } of all) {
          for (const it of addedNodes) if (it.classList?.contains('reaction')) bubbles.push({ it, words: it.querySelector('span')?.textContent ?? '', from: performance.now() })
          for (const it of removedNodes) { const one = bubbles.find((each) => each.it === it); if (one) one.to = performance.now() }
        }
      }).observe(document.body, { childList: true, subtree: true }); 0`)
    await tab.until(`bubbles.some(({ to }) => to)`, 'somebody has said something', 30_000)
    const all = await tab.run<{ words: string; from: number; to?: number }[]>(`bubbles.map(({ words, from, to }) => ({ words, from, to }))`)
    for (const { words, from, to } of all) if (to) expect(to - from, words).toBeGreaterThan(staysFor(words) - 40)
    // Never two at once.
    for (const [i, { from }] of all.entries()) if (i > 0) expect(from).toBeGreaterThanOrEqual(all[i - 1].to! - 40)
    expect(tab.errors).toEqual([])
    await tab.close()
  })
})
