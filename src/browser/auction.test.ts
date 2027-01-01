import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newMemory } from '../games/warot/bots'
import { createGame } from '../games/warot/rules'
import { readSettings } from '../games/warot/settings'
import type { WarotState } from '../games/warot/state'
import { act } from '../games/warot/testing'
import { openChrome, serveBuilt, wait, type Chrome, type Size, type Tab } from './chrome.testing'

/* One whole round of Warot with an auction after it, in the built game and a real browser, only with a mouse or a finger. */

const SIZES: [string, Size][] = [
  ['a computer', { width: 1440, height: 900, isPhone: false }],
  ['a phone held sideways', { width: 844, height: 390, isPhone: true }],
  ['a phone held upright', { width: 390, height: 844, isPhone: true }],
]

let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt(), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

/** A game as the device keeps it: both have a Tarot, and the opening cards come next. */
function kept(): string {
  let state = createGame(['You', 'Ash'], 11, readSettings({ every: 1, deck: 20, hand: 4 }))
  for (const seat of [0, 1]) state = act(state, { type: 'pick', seat, option: 0 })
  return JSON.stringify({ version: 4, data: { state, memory: newMemory(1), order: [], haveMet: true } })
}
const stateIn = (tab: Tab) => tab.run<WarotState | null>(`JSON.parse(localStorage.getItem('taroker.game.warot'))?.data.state ?? null`)

/**
 * Looks for the next thing to press and gives it a mark. Says what it is, or null while there is nothing. `picked` and
 * `tried` keep count of what was pressed, so that it does not press the same thing for ever.
 */
const NEXT = `(() => {
  const count = (window.pressed ??= {})
  document.querySelector('[data-next]')?.removeAttribute('data-next')
  const all = (selector) => [...document.querySelectorAll(selector)].filter((it) => !it.disabled && it.getBoundingClientRect().width > 0 && !it.closest('[inert]'))
  const named = (text) => all('button').find((it) => it.textContent.trim().startsWith(text))
  const press = (what, it) => { if (!it) return null; it.setAttribute('data-next', ''); count[what] = (count[what] ?? 0) + 1; return what }
  if (all('.auc-screen')[0]) {
    if (all('.pack-card.can-pick')[0]) return press('keep', all('.pack-keep')[0]) ?? press('card in a pack', all('.pack-card.can-pick:not(.is-on)')[0])
    if (all('.auc-go-on')[0]) return press('go on', all('.auc-screen')[0])
    const pass = all('.auc-mat .auc-pass')[0]
    if (!pass) return null
    if (pass.textContent.includes('Ready')) return press('ready', pass)
    // The gems come up on a lot that is pointed at or touched.
    if ((count.gem ?? 0) < 3) return press('gem', all('.auc-quarters button').find((it) => getComputedStyle(it.parentElement).opacity === '1')) ?? press('lot', all('.auc-lot')[1])
    return press('pass', pass)
  }
  // War items stay where they are. They have a test of their own.
  if (all('[data-arm]')[0]) return press('save', named('Save'))
  if (named('Take')) return press('take', named('Take'))
  if (all('.option')[0] && !all('.option[aria-pressed=true]')[0]) return press('option', all('.option')[0])
  if (named('Ready')) return press('placed', named('Ready'))
  const on = all('button').find((it) => it.textContent.includes(' to continue'))
  if (on) return press('end of the round', on)
  // The last one, because of a tie where both stay it is the first, and then nothing would ever change.
  const answer = all('[data-answer]:not([data-answer=skip])').at(-1)
  if (answer) return press('answer', answer)
  return press('confirm', all('.confirm')[0]) ?? press('their lane', all('.lane.them[data-target] .lane-tap')[0]) ?? press('your lane', all('.lane.you[data-target] .lane-tap')[0])
})()`
/** With nothing picked yet in your turn: a card for an empty lane, else one that attacks. */
const PICK = `(() => {
  const rest = (window.turns = (window.turns ?? 0) + 1)
  const mark = (it) => { it?.setAttribute('data-next', ''); return !!it }
  // In a fan only what is not below another card can be touched.
  const onTop = (it) => { const { x, y, width, height } = it.getBoundingClientRect(); return it.contains(document.elementFromPoint(x + width / 2, Math.min(y + height / 2, innerHeight - 4))) }
  const cards = [...document.querySelectorAll('.fan-card')].filter(onTop)
  const own = [...document.querySelectorAll('.lane.you')]
  if (own.some((lane) => lane.querySelector('.lane-empty')) && cards.length > 0) return mark(cards[0])
  const able = own.filter((lane) => !lane.querySelector('.lane-empty'))
  return mark(able[rest % Math.max(1, able.length)]?.querySelector('.lane-tap'))
})()`

describe.concurrent.each(SIZES)('a round with an auction, on %s', (_, size) => {
  it.concurrent('goes from the opening cards to those of the next round', { timeout: 150_000 }, async () => {
    const tab = await chrome.newTab(size)
    const press = (selector: string) => (size.isPhone ? tab.tap(selector) : tab.press(selector))
    const done = new Set<string>()
    try {
      await tab.open(`${site.address}#/`)
      await tab.run(`localStorage.setItem('taroker.game.warot', ${JSON.stringify(kept())}); localStorage.setItem('taroker.settings', '{"effects":"calm","speed":"fast"}')`)
      await tab.go('about:blank')
      await tab.open(`${site.address}#/play/warot`)
      let state = await stateIn(tab)
      for (const end = Date.now() + 140_000; Date.now() < end && state && !(state.round > 1 && state.phase === 'playing'); state = await stateIn(tab)) {
        const what = await tab.run<string | null>(NEXT)
        if (what) done.add(what)
        else if (!(state.phase === 'placing' || (state.phase === 'playing' && state.turn === 0 && !state.pending)) || !(await tab.run<boolean>(PICK))) {
          await wait(150)
          continue
        }
        // Something can move away just before the finger comes down. Then it looks again.
        await (what === 'lot' && !size.isPhone ? tab.point('[data-next]') : press('[data-next]')).catch(() => {})
        await wait(what ? 120 : 250)
      }
      expect([state?.round, state?.phase], [...done].join()).toEqual([2, 'playing'])
      expect([...done]).toEqual(expect.arrayContaining(['their lane', 'end of the round', 'option', 'take', 'ready', 'gem', 'pass', 'placed']))
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
})
