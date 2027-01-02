import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GAMES, type Game } from '../data'
import { bountiesOf, weekliesOf } from '../profile/bounties'
import { newKept } from '../profile/sync'
import { tabsOf } from '../ui/door/exhibits'
import { SETUP_PAGES } from '../ui/router'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'

/* Every window of the main menus in the built game and a real browser: open it, press something, scroll, and go back. In
   December 2026 the gallery took no clicks at all, because a style meant for another screen had the same name. */

const SIZES: [string, Size][] = [
  ['a computer', { width: 1440, height: 900, isPhone: false }],
  ['a phone held sideways', { width: 844, height: 390, isPhone: true }],
  ['a phone held upright', { width: 390, height: 720, isPhone: true }],
]

let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt(), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

const at = (tab: Tab, hash: string) => tab.until(`location.hash === '${hash}'`, `the address becomes ${hash}`)
const MENU = ['Gallery', 'Decks', 'Stats', 'Shop', 'Settings'] as const
const inMenu = (name: (typeof MENU)[number]) => `.menu-more button:nth-child(${MENU.indexOf(name) + 1})`
const isPicked = (tab: Tab, selector: string, isIt = true) => tab.until(`document.querySelector('${selector}').getAttribute('aria-pressed') === '${isIt}'`)
async function goBack(tab: Tab, game: Game) {
  await tab.press('.setup-back')
  await at(tab, `#/game/${game}`)
  await tab.until(`document.querySelector('.menu')`)
}
/** Scrolls if there is more than fits, and says how much more there is. */
async function scrolls(tab: Tab, selector: string) {
  const { room, moved } = await tab.scroll(selector)
  if (room > 0) expect(moved, `${selector} scrolls`).toBeGreaterThan(0)
  return room
}

