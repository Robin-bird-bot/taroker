import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newAccount } from '../profile/account'
import { lockOf } from '../profile/safe'
import { newKept } from '../profile/sync'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'
import { profilesHere } from './profiles.testing'

/* Usernames and passcodes in the built game, with a real browser: nobody loses anything, three profiles on one device never
   mix, and a cookie that no script can read is enough to find them again. docs/PROFILES.md */

const COMPUTER: Size = { width: 1440, height: 900, isPhone: false }
const SIDEWAYS: Size = { width: 667, height: 331, isPhone: true }
const UPRIGHT: Size = { width: 375, height: 640, isPhone: true }

const bank = profilesHere()
let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt([bank.plugin]), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

let times = 0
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

const button = (words: string) => `(() => { const it = [...document.querySelectorAll('button')].find((each) => each.textContent.trim() === '${words}' && !each.disabled); if (it) { it.click(); return true } return false })()`
const title = (words: string) => `document.querySelector('.setup-box h2')?.textContent === '${words}'`
async function passcode(tab: Tab, code: string, name: string) {
  await tab.until(title(name), name)
  for (const digit of code) await tab.until(button(digit), `the ${digit}`)
}
/** A username and a passcode, from the window for the username on. */
async function take(tab: Tab, username: string, code = '204681') {
  await tab.press('.pass-field input')
  await tab.type(username)
  await tab.press('.pass-next')
  await passcode(tab, code, 'Pick a Passcode')
  await passcode(tab, code, 'Once More')
  await tab.until(`document.querySelectorAll('.recovery span').length === 3`, 'the recovery code')
  const recovery = await tab.run<string>(`[...document.querySelectorAll('.recovery span')].map((each) => each.textContent).join(' ')`)
  await tab.press('.pass-next')
  return recovery
}
const start = async (tab: Tab) => {
  await go(tab, '')
  await tab.press('.waker')
  await tab.until(`document.querySelector('.player-card')`, 'who is playing?')
}
const me = (tab: Tab) => tab.run<string>(`JSON.parse(localStorage.getItem('taroker.who') ?? '{}').at ?? JSON.parse(localStorage.getItem('taroker.profile')).id`)
const atHome = (tab: Tab) => tab.until(`document.querySelectorAll('.side').length === 2`, 'the first screen')
const names = (tab: Tab) => tab.run<string[]>(`[...document.querySelectorAll('.player-card > i')].map((each) => each.textContent)`)
const everything = (tab: Tab) => tab.run<string>(`JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })`)

