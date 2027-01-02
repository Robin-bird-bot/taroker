import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { NAME_COLORS } from '../profile/colors'
import { hasEyes } from '../ui/feel/dyes/eyes'
import type { Profile } from '../profile/profile'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'
import { profilesHere } from './profiles.testing'

/* The special colors of a name in the built game, with a real browser: bought in the shop, worn under You, seen in the menu,
   and standing still when nothing may move. */

const COMPUTER: Size = { width: 1440, height: 900, isPhone: false }
const SIDEWAYS: Size = { width: 667, height: 331, isPhone: true }
const UPRIGHT: Size = { width: 375, height: 640, isPhone: true }

const bank = profilesHere()
let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt([bank.plugin]), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

/** Somebody with this in their profile, on the server. */
async function somebody(tab: Tab, has: Partial<Profile>) {
  await tab.open(`${site.address}#/game/warot`)
  const id = await tab.run<string>(`JSON.parse(localStorage.getItem('taroker.profile')).id`)
  for (let i = 0; i < 100 && !bank.accounts.has(id); i++) await new Promise((done) => setTimeout(done, 50))
  const account = bank.accounts.get(id)!
  bank.accounts.set(id, { ...account, profile: { ...account.profile, ...has } })
  return () => bank.accounts.get(id)!.profile
}
let times = 0
/** As if the page was loaded anew. */
const go = (tab: Tab, where: string) => tab.open(`${site.address}?${++times}#/${where}`)
const walk = (name: string, size: Size, act: (tab: Tab) => Promise<void>) =>
  it.concurrent(`${name} (${size.width} x ${size.height})`, { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    try {
      await act(tab)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })

describe.concurrent('special name colors', () => {
  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT]) {
    walk('one is bought, put on, and seen in the menu', size, async (tab) => {
      const profile = await somebody(tab, { tickets: 3100, tasks: { 'pentagrams.0': 250, 'pentagrams.1': 50, 'pentagrams.2': 30, 'cups.0': 30, 'cups.2': 4 } })
      await go(tab, 'shop/warot')
      await tab.press('.shop-signs .of-unlocks')
      await tab.until(`document.querySelectorAll('.unlock').length === 10`, 'five of Warot, two of both and three for Ranked')
      await tab.until(`document.querySelector('.shop-top .tickets').textContent.includes('3,100')`, 'the tickets are there')
      const choose = async (color: string) => {
        await tab.run(`document.querySelector('[data-color=${color}]').scrollIntoView({ block: 'center' }); 0`)
        await tab.press(`[data-color=${color}]`)
      }
      const said = (words: string) => tab.until(`document.querySelector('.shop-says [role=status]')?.textContent.includes('${words}')`, words)
      await choose('cups')
      await said('You are at 30 of 250, 0 of 50 and 4 of 30. Only Hard bots count. Then it is yours for 3,000.')
      expect(await tab.run(`document.querySelector('.shop-buy') === null`)).toBe(true)
      await choose('pinkd')
      await said('A prize for Ranked. It is not for sale.')
      await choose('pentagrams')
      await tab.press('.shop-buy')
      await tab.until(`document.querySelector('[data-color=pentagrams] [aria-label=Yours]')`, 'it is theirs')
      expect([profile().tickets, profile().colors, profile().color]).toEqual([100, ['pentagrams'], null])

      await go(tab, 'you/warot')
      await tab.press('.who-colors [aria-label=Pentagrams]')
      await tab.until(`document.querySelector('.who-pictures .own-banner')`, 'its banner hangs there')
      await go(tab, 'game/warot')
      await tab.until(`document.querySelector('.menu .dyed') && document.querySelector('.menu .aura')`, 'the name and what is around the character')
      expect(profile().color).toBe('pentagrams')
    })
  }
  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT]) {
    walk('a golden Tarot is put on and taken off under You, and has a red mark until then', size, async (tab) => {
      const profile = await somebody(tab, { looks: { own: ['golden:tarot:emperor', 'golden:wtarot:sun'], worn: {}, fresh: ['golden:tarot:emperor'] } })
      await go(tab, 'you/taroker')
      await tab.until(`document.querySelector('.who-tabs .new-mark')`, 'there is something new')
      await tab.press('.who-tabs button:nth-child(4)')
      await tab.until(`document.querySelectorAll('.golden-cards button').length === 2`, 'both are there')
      const emperor = '.golden-cards [data-card=emperor]'
      const plain = await tab.run(`document.querySelector('${emperor} img').src`)
      await tab.press(emperor)
      await tab.until(`document.querySelector('${emperor}').getAttribute('aria-pressed') === 'true' && !document.querySelector('.new-mark')`, 'it is golden, and nothing is new')
      await tab.until(`document.querySelector('${emperor} img').src !== ${JSON.stringify(plain)}`, 'its picture is golden')
      for (let i = 0; i < 100 && !profile().looks.worn['tarot:emperor']; i++) await new Promise((done) => setTimeout(done, 50))
      expect(profile().looks).toMatchObject({ worn: { 'tarot:emperor': 'golden' }, fresh: [] })
      await tab.press(emperor)
      await tab.until(`document.querySelector('${emperor}').getAttribute('aria-pressed') === 'false'`, 'it is as before')
    })
  }
  walk('every one of them draws its name, its eyes and what is around a character', COMPUTER, async (tab) => {
    const profile = await somebody(tab, { colors: NAME_COLORS.map(({ id }) => id) })
    await go(tab, 'you/warot')
    for (const { id, name } of NAME_COLORS) {
      await tab.press(`.who-colors [aria-label="${name}"]`)
      await tab.until(`document.querySelector('.who-colors [aria-label="${name}"]').getAttribute('aria-pressed') === 'true'`, `${id} is on`)
      const isDrawn = `[...document.querySelectorAll('.aura, .own-banner')].filter((canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0)).length >= 2`
      await tab.until(isDrawn, `${id} is drawn`)
      if (hasEyes(id)) await tab.until(`getComputedStyle(document.querySelector('.who-picker .gaze')).getPropertyValue('--eyes').includes('blob:')`, `${id} has eyes`)
      await tab.until(`getComputedStyle(document.querySelector('.who-picker .dyed')).getPropertyValue('--tile') !== ''`, `${id} colors the name`)
    }
    for (let i = 0; i < 60 && profile().color !== NAME_COLORS.at(-1)!.id; i++) await new Promise((done) => setTimeout(done, 50))
    expect(profile().color).toBe(NAME_COLORS.at(-1)!.id)
  })
  walk('with Effects off the plain color stands in, and nothing moves', UPRIGHT, async (tab) => {
    await somebody(tab, { colors: ['hexed'], color: 'hexed' })
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ effects: 'off' })); 0`)
    await go(tab, 'game/warot')
    await tab.until(`document.querySelector('.menu b > span')?.style.color`, 'a plain color')
    expect(await tab.run(`document.querySelectorAll('.dyed, .aura, .gaze, .coat, .framed').length`)).toBe(0)
  })
})
