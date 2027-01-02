import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'
import { profilesHere } from './profiles.testing'

/* Notifications in the built game, with a real browser and its service worker. Only the browser's maker is a pretend one.
   docs/PROFILES.md, "Notifications" */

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
const address = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`
/** A browser that has not asked its maker for an address yet, and counts how often it asks for the permission. */
const maker = (name: string) => `(() => {
  let mine = null
  PushManager.prototype.getSubscription = async () => mine
  PushManager.prototype.subscribe = async (options) => (mine = { endpoint: '${address(name)}', options, unsubscribe: async () => (mine = null) })
  const ask = Notification.requestPermission.bind(Notification)
  window.askedFor = 0
  Notification.requestPermission = () => (window.askedFor++, ask())
})()`
const walk = (name: string, size: Size, permission: 'granted' | 'denied', act: (tab: Tab, name: string) => Promise<void>, before = '') =>
  it.concurrent(`${name} (${size.width} x ${size.height})`, { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    const x = `d${++times}`
    try {
      await tab.allow('notifications', permission)
      await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: before || maker(x) })
      await act(tab, x)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })
const pick = (setting: string, choice: string) => `(() => { const it = [...document.querySelectorAll('[aria-label="${setting}"] button')].find((each) => each.textContent === '${choice}'); it?.click(); return !!it })()`
const picked = (setting: string) => `document.querySelector('[aria-label="${setting}"] [aria-checked=true], [aria-label="${setting}"] [aria-pressed=true]')?.textContent`
const rowsOf = (name: string) => bank.office.base.rows('pushes').filter((row) => row.address === address(name))
async function until(act: () => boolean) {
  for (let i = 0; i < 100 && !act(); i++) await new Promise((done) => setTimeout(done, 50))
  expect(act()).toBe(true)
}

describe.concurrent('notifications', () => {
  for (const size of [COMPUTER, SIDEWAYS, UPRIGHT])
    walk('only Notify asks the browser, and switching it off ends it', size, 'granted', async (tab, x) => {
      await go(tab, 'settings/warot')
      await tab.until(`${picked('New week')} === 'Off' && ${picked('Friends online')} === 'In the Game'`, 'how it is at first')
      await tab.until(pick('Friends online', 'Off'), 'Off')
      await tab.until(pick('Friends online', 'In the Game'), 'In the Game')
      expect(await tab.run('askedFor')).toBe(0)
      expect(await tab.run(`navigator.serviceWorker.getRegistrations().then((all) => all.length)`)).toBe(0)
      await tab.until(pick('New week', 'Notify'), 'Notify')
      await tab.until(`${picked('New week')} === 'Notify'`, 'it is on')
      expect(await tab.run('askedFor')).toBe(1)
      await until(() => rowsOf(x)[0]?.week !== null && rowsOf(x)[0]?.friends === 0)
      await tab.until(pick('Friends online', 'Notify'), 'Notify')
      await until(() => rowsOf(x)[0]?.friends === 1)
      // It is still on when the page is loaded again.
      await go(tab, 'settings/taroker')
      await tab.until(`${picked('New week')} === 'Notify' && ${picked('Friends online')} === 'Notify'`, 'both are on')
      await tab.until(`(() => { const box = document.querySelector('.settings'); return box.scrollWidth <= box.clientWidth + 1 })()`, 'everything fits')
      await tab.press('.setup-reset')
      await tab.until(`${picked('New week')} === 'Off' && ${picked('Friends online')} === 'In the Game'`, 'Reset')
      await until(() => rowsOf(x).length === 0)
    })

  walk('a browser that says no: it stays off, and the setting says how to allow it', UPRIGHT, 'denied', async (tab, x) => {
    await go(tab, 'settings/warot')
    await tab.until(pick('New week', 'Notify'), 'Notify')
    await tab.until(`document.querySelector('.notify-note')?.textContent.startsWith('Notifications are blocked.')`, 'how to allow it')
    expect(await tab.run(picked('New week'))).toBe('Off')
    expect(rowsOf(x)).toEqual([])
  })

  walk('an iPhone without the game on its Home Screen gets the two steps', UPRIGHT, 'granted', async (tab) => {
    await go(tab, 'settings/warot')
    await tab.until(pick('New week', 'Notify'), 'Notify')
    await tab.until(`document.querySelector('.notify-note')?.textContent.startsWith('First add the game to your Home Screen')`, 'what to do')
    expect(await tab.run(picked('New week'))).toBe('Off')
    await tab.press('[aria-label="What does New week do?"]')
    await tab.until(`document.body.textContent.includes('2. Add to Home Screen')`, 'the two steps')
  }, `delete window.PushManager; Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })`)

  walk('what arrives is shown, and the newest version of the page always comes from the network', COMPUTER, 'granted', async (tab, x) => {
    await go(tab, 'settings/warot')
    await tab.until(pick('New week', 'Notify'), 'Notify')
    await until(() => rowsOf(x).length === 1)
    await go(tab, 'game/warot')
    await bank.office.base.db.prepare(`INSERT INTO news (device, profile, kind, at) SELECT device, profile, 'week', ?2 FROM pushes WHERE address = ?1`).bind(address(x), Date.now()).run()
    await tab.push(site.address)
    await tab.until(`navigator.serviceWorker.ready.then((at) => at.getNotifications()).then((all) => all.map(({ title }) => title).join() === 'New weekly bounties')`, 'the notification')
    // The worker answers for nothing: whatever the server has is what the page gets.
    expect(await tab.run(`performance.getEntriesByType('navigation')[0].workerStart`)).toBe(0)
  })
})