describe.concurrent('profiles', () => {
  for (const size of [COMPUTER, UPRIGHT]) {
    walk('somebody from before keeps everything, and their secret moves into the cookie', size, async (tab) => {
      const day = Math.floor(Date.now() / 864e5)
      const [id, secret] = [(size.isPhone ? 'p' : 'c').repeat(32), 's'.repeat(32)]
      const account = newAccount(await lockOf(secret), Date.now(), day)
      const had = { tickets: 4321, cards: { 'tarot:sun': 1 }, colors: ['fiery'], color: 'fiery', looks: { own: ['golden:tarot:sun'], worn: { 'tarot:sun': 'golden' }, fresh: [] } } as const
      bank.accounts.set(id, { ...account, profile: { ...account.profile, ...had, cards: { ...had.cards }, colors: [...had.colors], looks: { own: [...had.looks.own], worn: { ...had.looks.worn }, fresh: [] } } })
      await go(tab, 'game/taroker')
      await tab.until(`localStorage.getItem('taroker.who') && JSON.parse(localStorage.getItem('taroker.profile') ?? '{}').isKnown`, 'nothing is on its way any more')
      await tab.run(`localStorage.clear(), sessionStorage.clear(), ${Object.entries({
        'taroker.profile': { ...newKept(id, 'd'.repeat(8), Date.now(), day), secret },
        'taroker.people': [{ name: 'Old Hand', character: 5, color: 2 }],
        'taroker.settings': { speed: 'fast' },
      }).map(([key, value]) => `localStorage.setItem('${key}', ${JSON.stringify(JSON.stringify(value))})`).join(', ')}; 0`)
      // The cookie of whoever was here a moment ago is not theirs.
      await tab.send('Network.clearBrowserCookies')
      await start(tab)
      await tab.until(`document.querySelector('.player-card b')?.textContent === 'Old Hand'`, 'their card has their name')
      expect((await names(tab))[0]).toBe('No username yet')
      await tab.until(`!localStorage.getItem('taroker.profile').includes('${secret}')`, 'the secret is gone from where scripts can read')
      expect(await tab.run(`document.cookie`)).toBe('')
      await tab.press('.player-card')
      await tab.until(title('Pick a Username'), 'they are asked once')
      await tab.until(button('Later'), 'Later')
      await atHome(tab)
      await go(tab, 'game/taroker')
      await tab.until(`document.querySelector('.menu .tickets')?.textContent.includes('4,321')`, 'the tickets')
      await tab.until(`document.querySelector('.plate')?.textContent.includes('Old Hand')`, 'the name')
      expect(await tab.run(`JSON.parse(localStorage.getItem('taroker.settings')).speed`)).toBe('fast')
      const { profile } = bank.accounts.get(id)!
      expect({ tickets: profile.tickets, cards: profile.cards, colors: profile.colors, color: profile.color, looks: profile.looks }).toEqual(had)
      // The next time nobody asks.
      await start(tab)
      await tab.press('.player-card')
      await atHome(tab)
    })
  }

  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT]) {
    walk('an emptied browser finds its profiles again by the cookie alone', size, async (tab) => {
      const username = `fox${size.width}`
      await start(tab)
      await tab.press('.player-card.empty')
      await tab.press('.two-ways button')
      await take(tab, username)
      await atHome(tab)
      const id = await me(tab)
      await go(tab, 'you/warot')
      await tab.press('.your-name input')
      await tab.type('Fox')
      for (let i = 0; i < 100 && (await bank.office.base.db.prepare('SELECT face FROM people WHERE profile = ?1').bind(id).first<{ face: string | null }>())?.face?.includes('Fox') !== true; i++) await new Promise((done) => setTimeout(done, 80))
      await tab.run(`localStorage.clear(), sessionStorage.clear(), 0`)
      await start(tab)
      await tab.until(`document.querySelector('.player-card > i')?.textContent === '@${username}'`, 'they are still here')
      expect(await tab.run(`document.querySelector('.player-card b').textContent`)).toBe('Fox')
      await tab.press('.player-card')
      await atHome(tab)
      expect(await me(tab)).toBe(id)
      await go(tab, 'game/warot')
      await tab.until(`document.querySelector('.plate')?.textContent.includes('Fox')`, 'with their name')
    })
  }

  walk('three profiles on one device never see anything of each other', COMPUTER, async (tab) => {
    const ids: string[] = []
    for (const [i, name] of ['ann', 'ben', 'cleo'].entries()) {
      await start(tab)
      await tab.press('.player-card.empty')
      await tab.press('.two-ways button')
      await take(tab, `${name}.3`)
      await atHome(tab)
      const id = await me(tab)
      ids.push(id)
      for (let n = 0; n < 100 && !bank.accounts.has(id); n++) await new Promise((done) => setTimeout(done, 50))
      const account = bank.accounts.get(id)!
      bank.accounts.set(id, { ...account, profile: { ...account.profile, tickets: 1000 * (i + 1) + 1, colors: i === 1 ? ['fiery'] : [] } })
      await go(tab, 'you/taroker')
      await tab.press('.your-name input')
      await tab.type(name)
      await go(tab, 'settings/taroker')
      await tab.until(button(['Slow', 'Normal', 'Fast'][i]), 'a speed')
    }
    expect(new Set(ids).size).toBe(3)
    for (const [i, name] of ['ann', 'ben', 'cleo'].entries()) {
      await start(tab)
      expect(await names(tab)).toEqual(['@ann.3', '@ben.3', '@cleo.3'])
      await tab.press(`.player-card:nth-child(${i + 1})`)
      await atHome(tab)
      await go(tab, 'game/taroker')
      await tab.until(`document.querySelector('.menu .tickets')?.textContent.includes('${i + 1},001')`, `the tickets of ${name}`)
      await tab.until(`document.querySelector('.plate')?.textContent.includes('${name}')`, name)
      await go(tab, 'settings/taroker')
      await tab.until(`[...document.querySelectorAll('[aria-pressed=true]')].some((each) => each.textContent === '${['Slow', 'Normal', 'Fast'][i]}')`, 'their own speed')
      // No fourth one.
      await start(tab)
      expect(await tab.run(`document.querySelector('.player-card.empty') === null`)).toBe(true)
    }
  })

  for (const size of [COMPUTER, SIDEWAYS]) {
    walk('always ask: the card has a lock, a link stops at the passcode, and nothing that was typed is kept', size, async (tab) => {
      const username = `owl${size.width}`
      await start(tab)
      await tab.press('.player-card.empty')
      await tab.press('.two-ways button')
      const recovery = await take(tab, username)
      await atHome(tab)
      await go(tab, 'profile/warot')
      await tab.until(button('Stay Signed In'), 'it stays signed in')
      await tab.until(button('Recovery Code'), 'the code can be seen again')
      await tab.until(`document.querySelector('.recovery')?.textContent === '${recovery.replaceAll(' ', '')}'`, 'the same code')
      await tab.until(`[...document.querySelectorAll('button')].some((each) => each.textContent.trim() === 'Back') && ${button('Back')}`, 'back')
      await tab.until(`[...document.querySelectorAll('button')].some((each) => each.textContent.trim() === 'Always Ask')`, 'now it asks')
      expect(await everything(tab)).not.toMatch(/204681/)
      expect(await everything(tab)).not.toContain(recovery)
      // As in a new window.
      await tab.run(`sessionStorage.clear(), 0`)
      await go(tab, 'decks/warot')
      await passcode(tab, '000000', 'Your Passcode')
      await tab.until(`document.querySelector('.pass-problem')?.textContent === 'That is not right'`, 'a wrong one')
      await passcode(tab, '204681', 'Your Passcode')
      await tab.until(title('Decks'), 'the page of the link')
      await tab.run(`sessionStorage.clear(), 0`)
      await start(tab)
      expect(await tab.run(`document.querySelector('.player-card > i svg') !== null`)).toBe(true)
      await tab.press('.player-card')
      await passcode(tab, '204681', 'Your Passcode')
      await atHome(tab)
    })
  }

  walk('a new passcode signs the other device out, and there everything waits until somebody signs in again', UPRIGHT, async (tab) => {
    const other = await chrome.newTab(COMPUTER)
    await start(tab)
    await tab.press('.player-card.empty')
    await tab.press('.two-ways button')
    const recovery = await take(tab, 'two.places')
    await atHome(tab)
    const id = await me(tab)
    const signIn = async (code: string) => {
      await other.press('.pass-field input')
      await other.type('two.places')
      await other.press('.pass-next')
      await passcode(other, code, 'Your Passcode')
    }
    await start(other)
    await other.press('.player-card.empty')
    await other.press('.two-ways button:nth-child(2)')
    await signIn('204681')
    await atHome(other)
    expect(await me(other)).toBe(id)
    // The first one has forgotten it, and uses the code.
    await go(tab, 'profile/taroker')
    await tab.until(button('New Passcode'), 'a new passcode')
    await passcode(tab, '555111', 'Pick a Passcode')
    await passcode(tab, '555111', 'Once More')
    await tab.until(`document.querySelector('.profile-sheet [role=status]')?.textContent.includes('signed out')`, 'it is changed')
    await start(other)
    await other.until(`document.querySelector('.player-card > i svg')`, 'the other one is signed out')
    await other.press('.player-card')
    await passcode(other, '204681', 'Your Passcode')
    await other.until(`document.querySelector('.pass-problem')?.textContent.length > 0 && document.querySelectorAll('.pass-pad button:not(:disabled)').length > 0`, 'the old one is wrong')
    await other.press('.pass-forgot')
    await other.press('.pass-field input')
    await other.type(recovery.toLowerCase())
    await other.press('.pass-next')
    await passcode(other, '777888', 'Pick a Passcode')
    await passcode(other, '777888', 'Once More')
    await other.until(`document.querySelectorAll('.recovery span').length === 3`, 'another recovery code')
    await other.press('.pass-next')
    await atHome(other)
    expect(await me(other)).toBe(id)
    expect(other.errors).toEqual([])
    await other.close()
  })

  walk('the keyboard alone is enough, and so it is without effects', COMPUTER, async (tab) => {
    await go(tab, 'game/taroker')
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ effects: 'off' })), 0`)
    await go(tab, '')
    /** Goes on with Tab until this has the focus. */
    const reach = async (selector: string) => {
      await tab.until(`document.querySelector('${selector}')`, selector)
      for (let i = 0; i < 40; i++) {
        if (await tab.run(`document.activeElement?.matches('${selector}')`)) return
        await tab.key('Tab')
      }
      throw new Error(`Tab does not get to ${selector}`)
    }
    await reach('.waker')
    await tab.key('Enter')
    await reach('.player-card.empty')
    await tab.key('Enter')
    await reach('.two-ways button')
    await tab.key('Enter')
    await reach('.pass-field input')
    await tab.type('only.keys')
    await tab.until(`!document.querySelector('.pass-next').disabled`, 'it is free')
    await tab.key('Enter')
    for (const name of ['Pick a Passcode', 'Once More']) {
      await tab.until(title(name), name)
      await tab.type('20468')
      await tab.key('Backspace')
      await tab.type('81')
    }
    await tab.until(`document.querySelectorAll('.recovery span').length === 3`, 'the recovery code')
    await reach('.pass-next')
    await tab.key('Enter')
    await atHome(tab)
  })

  for (const size of [SIDEWAYS, UPRIGHT]) {
    walk('somebody else sees what is shown, and that a part is hidden', size, async (tab) => {
      const username = `show${size.width}`
      await start(tab)
      await tab.press('.player-card.empty')
      await tab.press('.two-ways button')
      await take(tab, username)
      await atHome(tab)
      await go(tab, 'profile/taroker')
      await tab.press('.of-bots h3 button')
      await tab.until(`document.querySelector('.of-bots.hidden')`, 'it is hidden')
      await tab.until(`true`)
      const id = await me(tab)
      for (let i = 0; i < 100 && !bank.accounts.get(id)?.profile.hidden.includes('bots'); i++) await new Promise((done) => setTimeout(done, 50))
      const other = await chrome.newTab(size)
      await go(other, 'game/taroker')
      await other.until(`localStorage.getItem('taroker.who')`, 'the other one is known')
      await go(other, `profile/taroker/${username}`)
      await other.until(`document.querySelector('.sheet-username')?.textContent === '@${username}'`, 'their page')
      expect(await other.run(`document.querySelector('.of-bots').textContent`)).toBe('Against botsHidden')
      expect(await other.run(`document.querySelectorAll('.profile-page h3 button').length`)).toBe(0)
      // What is there instead of your own buttons.
      expect(await other.run(`document.querySelector('.sheet-ways').textContent`)).toBe('Add Friend')
      expect(other.errors).toEqual([])
      await other.close()
    })
  }
})
