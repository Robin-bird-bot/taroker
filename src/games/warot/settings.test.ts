import { describe, expect, it } from 'vitest'
import { WAROT_ECONOMY } from '../../data'
import { isJoker } from '../../engine/cards'
import { playBotGame } from './bots'
import { manaHeld } from './mana'
import { createGame, timeFor, warot } from './rules'
import { isReady, limitsOf, NORMAL, perksIn, readSettings, SETTING_KEYS, settingsOf, STANDARD, startsWithTarot, stepFrom, tarotsIn, type WarotSettings } from './settings'
import type { WarotState } from './state'
import { act, everyCard, refuse } from './testing'
import { createTournament } from './tournament'
import { playBotTournament } from './tournamentBots'

const set = (change: Partial<Omit<WarotSettings, 'off'>> & { off?: Partial<WarotSettings['off']> }): WarotSettings => ({ ...NORMAL, ...change, off: { ...NORMAL.off, ...change.off } })
const everyTarot = tarotsIn(STANDARD)
const everyPerk = perksIn(STANDARD)

describe('the settings of a table', () => {
  it('are all in the data, with a name, a place and a usual value within their limits', () => {
    expect([...SETTING_KEYS].sort()).toEqual(WAROT_ECONOMY.settings.map(({ key }) => key).sort())
    for (const key of SETTING_KEYS) {
      const { least, most, step } = limitsOf(key)
      expect(STANDARD[key], key).toBeGreaterThanOrEqual(least)
      expect(STANDARD[key], key).toBeLessThanOrEqual(most)
      expect(step, key).toBeGreaterThan(0)
    }
  })
  it('read back what was sent', () => {
    const wanted = set({ deck: 40, hand: 9, mana: 6, pick: 1, ptime: 0, tar: 0, off: { tarots: ['moon'], perks: ['lamb'] } })
    expect(readSettings(JSON.parse(JSON.stringify(wanted)))).toEqual(wanted)
  })
  it('are as usual wherever something is missing, damaged or not allowed', () => {
    for (const bad of [null, undefined, 'x', 5, [], {}, { deck: 9 }, { deck: 55 }, { deck: '40' }, { deck: 30.5 }, { deck: NaN }, { off: 'all' }, { off: { tarots: 'moon' } }, { off: { tarots: ['chess'] } }, { more: 1 }])
      expect(readSettings(bad), JSON.stringify(bad)).toEqual(NORMAL)
  })
  it('have whatever is still being built switched off, whatever anyone sends', () => {
    const all = readSettings({ ...STANDARD, auc: 1, spell: 1, field: 1 })
    for (const key of SETTING_KEYS) if (!isReady(key)) expect(all[key], key).toBe(0)
  })
  it('step to the next round number and always reach both ends', () => {
    for (const key of SETTING_KEYS) {
      const { least, most } = limitsOf(key)
      for (const [by, end] of [[1, most], [-1, least]] as const) {
        let now = STANDARD[key]
        for (let i = 0; i < 400 && now !== end; i++) {
          const next = stepFrom(key, now, by)
          expect((next - now) * by, key).toBeGreaterThan(0)
          now = next
        }
        expect(now, key).toBe(end)
        expect(stepFrom(key, now, by)).toBe(end)
      }
    }
  })
  it('of a game from before there were any are as the game was then', () => {
    const { settings: _, ...old } = createGame(['A', 'B'], 3)
    expect(settingsOf(old as WarotState)).toMatchObject({ deck: 30, hand: 7, mana: 4, most: 3, auc: 0, spell: 0, field: 0 })
    expect(playBotGame(3, undefined, old as WarotState).phase).toBe('gameOver')
  })
  it('without Tarots have no perks either, because nothing could hold them', () => {
    expect(perksIn(set({ tar: 0 }))).toEqual([])
    expect(startsWithTarot(set({ tar: 0 }))).toBe(false)
    expect(startsWithTarot(set({ off: { tarots: everyTarot } }))).toBe(false)
  })
})

