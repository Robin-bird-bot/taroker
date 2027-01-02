import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newDevice } from '../profile/signing.testing'
import { openChrome, serveBuilt, wait, type Chrome, type Size, type Tab } from './chrome.testing'
import { PRETEND_LINE, profilesHere } from './profiles.testing'

/* Friends in the built game, with a real browser: two people find each other, see what the other one does, and hear when they
   come. docs/PROFILES.md, "Friends" */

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
/** Every test has people of its own. */
const walk = (name: string, size: Size, act: (open: () => Promise<Tab>, x: string) => Promise<void>) =>
  it.concurrent(`${name} (${size.width} x ${size.height})`, { timeout: 120_000 }, async () => {
    const tabs: Tab[] = []
    const open = async () => {
      const tab = await chrome.newTab(size)
      await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: PRETEND_LINE })
      tabs.push(tab)
      return tab
    }
    try {
      await act(open, `.${(++times).toString(36)}${size.width}`)
      for (const tab of tabs) expect(tab.errors).toEqual([])
    } finally {
      await Promise.all(tabs.map((tab) => tab.close()))
    }
  })

const ID = (username: string) => username.replace(/[^a-z0-9]/g, '').padEnd(32, 'q').slice(0, 32)
/** Somebody with a username who is not in any browser yet. */
async function person(username: string, name: string) {
  const device = newDevice(bank.office)
  const id = ID(username)
  await device.ask('/here', { bring: [{ id }] })
  await device.ask('/username', { id, username, passcode: '204681' })
  await device.ask('/face', { id, person: { name, character: 4, color: 3 }, settings: null })
  const connect = async (doing: object) => {
    const line = bank.office.street.connect(id, username)
    await line.say({ type: 'hello', doing } as never)
    return line
  }
  return { id, username, ask: (path: string, other: string) => device.ask(`/friends/${path}`, { id, username: other }), connect }
}
/** They sign in in this browser. */
async function signIn(tab: Tab, username: string, where: string) {
  // From a page without the game, which would still be finding out who is here.
  await tab.send('Page.navigate', { url: `${site.address}manifest.webmanifest` })
  await tab.until(`location.pathname === '/manifest.webmanifest' && document.readyState === 'complete'`, 'a page without the game')
  await tab.run(`fetch('/api/profile/sign-in', { method: 'POST', body: JSON.stringify({ username: '${username}', passcode: '204681' }) }).then((answer) => answer.json()).then(({ profile }) => {
    localStorage.clear(), sessionStorage.clear()
    localStorage.setItem('taroker.who', JSON.stringify({ at: profile.id, home: profile.id, list: [profile] }))
    localStorage.setItem('taroker.people', JSON.stringify([profile.face]))
  })`)
  await go(tab, where)
}
const button = (words: string, inside = 'body') => `(() => { const it = [...document.querySelectorAll('${inside} button')].find((each) => each.textContent.trim() === '${words}' && !each.disabled); if (it) { it.click(); return true } return false })()`
const part = (name: string) => `[...document.querySelectorAll('.friends-page section')].filter((each) => each.querySelector('h3').textContent.startsWith('${name}')).flatMap((each) => [...each.querySelectorAll('.friend-row')].map((row) => row.textContent)).join()`
const ribbon = `(document.querySelector('.friend-ribbon')?.textContent ?? '')`
const together = async (one: Awaited<ReturnType<typeof person>>, two: Awaited<ReturnType<typeof person>>) => {
  await one.ask('add', two.username)
  await two.ask('accept', one.username)
}

