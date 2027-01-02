import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Game } from '../data'
import type { Account } from '../profile/account'
import { startOf } from '../profile/cards'
import { packOf, singlesOf } from '../profile/packs'
import { openChrome, serveBuilt, type Chrome, type Size, type Tab } from './chrome.testing'
import { profilesHere } from './profiles.testing'

/* Buying and opening packs in the built game, with a real browser and the rules of the real server: what is paid, what one gets,
   a pack that still has to be chosen from after a reload, and a connection that breaks at the worst moment. */

const COMPUTER: Size = { width: 1440, height: 900, isPhone: false }
const SIDEWAYS: Size = { width: 667, height: 331, isPhone: true }
const UPRIGHT: Size = { width: 375, height: 640, isPhone: true }

const bank = profilesHere()
let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt([bank.plugin]), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

const idOf = (tab: Tab) => tab.run<string>(`JSON.parse(localStorage.getItem('taroker.profile')).id`)
const ticketsIn = (tab: Tab) => tab.run<number>(`Number(document.querySelector('.shop-top .tickets').textContent.replace(/\\D/g, ''))`)
const cardsOf = ({ profile }: Account) => Object.values(profile.cards).reduce<number>((sum, count) => sum + (count ?? 0), 0)
/** Gives somebody tickets, on the server, and loads the page again. */
async function rich(tab: Tab, tickets: number) {
  const id = await idOf(tab)
  for (let i = 0; i < 100 && !bank.accounts.has(id); i++) await new Promise((done) => setTimeout(done, 50))
  const account = bank.accounts.get(id)!
  bank.accounts.set(id, { ...account, profile: { ...account.profile, tickets } })
  return id
}
/** Loads the page again and goes to the shop. A pack that waits there opens by itself, in front of everything else. */
async function toShop(tab: Tab, game: Game) {
  await tab.open(`${site.address}#/game/${game}`)
  await tab.open(`${site.address}?again#/shop/${game}`)
}
async function toPacks(tab: Tab, game: Game, sign = 'packs') {
  await toShop(tab, game)
  await tab.press(`.shop-signs .of-${sign}`)
  await tab.until(`document.querySelector('.shop-pack')`, 'there are packs')
}
async function pick(tab: Tab, pack: string) {
  await tab.run(`document.querySelector('[data-pack=${pack}]').scrollIntoView({ block: 'center' }); 0`)
  await tab.press(`[data-pack=${pack}]`)
  await tab.until(`document.querySelector('.shop-buy')`, 'it can be bought')
}
/** Opens what has flown in, skips the show, and waits until all of it lies there. */
async function open(tab: Tab) {
  await tab.until(`document.querySelector('.opening')`, 'it flies in')
  await tab.press('.opening')
  await tab.until(`!document.querySelector('.is-shut')`, 'it is torn')
  await tab.press('.opening')
  await tab.until(`document.querySelector('.opening.is-open')`, 'all cards are turned over')
}
const walk = (name: string, game: Game, size: Size, act: (tab: Tab) => Promise<void>) =>
  it.concurrent(`${name} (${game}, ${size.width} x ${size.height})`, { timeout: 120_000 }, async () => {
    const tab = await chrome.newTab(size)
    try {
      await tab.open(`${site.address}#/game/${game}`)
      await act(tab)
      expect(tab.errors).toEqual([])
    } finally {
      await tab.close()
    }
  })