async function gallery(tab: Tab, game: Game) {
  await tab.press(inMenu('Gallery'))
  for (const [i, set] of tabsOf(game).entries()) {
    await tab.press(`.gallery-tabs button:nth-child(${i + 1})`)
    await at(tab, `#/cards/${game}/${set}`)
    const room = await scrolls(tab, '.gallery-page')
    // A few dozen cards fit at once.
    if (!['spoils', 'packs'].includes(set)) expect(room, `${set} is longer than the window`).toBeGreaterThan(0)
  }
  await tab.press('.gallery-card')
  await tab.until(`document.querySelector('.up-close')`)
  const first = await tab.run<string>(`document.querySelector('.up-close').getAttribute('aria-label')`)
  await tab.press('.gallery-arrow.right')
  await tab.until(`document.querySelector('.up-close').getAttribute('aria-label') !== ${JSON.stringify(first)}`, 'the next card comes')
  await tab.press('.up-close-card')
  await tab.until(`!document.querySelector('.up-close')`)
  await goBack(tab, game)
}
async function settings(tab: Tab, game: Game) {
  await tab.press(inMenu('Settings'))
  const calm = '.settings [aria-label="Effects"] button:nth-child(2)'
  await tab.press(calm)
  await isPicked(tab, calm)
  await scrolls(tab, '.settings .setup-page')
  await tab.press('.settings .setup-reset')
  await isPicked(tab, calm, false)
  await goBack(tab, game)
}
async function shop(tab: Tab, game: Game) {
  await tab.press(inMenu('Shop'))
  for (const sign of ['unlocks', 'packs', 'daily', 'cosmetics']) {
    await tab.press(`.shop-signs .of-${sign}`)
    await tab.until(`document.querySelector('.shop-signs .on').classList.contains('of-${sign}')`)
  }
  await tab.press('.shop-sign')
  await tab.press('.shop-keeper')
  await tab.until(`document.querySelector('.shop-says')`, 'whoever sells says something')
  await tab.press('.shop-bell')
  await goBack(tab, game)
}
async function you(tab: Tab, game: Game) {
  await tab.press('.plate')
  for (const choice of ['.who-all button:nth-child(5)', '.who-all button:nth-child(20)', '.who-colors button:nth-child(4)']) {
    await tab.press(choice)
    await isPicked(tab, choice)
  }
  await scrolls(tab, '.you .who-scroll')
  await wears(tab)
  await goBack(tab, game)
}
/** A scheme, one part in another colour, and back to the look of the player colour. The portrait is painted anew each time. */
async function wears(tab: Tab) {
  const look = () => tab.run(`document.querySelector('.who-now .sitter').style.getPropertyValue('--sheet')`)
  const old = await look()
  expect(old).toContain('table-sheet.png')
  const others = `document.querySelectorAll('.who-now .setup-choices [aria-pressed="true"]').length`
  await tab.press('.who-tabs button:nth-child(2)')
  await tab.press('.who-schemes button:nth-child(13)')
  await isPicked(tab, '.who-schemes button:nth-child(13)')
  await isPicked(tab, '.who-colors button:nth-child(5)') // Galaxy is purple
  const galaxy = await look()
  expect(galaxy).toContain('data:image/png')
  expect(await tab.run(others)).toBe(0)
  await tab.press('.who-tabs button:nth-child(3)')
  await tab.press('.who-parts button:nth-child(2)')
  await isPicked(tab, '.who-parts button:nth-child(2)')
  await tab.press('[aria-label="Turquoise"]')
  await isPicked(tab, '[aria-label="Turquoise"]')
  const own = await look()
  expect(own).toContain('data:image/png')
  expect(own).not.toBe(galaxy)
  // Any other colour comes from the wheel, and is kept when the finger lets go.
  await tab.press('.who-page > .setup-choices:not(.who-tabs) button:nth-child(2)')
  await tab.press('.color-wheel')
  await tab.until(`document.querySelector('.color-now small')`, 'a mixed color goes by the nearest name')
  expect(await look()).not.toBe(own)
  await tab.press('.who-page > .setup-choices:not(.who-tabs) button:nth-child(1)')
  await tab.press('.who-parts .who-reset')
  await tab.until(`${others} === 1`, 'the look of the player colour is back')
  expect(await look()).toBe(old)
}
async function tables(tab: Tab, game: Game) {
  // There are no rooms here, so New Table says so. That it says anything means it was pressed.
  await tab.run(`location.hash = '#/tables/${game}'`)
  await tab.press('.open-tables .setup-reset')
  await tab.until(`document.querySelector('.door-note')?.textContent`, 'New Table answers')
  await tab.press('.setup-back')
  await at(tab, `#/game/${game}`)
}
/** The table for a game of Warot alone: one more computer player, one less, another character for yourself, and Start. */
async function alone(tab: Tab) {
  const seats = (count: number) => tab.until(`document.querySelectorAll('.room-seat:not(.add)').length === ${count}`, `there are ${count} at the table`)
  await tab.press('.menu-card')
  await at(tab, '#/modes/warot/alone')
  await tab.press('.mode-card')
  await at(tab, '#/play/warot/setup')
  await seats(2)
  for (const count of [3, 4, 5, 6, 7, 8]) {
    await tab.press('.room-seat.add button')
    await seats(count)
  }
  await tab.until(`!document.querySelector('.room-seat.add')`, 'nobody else can come')
  for (const count of [7, 6, 5, 4]) {
    await tab.press('.room-seat:nth-child(3) .room-remove')
    await seats(count)
  }
  await tab.press('.room-seat:first-child .room-you')
  await tab.press('.who-all button:nth-child(5)')
  await tab.press('.setup-back')
  await seats(4)
  await tab.press('.room-start')
  await tab.until(`document.querySelectorAll('.crowd li').length === 3`, 'a tournament of four begins')
  await tab.press('.overlay-menu')
  await tab.press('.menu-panel button:nth-of-type(4)')
  await at(tab, '#/game/warot')
  // It is still there.
  await tab.press('.menu-card')
  await tab.press('.leave-panel .go')
  await tab.until(`document.querySelectorAll('.crowd li').length === 3`, 'the tournament goes on')
}
/** Every question mark on a page: its text comes, lies whole on the screen beside it, and goes again. */
async function asks(tab: Tab, isPhone: boolean) {
  const many = await tab.run<number>(`(() => { const all = [...document.querySelectorAll('.question-mark')]; all.forEach((it, i) => it.id = 'ask-' + i); return all.length })()`)
  for (let i = 0; i < many; i++) {
    await (isPhone ? tab.tap(`#ask-${i}`) : tab.point(`#ask-${i}`))
    await tab.until(`document.querySelectorAll('.question-tip').length === 1`, `question mark ${i} answers`)
    await tab.run(`new Promise((done) => setTimeout(done, 130))`)
    const { box, mark, screen } = await tab.run<Record<'box' | 'mark' | 'screen', number[]>>(`(() => {
      const sides = (it) => { const { left, top, right, bottom } = it.getBoundingClientRect(); return [left, top, right, bottom] }
      return { box: sides(document.querySelector('.question-tip')), mark: sides(document.querySelector('#ask-${i}')), screen: [innerWidth, innerHeight] }
    })()`)
    expect(box[0] >= 0 && box[1] >= 0 && box[2] <= screen[0] && box[3] <= screen[1], `the text of question mark ${i} is on the screen: ${box}`).toBe(true)
    expect(box[0] < mark[2] && box[2] > mark[0] && box[1] < mark[3] && box[3] > mark[1], `it covers question mark ${i}`).toBe(false)
    await (isPhone ? tab.tap(`#ask-${i}`) : tab.point('.setup-back'))
    await tab.until(`!document.querySelector('.question-tip')`, `the text of question mark ${i} goes`)
  }
  return many
}
/** The settings of a game, page by page, with every question mark. In Warot one is changed, which the next game then goes by. */
async function rules(tab: Tab, game: Game, isPhone: boolean) {
  let marks = 0
  const open = async (path: string) => {
    await tab.run(`location.hash = '#/play/${game}/setup${path}'`)
    await tab.until(`document.querySelector('.setup-back')`)
  }
  for (const page of SETUP_PAGES[game]) {
    await open(`/${page}`)
    await at(tab, `#/play/${game}/setup/${page}`)
    await tab.until(`document.querySelector('.setup-page') || document.querySelector('.setup-window')`)
    marks += await asks(tab, isPhone)
  }
  await tab.run(`location.hash = '#/settings/${game}'`)
  await tab.until(`document.querySelector('.settings .question-mark')`)
  marks += await asks(tab, isPhone)
  expect(marks).toBeGreaterThan(game === 'warot' ? 8 : 12)
  if (game === 'taroker') return
  await open('')
  await tab.press('.setup-reset')
  await at(tab, '#/play/warot/setup/settings')
  await tab.press('.setup-window')
  await at(tab, '#/play/warot/setup/rules')
  const hand = `[...document.querySelectorAll('.setup-page > *')].find((row) => row.textContent.startsWith('Cards in hand'))`
  await tab.until(hand)
  await tab.run(`[...${hand}.querySelectorAll('button')].at(-1).id = 'more'`)
  await tab.press('#more')
  await tab.press('#more')
  await tab.until(`${hand}.textContent.includes('9')`, 'nine cards in hand')
  await tab.press('.setup-back')
  await tab.press('.setup-back')
  await at(tab, '#/play/warot/setup')
  await tab.press('.room-start')
  await tab.until(`Object.values(localStorage).some((kept) => kept.includes('"hand":9') && kept.includes('"lanes"'))`, 'the game has nine cards in a hand')
}
/** Into a game and out again, on the same page, so that whatever the game leaves behind is still there. */
async function afterGame(tab: Tab, game: Game) {
  await tab.press('.menu-card')
  await tab.press('.mode-card')
  await tab.press(game === 'taroker' ? '.setup-window.ready' : '.room-start')
  await tab.until(`document.querySelector('.${game}-table')`, 'the game starts')
  await tab.run(`new Promise((done) => setTimeout(done, 1500))`)
  await tab.run(`location.hash = '#/game/${game}'`)
  await gallery(tab, game)
}