describe.concurrent('friends', () => {
  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT]) {
    walk('two people become friends and see what the other one does', size, async (open, x) => {
      const [ann, ben] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben')]
      const [a, b] = [await open(), await open()]
      await Promise.all([signIn(a, ann.username, 'friends/taroker'), signIn(b, ben.username, 'game/warot')])
      await a.press('.friend-add input')
      await a.type(`@${ben.username.toUpperCase()}`)
      await a.key('Enter')
      await a.until(`document.querySelector('.friend-add input').placeholder === 'Asked @${ben.username}'`, 'they were asked')
      await a.until(`${part('Asked')}.includes('@${ben.username}')`, 'the request is on the list')
      // A mark on the menu, without a number: nobody is a friend yet.
      await b.until(`document.querySelector('.menu-purse button .new-mark') && !document.querySelector('.menu-purse [aria-label$=online]')`, 'a mark for the request')
      await b.press('.menu-purse button')
      await b.until(`${part('Requests')}.includes('@${ann.username}')`, 'the request')
      await b.until(button('Accept'), 'Accept')
      for (const tab of [a, b]) await tab.until(`${part('Online')}.includes('In the menu')`, 'both are online')
      await b.press('.setup-back')
      await b.until(`document.querySelector('.menu-purse [aria-label="1 online"]')`, 'the number online')
      // Nobody is announced who has only loaded the page again.
      expect(await a.run(ribbon)).toBe('')
    })
  }

  walk('a wrong username is said, and nothing is asked', UPRIGHT, async (open, x) => {
    const ann = await person(`ann${x}`, 'Ann')
    const tab = await open()
    await signIn(tab, ann.username, 'friends/warot')
    for (const [typed, says] of [['nobody.at.all', 'Nobody has that username'], [ann.username, 'That is you']]) {
      await tab.press('.friend-add input')
      await tab.type(typed)
      await tab.press('.friend-add button')
      await tab.until(`document.querySelector('.friend-add input').placeholder === '${says}'`, says)
    }
    expect(await tab.run(part('Asked'))).toBe('')
  })

  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT])
    walk('a friend who comes online slides in at the top, over no card, and is gone again', size, async (open, x) => {
      const [ann, ben, cleo] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben'), await person(`cleo${x}`, 'Cleo')]
      await together(ann, ben)
      await together(ann, cleo)
      const tab = await open()
      await signIn(tab, ann.username, 'cards/taroker/tarots')
      await tab.until(`document.querySelectorAll('.card').length > 5`, 'many cards')
      await bank.office.street.ring()
      await wait(600)
      // The page itself notes what was there and when. This computer may be busy.
      await tab.run(`void (() => {
        window.ribbons = []
        new MutationObserver(() => {
          const now = [...document.querySelectorAll('.friend-ribbon')].map((each) => each.textContent).join(' + ')
          if (now !== (window.ribbons.at(-1)?.says ?? '')) window.ribbons.push({ says: now, at: performance.now() })
        }).observe(document.body, { childList: true, subtree: true, characterData: true })
      })()`)
      await Promise.all([ben.connect({ at: 'menu' }), cleo.connect({ at: 'menu' })])
      await tab.until(`${ribbon} === 'Benis online' || ${ribbon} === 'Cleois online'`, 'one of them')
      const first = await tab.run<string>(ribbon)
      const covered = `(() => { const it = document.querySelector('.friend-ribbon').getBoundingClientRect(); return [...document.querySelectorAll('.card')].filter((card) => { const at = card.getBoundingClientRect(); return at.left < it.right && at.right > it.left && at.top < it.bottom && at.bottom > it.top }).length })()`
      expect(await tab.run(covered)).toBe(0)
      expect(await tab.run(`document.querySelectorAll('.friend-ribbon').length`)).toBe(1)
      await tab.until(`${ribbon} !== '' && ${ribbon} !== '${first}'`, 'the second one')
      // It only follows when the first is gone, which stays for four seconds.
      const seen = await tab.run<{ says: string; at: number }[]>('window.ribbons')
      expect(seen.map(({ says }) => says).filter(Boolean)).toEqual([first, first === 'Benis online' ? 'Cleois online' : 'Benis online'])
      expect(seen[1].at - seen[0].at).toBeGreaterThan(3900)
      await tab.press('.friend-ribbon')
      await tab.until(`${ribbon} === ''`, 'a tap closes it')
      expect(await tab.run('location.hash')).toBe('#/cards/taroker/tarots')
    })

  walk('a bell that is off, and the setting for all', COMPUTER, async (open, x) => {
    const [ann, ben, cleo] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben'), await person(`cleo${x}`, 'Cleo')]
    await together(ann, ben)
    await together(ann, cleo)
    const tab = await open()
    await signIn(tab, ann.username, 'friends/warot')
    await tab.until(`document.querySelectorAll('.friend-bell[aria-pressed=true]').length === 2`, 'two bells')
    await tab.press('.friend-bell[aria-label*="Ben"]')
    await tab.until(`document.querySelectorAll('.friend-bell[aria-pressed=true]').length === 1`, 'one of them is off')
    await ben.connect({ at: 'menu' })
    await tab.until(`${part('Online')}.includes('Ben')`, 'Ben is online')
    await wait(700)
    expect(await tab.run(ribbon)).toBe('')
    await go(tab, 'settings/warot')
    await tab.until(button('Off', '.setup-page [aria-label="Friends online"]'), 'Friends online: Off')
    await go(tab, 'friends/warot')
    await tab.until(`document.querySelectorAll('.friend-bell[aria-pressed=false]').length === 1`, 'the bell is still off')
    await cleo.connect({ at: 'menu' })
    await tab.until(`${part('Online')}.includes('Cleo')`, 'Cleo is online')
    await wait(700)
    expect(await tab.run(ribbon)).toBe('')
  })

  walk('with the effects off it is simply there, and an invitation leads to the table', UPRIGHT, async (open, x) => {
    const [ann, ben] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben')]
    await together(ann, ben)
    const tab = await open()
    await signIn(tab, ann.username, 'game/warot')
    await tab.run(`localStorage.setItem('taroker.settings', '{"effects":"off"}')`)
    await go(tab, 'game/warot')
    await tab.until(`document.querySelector('.menu-purse button')`, 'the menu')
    await wait(600)
    await ben.connect({ at: 'menu' })
    await tab.until(`${ribbon} === 'Benis online'`, 'the ribbon')
    expect(await tab.run(`document.querySelector('.friend-ribbon').getAnimations().length`)).toBe(0)
    await tab.press('.friend-ribbon')
    await bank.office.street.at(ann.id).lines.invited({ username: ben.username, face: { name: 'Ben', character: 4, color: 3, inCardColors: false } }, 'warot', 'm4kq7wd2xv')
    await tab.until(`${ribbon} === 'Beninvites you to WarotJoin'`, 'the invitation')
    await tab.press('.friend-ribbon')
    await tab.until(`location.pathname.endsWith('/t/m4kq7wd2xv')`, 'the table')
  })

  walk('to a table with a password: the wrong one, and the right one', SIDEWAYS, async (open, x) => {
    const [ann, ben] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben')]
    await together(ann, ben)
    const room = 'm4kq7wd2xb'
    bank.office.tables.set(room, 'bird')
    await ben.connect({ at: 'table', game: 'warot', room })
    const tab = await open()
    await signIn(tab, ann.username, 'friends/warot')
    await tab.until(`${part('Online')}.includes('Open table in Warot')`, 'an open table')
    await tab.until(button('Join'), 'Join')
    await tab.until(`document.querySelector('.setup-box h2').textContent === 'With Ben'`, 'the password')
    await tab.type('cat')
    await tab.key('Enter')
    await tab.until(`document.querySelector('.password .door-note').textContent === 'Wrong password'`, 'a wrong one')
    await tab.type('bird')
    await tab.key('Enter')
    await tab.until(`location.pathname.endsWith('/t/${room}')`, 'the table')
  })

  walk('removing and blocking ask once more', UPRIGHT, async (open, x) => {
    const [ann, ben] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben')]
    await together(ann, ben)
    const tab = await open()
    await signIn(tab, ann.username, 'friends/warot')
    await tab.press('.friend-who')
    await tab.until(button('Remove Friend', '.sheet-ways'), 'Remove Friend')
    await tab.until(`document.querySelector('.sheet-ways .sure')?.textContent === 'Sure?'`, 'it asks')
    expect(bank.office.base.rows('friends').filter((row) => (row as { profile: string }).profile === ann.id)).toHaveLength(1)
    await tab.press('.sheet-ways .sure')
    await tab.until(button('Block', '.sheet-ways'), 'Block')
    await tab.press('.sheet-ways .sure')
    await tab.until(button('Unblock', '.sheet-ways'), 'Unblock')
    await tab.until(button('Add Friend', '.sheet-ways'), 'Add Friend')
    await tab.until(`document.querySelector('.sheet-ways').textContent.includes('Asked')`, 'they were asked')
  })

  walk('whoever has no username is asked for one first', COMPUTER, async (open) => {
    const tab = await open()
    await go(tab, 'game/taroker')
    await tab.until(button('Friends'), 'Friends')
    await tab.until(button('Pick a Username', '.friends-page'), 'Pick a Username')
    await tab.until(`document.querySelector('.pass-field input')`, 'the window for it')
  })

  walk('with the keyboard alone', COMPUTER, async (open, x) => {
    const [ann, ben] = [await person(`ann${x}`, 'Ann'), await person(`ben${x}`, 'Ben')]
    await ben.ask('add', ann.username)
    const tab = await open()
    await signIn(tab, ann.username, 'friends/warot')
    await tab.until(`${part('Requests')}.includes('Ben')`, 'the request')
    const at = `document.activeElement?.textContent.trim()`
    for (let i = 0; i < 12 && (await tab.run(at)) !== 'Accept'; i++) await tab.key('Tab')
    await tab.key('Enter')
    await tab.until(`${part('Offline')}.includes('Ben')`, 'a friend')
    await tab.key('Escape')
    await tab.until(`location.hash === '#/game/warot'`, 'the menu')
  })
})