/** Whole games with something unusual. */
const UNUSUAL: [string, WarotSettings][] = [
  ['ten cards', set({ deck: 10 })],
  ['every card there is', set({ deck: limitsOf('deck').most })],
  ['no Jokers', set({ joke: 0 })],
  ['a small hand', set({ hand: limitsOf('hand').least })],
  ['a large hand', set({ hand: limitsOf('hand').most })],
  ['little mana', set({ mana: limitsOf('mana').least })],
  ['a lot of mana', set({ mana: limitsOf('mana').most })],
  ['one to pick from', set({ pick: 1, lose: 1 })],
  ['the most to pick from', set({ pick: limitsOf('pick').most, lose: limitsOf('lose').most })],
  ['no Tarots', set({ tar: 0 })],
  ['no first Tarot', set({ first: 0 })],
  ['one Tarot at once', set({ most: 1 })],
  ['no perks', set({ perk: 0 })],
  ['neither Tarots nor perks', set({ tar: 0, perk: 0 })],
  ['two Tarots and one perk', set({ off: { tarots: everyTarot.slice(2), perks: everyPerk.slice(1) } })],
  ['every Tarot and perk switched off one by one', set({ off: { tarots: everyTarot, perks: everyPerk } })],
]
function check(state: WarotState, settings: WarotSettings) {
  const { deck, mana, most, off, tar, perk } = settings
  state.players.forEach((player, seat) => {
    // Cards never appear or disappear.
    const cards = everyCard(state, seat)
    if (cards.length !== deck) throw new Error(`Player ${seat} has ${cards.length} cards`)
    if (settings.joke === 0 && cards.some(({ card }) => isJoker(card))) throw new Error('There is a Joker')
    if (manaHeld(player.mana) > mana) throw new Error('Too much mana')
    // Between rounds there is one more for as long as it takes to choose which one goes.
    if (state.phase !== 'between' && player.tarots.length > most) throw new Error('Too many Tarots')
    for (const { id, perks } of player.tarots) {
      if (!tar || off.tarots.includes(id)) throw new Error(`${id} is not in this game`)
      for (const held of perks) if (held && (!perk || off.perks.includes(held.id))) throw new Error(`${held.id} is not in this game`)
    }
  })
}
describe.each(UNUSUAL)('games with %s', (_, settings) => {
  it('end, and hold to it, without an auction that brings more cards', () => {
    const before = JSON.stringify(settings)
    for (let seed = 1; seed <= 12; seed++) {
      const end = playBotGame(seed * 31, (state) => check(state, settings), createGame(['A', 'B'], seed * 31, { ...settings, auc: 0, spell: 0, field: 0 }))
      expect(end.phase).toBe('gameOver')
    }
    // With everything there is.
    for (const players of [3, 4]) expect(playBotTournament(players, players * 7, undefined, settings).phase).toBe('over')
    expect(JSON.stringify(settings)).toBe(before)
  })
})

describe('the clock for the opening cards', () => {
  const ONLY = { ...NORMAL, field: 0 }
  const started = (settings = ONLY) => {
    let state = createGame(['A', 'B'], 9, settings)
    for (const seat of [0, 1]) state = act(state, { type: 'pick', seat, option: 0 })
    return state
  }
  it('runs for each player until their cards are down', () => {
    const state = started()
    expect([timeFor(state, 0), timeFor(state, 1)]).toEqual(['placing 1', 'placing 1'])
    const placed = act(state, { type: 'placeRest', seat: 0 })
    expect([timeFor(placed, 0), timeFor(placed, 1)]).toEqual([null, 'placing 1'])
  })
  it('fills only the lanes that are still empty, with random cards from the hand', () => {
    let state = started()
    const [mine] = state.players[0].hand
    state = act(state, { type: 'play', seat: 0, card: mine.key, lane: 1 })
    const after = act(state, { type: 'placeRest', seat: 0 })
    expect(after.players[0].lanes[1]).toMatchObject({ key: mine.key })
    expect(after.players[0].lanes.filter(Boolean)).toHaveLength(after.opening[0])
    expect(everyCard(after, 0)).toHaveLength(NORMAL.deck)
    // The same again from the same state, and others with other luck.
    expect(act(state, { type: 'placeRest', seat: 0 })).toEqual(after)
    const chosen = new Set(Array.from({ length: 20 }, (_, seed) => act({ ...state, seed }, { type: 'placeRest', seat: 0 }).players[0].lanes.map((held) => held?.key).join()))
    expect(chosen.size).toBeGreaterThan(5)
  })
  it('does nothing for somebody whose cards are down, or once the round has begun', () => {
    let state = act(started(), { type: 'placeRest', seat: 0 })
    refuse(state, { type: 'placeRest', seat: 0 })
    state = act(state, { type: 'placeRest', seat: 1 })
    expect(state.phase).toBe('playing')
    refuse(state, { type: 'placeRest', seat: state.turn })
    expect(warot.viewFor(state, 0).settings).toEqual(ONLY)
  })
  it('stands still while War items are chosen, and runs as soon as both have', () => {
    let state = started(NORMAL)
    expect(state.phase).toBe('arming')
    expect([timeFor(state, 0), timeFor(state, 1)]).toEqual([null, null])
    state = act(state, { type: 'arm', seat: 1, items: [] })
    expect([timeFor(state, 0), timeFor(state, 1)]).toEqual([null, null])
    state = act(state, { type: 'arm', seat: 0, items: [] })
    expect([timeFor(state, 0), timeFor(state, 1)]).toEqual(['placing 1', 'placing 1'])
  })
})

describe('a tournament', () => {
  it('without first Tarots begins with the first round at once', () => {
    expect(createTournament(['A', 'B', 'C'], 4, set({ first: 0 })).phase).toBe(createTournament(['A', 'B', 'C'], 4, set({ tar: 0 })).phase)
    expect(createTournament(['A', 'B', 'C'], 4, set({ first: 0 })).round).toBe(1)
  })
})