/** A finished bounty is collected on the board, after which its number in the menu is gone. */
async function bounties(tab: Tab, game: Game) {
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5)
  const { id, times, pay } = bountiesOf(day)[0]
  const week = weekliesOf(day)[1]
  const kept = newKept('p'.repeat(32), 'd'.repeat(8), Date.now(), day)
  kept.copy.board.counts = { [id]: times }
  kept.copy.weekly.counts = { [week.id]: week.times }
  await tab.run(`localStorage.setItem('taroker.profile', ${JSON.stringify(JSON.stringify(kept))}), location.reload()`)
  await tab.until(`document.querySelector('.menu-purse em')?.textContent === '2' && document.querySelector('.menu-purse .new-mark')`, 'two are ready in the menu, and there are new ones')
  const balance = `+document.querySelector('.tickets.mine b').textContent`
  const before = await tab.run<number>(balance)
  // The first one is Friends.
  await tab.press('.menu-purse button:nth-of-type(2)')
  await at(tab, `#/bounties/${game}`)
  await tab.press('.of-week .bounty-foot button')
  await tab.until(`document.querySelector('.of-week .bounty-stamp')`, 'the one of the week is paid')
  expect(await tab.run(balance)).toBe(before + week.pay)
  await tab.press('.bounty-board:not(.of-week) .bounty-foot button')
  await tab.until(`document.querySelectorAll('.bounty-stamp').length === 2`, 'and the one of the day')
  expect(await tab.run(balance)).toBe(before + week.pay + pay)
  await scrolls(tab, '.bounty-boards')
  await goBack(tab, game)
  await tab.until(`!document.querySelector('.menu-purse em')`, 'nothing is left to collect, and nothing is new')
  await tab.press('.menu-purse button:nth-of-type(3)')
  await at(tab, `#/leaders/${game}`)
  await goBack(tab, game)
}
/** What is new, from the corner. The arrow is there for somebody from before, until they have looked. */
async function news(tab: Tab, game: Game) {
  const kept = newKept('n'.repeat(32), 'd'.repeat(8), Date.now(), Math.floor(Date.now() / 864e5))
  await tab.run(`localStorage.setItem('taroker.profile', ${JSON.stringify(JSON.stringify({ ...kept, copy: { ...kept.copy, seen: '' } }))}), location.reload()`)
  await tab.until(`document.querySelector('.version-new')`, 'the arrow points at the version')
  await tab.press('.version-tag')
  await at(tab, `#/news/${game}`)
  await tab.until(`document.querySelectorAll('.news li').length > 0`, 'there is something to read')
  await goBack(tab, game)
  await tab.until(`document.querySelector('.version-tag') && !document.querySelector('.version-new')`, 'the arrow is gone')
}
/** Both choices of modes. What comes later does nothing. */
async function modes(tab: Tab, game: Game) {
  for (const [card, who] of [['.menu-card', 'alone'], ['.menu-card + .menu-card', 'friends']] as const) {
    await tab.press(card)
    await at(tab, `#/modes/${game}/${who}`)
    await tab.press('.mode-card:nth-child(3)')
    await at(tab, `#/modes/${game}/${who}`)
    await goBack(tab, game)
  }
}