describe.concurrent('the shop', () => {
  // The greeting of the Oracle once came over what had been chosen, and took the button with it.
  walk('whoever chooses before the shopkeeper has arrived is not talked over', 'warot', COMPUTER, async (tab) => {
    await rich(tab, 250)
    await toPacks(tab, 'warot')
    await tab.run(`document.querySelector('[data-pack=item]').click()`)
    await tab.until(`document.querySelector('.shop-buy')`, 'it can be bought')
    await new Promise((done) => setTimeout(done, 1_800))
    expect(await tab.run(`document.querySelector('.shop-buy') !== null`)).toBe(true)
  })
  for (const [game, size, pack] of [['taroker', COMPUTER, 'cards'], ['warot', SIDEWAYS, 'wsuit'], ['warot', UPRIGHT, 'perk'], ['taroker', UPRIGHT, 'bday']] as const) {
    walk(`a ${pack} pack: paid once, and everything in it is there`, game, size, async (tab) => {
      const { price, keep, draw = keep } = packOf(pack)!
      const id = await rich(tab, 250)
      await toPacks(tab, game, pack === 'bday' ? 'daily' : 'packs')
      await tab.until(`document.querySelector('.shop-top .tickets').textContent.includes('250')`, 'the tickets are there')
      await pick(tab, pack)
      await tab.press('.shop-buy')
      await open(tab)
      expect(await tab.run(`document.querySelectorAll('.opening-card.up').length`)).toBe(draw)
      if (draw > keep) {
        await tab.press('.opening-card:nth-child(2)')
        await tab.press('.opening-choice button')
        await tab.until(`document.querySelector('.opening.is-done')`, 'it is kept')
      }
      await tab.press('.opening')
      await tab.until(`!document.querySelector('.opening')`, 'back in the shop')
      expect(await ticketsIn(tab)).toBe(250 - price)
      const account = bank.accounts.get(id)!
      expect([account.profile.tickets, cardsOf(account), account.profile.open]).toEqual([250 - price, keep, null])
    })
  }
  for (const [game, size] of [['taroker', COMPUTER], ['warot', SIDEWAYS], ['warot', UPRIGHT]] as const) {
    walk('a card of the day: read, bought, and bought again until there are four', game, size, async (tab) => {
      const id = await rich(tab, 1000)
      await tab.open(`${site.address}?again#/shop/${game}`)
      await tab.until(`document.querySelector('.shop-top .tickets').textContent.includes('1,000')`, 'the tickets are there')
      const has = () => bank.accounts.get(id)!.profile
      const day = has().board.day
      const at = game === 'taroker' ? 3 : 1
      const { card, price } = singlesOf(game, day)[at]
      const first = `.day-card:nth-child(${at + 1})`
      const before = 4 - startOf(card)
      for (let i = 1; i <= before; i++) {
        await tab.press(first)
        await tab.until(`document.querySelector('.shop-says').textContent.includes('You have ${startOf(card) + i - 1} of 4')`, 'how many there are')
        await tab.press('.shop-buy')
        await tab.until(`!document.querySelector('.shop-buy')`, 'it is bought')
        expect([has().cards[card], has().tickets]).toEqual([i, 1000 - price * i])
      }
      await tab.until(`document.querySelector('${first} .day-full')?.textContent.includes('4 of 4')`, 'there are no more to buy')
      await tab.press(first)
      await new Promise((done) => setTimeout(done, 300))
      expect(await tab.run(`document.querySelector('.shop-buy') === null`)).toBe(true)
    })
  }
  walk('three packs of the day, and then it is sold out', 'taroker', COMPUTER, async (tab) => {
    const id = await rich(tab, 1000)
    await toPacks(tab, 'taroker', 'daily')
    for (let i = 3; i > 0; i--) {
      await tab.until(`document.querySelector('.shop-daily').textContent.includes('${i} left today')`, `${i} are left`)
      await pick(tab, 'bday')
      await tab.press('.shop-buy')
      await open(tab)
      // Somebody who leaves before choosing finds it again on the page it is from.
      if (i === 2) {
        await toShop(tab, 'taroker')
        await open(tab)
      }
      await tab.press('.opening-card:nth-child(1)')
      await tab.press('.opening-choice button')
      await tab.until(`document.querySelector('.opening.is-done')`, 'it is kept')
      await tab.press('.opening')
      await tab.until(`!document.querySelector('.opening')`, 'back in the shop')
    }
    await tab.until(`document.querySelector('.day-pack .sold')`, 'sold out')
    const { profile } = bank.accounts.get(id)!
    expect([profile.dayPacks, profile.tickets, cardsOf(bank.accounts.get(id)!)]).toEqual([3, 1000 - 3 * packOf('bday')!.price, 3])
  })
  walk('a pack with a choice waits after every reload, and cannot be drawn again', 'taroker', COMPUTER, async (tab) => {
    const id = await rich(tab, 400)
    await toPacks(tab, 'taroker')
    await pick(tab, 'tarot2')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelector('.opening')`, 'it flies in')
    const { drawn } = bank.accounts.get(id)!.profile.open!
    // Left behind before it was torn, while it tears, and while the cards are turned over.
    for (const leaveAfter of [0, 400, 2600]) {
      await toShop(tab, 'taroker')
      await tab.until(`document.querySelector('.opening')`, 'it is there again')
      if (leaveAfter) await tab.press('.opening')
      await new Promise((done) => setTimeout(done, leaveAfter))
      expect(bank.accounts.get(id)!.profile.open!.drawn).toEqual(drawn)
    }
    await toShop(tab, 'taroker')
    await open(tab)
    for (const i of [1, 3, 4]) await tab.press(`.opening-card:nth-child(${i})`)
    // A fourth one is one too many.
    await tab.press('.opening-card:nth-child(5)')
    expect(await tab.run(`document.querySelectorAll('.opening-card.chosen').length`)).toBe(3)
    await tab.press('.opening-choice button')
    await tab.until(`document.querySelector('.opening.is-done')`, 'it is kept')
    const { profile } = bank.accounts.get(id)!
    expect([profile.tickets, profile.open]).toEqual([240, null])
    const kept: Record<string, number> = {}
    for (const i of [0, 2, 3]) kept[drawn[i].card] = (kept[drawn[i].card] ?? 0) + 1
    expect(profile.cards).toEqual(kept)
  })
  walk('without a connection nothing is paid', 'warot', UPRIGHT, async (tab) => {
    const id = await rich(tab, 200)
    await toPacks(tab, 'warot')
    await tab.until(`document.querySelector('.shop-top .tickets').textContent.includes('200')`, 'the tickets are there')
    bank.lost.add(id)
    await pick(tab, 'item')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelector('.shop-says').textContent.includes('no connection')`, 'it says why')
    expect([await ticketsIn(tab), cardsOf(bank.accounts.get(id)!)]).toEqual([200, 0])
  })
  walk('a pack whose answer got lost is paid once and can still be opened', 'warot', COMPUTER, async (tab) => {
    const id = await rich(tab, 200)
    await toPacks(tab, 'warot')
    await tab.until(`document.querySelector('.shop-top .tickets').textContent.includes('200')`, 'the tickets are there')
    bank.unheard.add(id)
    await pick(tab, 'perk')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelector('.shop-says').textContent.includes('no connection')`, 'it says why')
    bank.unheard.delete(id)
    await toShop(tab, 'warot')
    await open(tab)
    const account = bank.accounts.get(id)!
    expect([account.profile.tickets, cardsOf(account), await tab.run(`document.querySelectorAll('.opening-card.up').length`)]).toEqual([120, 5, 5])
  })
  walk('too few tickets: it can be looked at, but not bought', 'taroker', SIDEWAYS, async (tab) => {
    await toPacks(tab, 'taroker')
    await pick(tab, 'tarot2')
    expect(await tab.run(`document.querySelector('.shop-buy').disabled`)).toBe(true)
  })
  walk('with Effects off everything is there at once', 'taroker', UPRIGHT, async (tab) => {
    await rich(tab, 200)
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('taroker.settings') ?? '{}'), effects: 'off' })); 0`)
    await toPacks(tab, 'taroker')
    await pick(tab, 'ritual')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelectorAll('.opening.is-open .opening-card.up').length === 5`, 'no show, only the cards')
    await tab.press('.opening')
    await tab.until(`!document.querySelector('.opening')`, 'back in the shop')
  })
  walk('leaving in the middle of everything', 'warot', SIDEWAYS, async (tab) => {
    await rich(tab, 500)
    await toPacks(tab, 'warot')
    await tab.press('.shop-signs .of-unlocks')
    await tab.press('.setup-back')
    await tab.until(`document.querySelector('.menu')`)
    await tab.open(`${site.address}#/shop/warot`)
    await tab.press('.shop-signs .of-packs')
    await tab.until(`document.querySelector('.shop-pack')`)
    await pick(tab, 'chest')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelector('.opening')`, 'it flies in')
    await tab.press('.opening')
    await tab.run(`history.back(); 0`)
    await new Promise((done) => setTimeout(done, 2500))
  })
})
