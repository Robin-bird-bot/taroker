import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { playBotGame } from '../games/taroker/bots'
import { taroker } from '../games/taroker/rules'
import { STANDARD } from '../games/taroker/settings'
import type { TarokerState } from '../games/taroker/state'
import { bountiesOf } from '../profile/bounties'
import { idIn, type CardKey } from '../profile/cards'
import { startDeck } from '../profile/decks'
import type { Profile } from '../profile/profile'
import { openChrome, serveBuilt, type Chrome, type Size } from './chrome.testing'
import { profilesHere } from './profiles.testing'

/* Everything there is to own, from beginning to end, as somebody would do it: play, collect a bounty, buy a pack, choose from
   it, put a card into a deck, play with that deck, buy a color and wear it, and go on with all of it on another device. */

const bank = profilesHere()
let site: Awaited<ReturnType<typeof serveBuilt>>
let chrome: Chrome
beforeAll(async () => void ([site, chrome] = await Promise.all([serveBuilt([bank.plugin]), openChrome()])), 60_000)
afterAll(() => Promise.all([chrome?.stop(), site?.stop()]))

/** A game for two that is over as soon as the computer player has made its last move. */
function nearlyOver(): TarokerState {
  let last: TarokerState | null = null
  let before: TarokerState | null = null
  playBotGame(2, 11, undefined, (state) => {
    if (state.phase === 'gameOver') last ??= before
    if (before && state.log.length === before.log.length && state.phase === before.phase) return
    before = state
  }, undefined, { ...STANDARD, wins: 1, lastRound: 2 })
  return last!
}