const WALKS: [string, (tab: Tab, game: Game) => Promise<void>][] = [
  ['the gallery: every tab, a card and the next one', gallery],
  ['the settings: one changed, and reset', settings],
  ['the shop: its three signs, a bell, and whoever sells', shop],
  ['the bounty board: one collected', bounties],
  ['what is new, and the arrow that points at it', news],
  ['the modes, alone and with friends', modes],
  ['the character picker: a character and a color', you],
  ['the open tables: a new one', tables],
  ['the gallery again after a game', afterGame],
]
describe.concurrent.each(SIZES)('on %s', (_, size) => {
  describe.concurrent.each([...GAMES])('%s', (game) => {
    it.concurrent.each(WALKS)('%s', { timeout: 120_000 }, async (_, walk) => {
      const tab = await chrome.newTab(size)
      try {
        await tab.open(`${site.address}#/game/${game}`)
        await walk(tab, game)
        expect(tab.errors).toEqual([])
      } finally {
        await tab.close()
      }
    })
  })
  it.concurrent.each([...GAMES])('the settings of a game of %s, with every question mark', { timeout: 120_000 }, async (game) => {
    const tab = await chrome.newTab(size)
    try {
      await tab.open(`${site.address}#/game/${game}`)
      await rules(tab, game, size.isPhone)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
  it.concurrent('the table for a game of Warot alone', { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    try {
      await tab.open(`${site.address}#/game/warot`)
      await alone(tab)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
})