const SIZES: Size[] = [{ width: 1440, height: 900, isPhone: false }, { width: 667, height: 331, isPhone: true }, { width: 375, height: 640, isPhone: true }]
describe.concurrent('from the first game to another device', () => {
  it.concurrent.each(SIZES.flatMap((size) => (size.isPhone ? [{ ...size, effects: 'full' }] : [{ ...size, effects: 'full' }, { ...size, effects: 'off' }])))('at $width x $height, effects $effects', { timeout: 180_000 }, async ({ effects, ...size }) => {
    const tab = await chrome.newTab(size)
    let times = 0
    const go = (where: string) => tab.open(`${site.address}?${++times}#/${where}`)
    await tab.open(`${site.address}#/game/taroker`)
    await tab.run(`localStorage.setItem('taroker.settings', JSON.stringify({ effects: '${effects}' })); 0`)
    const id = await tab.run<string>(`JSON.parse(localStorage.getItem('taroker.profile')).id`)
    const profile = () => bank.accounts.get(id)!.profile
    const change = (has: Partial<Profile>) => void bank.accounts.set(id, { ...bank.accounts.get(id)!, profile: { ...profile(), ...has } })
    /** Presses the button that says this, once it is there. */
    const named = (words: string) => `(() => { const button = [...document.querySelectorAll('button')].find((each) => each.textContent.trim() === '${words}'); if (button) { button.click(); return true } return false })()`
    const until = async (isSo: () => boolean, what: string) => {
      for (let i = 0; i < 150 && !isSo(); i++) await new Promise((done) => setTimeout(done, 50))
      if (!isSo()) throw new Error(`Did not happen: ${what}. ${JSON.stringify([profile().tickets, profile().board, profile().colors])}`)
    }
    await until(() => bank.accounts.has(id), 'the server knows them')
    expect(profile().tickets).toBe(100)

    // Earned: a game that is nearly over, and ends by itself.
    const state = nearlyOver()
    expect(taroker.waitingFor(state)).toEqual([1])
    await tab.run(`localStorage.setItem('taroker.game.taroker', ${JSON.stringify(JSON.stringify({ version: 10, data: { state, order: [], closed: [] } }))}); 0`)
    await go('play/taroker')
    await tab.until(`document.querySelector('.ending')`, 'the game is over', 15_000)
    await until(() => profile().tickets >= 115, 'it is paid')
    const earned = profile().tickets
    expect([115, 135]).toContain(earned)

    // Collected: a bounty of today.
    const [bounty] = bountiesOf(profile().board.day)
    change({ board: { ...profile().board, counts: { [bounty.id]: bounty.times } } })
    await go('bounties/taroker')
    await tab.press('.bounty:not(.paid) .bounty-foot button')
    await until(() => profile().tickets === earned + bounty.pay, 'the bounty is paid')
    change({ tickets: 160 + 3000, tasks: { 'fiery.0': 50, 'fiery.1': 20, 'fiery.2': 30 } })

    // Bought, opened and chosen.
    await go('shop/taroker')
    await tab.press('.shop-signs .of-packs')
    await tab.run(`document.querySelector('[data-pack=tarot2]').scrollIntoView({ block: 'center' }); 0`)
    await tab.press('[data-pack=tarot2]')
    await tab.press('.shop-buy')
    await tab.until(`document.querySelector('.opening')`, 'the pack is there')
    for (let i = 0; i < 4 && !(await tab.run(`document.querySelector('.opening.is-open') !== null`)); i++) {
      await tab.press('.opening')
      await new Promise((done) => setTimeout(done, 400))
    }
    await tab.until(`document.querySelector('.opening.is-open')`, 'all cards are turned over')
    for (const card of [1, 2, 3]) await tab.press(`.opening-card:nth-child(${card})`)
    await tab.press('.opening-choice button')
    await until(() => profile().open === null, 'it is chosen')
    expect(profile().tickets).toBe(3000)
    const [won] = Object.keys(profile().cards) as CardKey[]

    // Put into a deck of their own, in place of another Tarot.
    await go('decks/taroker')
    await tab.press('.deck-new')
    await tab.press('.deck-tabs [role=tab]:nth-child(2)')
    const out = (Object.keys(startDeck('taroker').cards) as CardKey[]).find((key) => key.startsWith('tarot:') && key !== won)!
    const press = async (inside: string, key: CardKey) => {
      await tab.run(`document.querySelector('${inside} [data-card="${key}"]').scrollIntoView({ block: 'center' }); 0`)
      await tab.press(`${inside} [data-card="${key}"] .deck-pick`)
    }
    await press('.deck-above', out)
    await tab.press('.deck-change .less')
    await press('.deck-below', won)
    await tab.press('.deck-change [aria-label="Add one"]')
    const mine = () => profile().decks.taroker?.decks.at(-1)?.cards
    await until(() => (mine()?.[won] ?? 0) === (startDeck('taroker').cards[won] ?? 0) + 1 && !mine()?.[out], 'the deck is changed')

    // Played with.
    await go('modes/taroker/alone')
    await tab.press('[data-mode=decks]')
    await tab.until(`location.hash.includes('/play/taroker/setup')`, 'the settings')
    await tab.until(named('Ready'), 'Ready')
    await tab.until(`JSON.parse(localStorage.getItem('taroker.game.taroker') ?? 'null')?.data.state.settings.decks === true`, 'a game with decks')
    const deck = await tab.run<Record<string, unknown>>(`JSON.parse(localStorage.getItem('taroker.game.taroker')).data.state.players[0].deck`)
    expect(JSON.stringify(deck)).toContain(`"${idIn(won)}"`)

    // A color, bought and worn.
    await go('shop/taroker')
    await tab.press('.shop-signs .of-unlocks')
    await tab.press('[data-color=fiery]')
    await tab.press('.shop-buy')
    await until(() => profile().colors.includes('fiery'), 'the color is theirs')
    await go('you/taroker')
    await tab.press('.who-colors [aria-label=Fiery]')
    await until(() => profile().color === 'fiery', 'the color is worn')

    // On another device, with a username and a passcode.
    const code = async (on: typeof tab, title: string) => {
      await on.until(`document.querySelector('.passes h2')?.textContent === '${title}'`, title)
      for (const digit of '204681') await on.until(named(digit), `the ${digit}`)
    }
    const username = `moon${size.width}${effects}`
    await go('you/taroker')
    await tab.until(named('Profile'), 'the way to their page')
    await tab.until(named('Pick a Username'), 'a username can be picked')
    await tab.press('.pass-field input')
    await tab.type(username)
    await tab.press('.pass-next')
    await code(tab, 'Pick a Passcode')
    await code(tab, 'Once More')
    await tab.until(`document.querySelectorAll('.recovery span').length === 3`, 'the recovery code')
    await tab.press('.pass-next')
    await tab.until(`document.querySelector('.sheet-username')?.textContent === '@${username}'`, 'their page has the username')

    const other = await chrome.newTab(SIZES[2])
    await other.open(site.address)
    await other.press('.waker')
    await other.until(`document.querySelectorAll('.player-card.empty').length === 3`, 'nobody is here yet')
    await other.press('.player-card')
    await other.press('.two-ways button:nth-child(2)')
    await other.press('.pass-field input')
    await other.type(username)
    await other.press('.pass-next')
    await code(other, 'Your Passcode')
    await other.until(`JSON.parse(localStorage.getItem('taroker.who') ?? '{}').at === '${id}' && document.querySelector('.side')`, 'the same profile, and the first screen')
    await other.open(`${site.address}?other#/game/taroker`)
    await other.until(effects === 'off' ? `document.querySelector('.menu')` : `document.querySelector('.menu .dyed')`, 'their color is there as well')
    await other.until(`Object.entries(localStorage).some(([key, kept]) => key.endsWith('.profile') && JSON.parse(kept).id === '${id}' && JSON.parse(kept).copy.colors.includes('fiery'))`, 'and everything else')
    expect([...tab.errors, ...other.errors]).toEqual([])
    await Promise.all([tab.close(), other.close()])
  })
})
