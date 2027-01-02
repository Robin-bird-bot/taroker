import { describe, expect, it } from 'vitest'
import { newProfile, type Profile } from '../profile/profile'
import { botDeck } from '../profile/botDecks'
import { forTaroker, type Cards } from '../profile/brings'
import type { CardKey } from '../profile/cards'
import { startDeck } from '../profile/decks'
import type { TarokerState } from '../games/taroker/state'
import { missing } from '../games/taroker/testing'
import { Hub, tarokerBrain } from './hub.testing'
import { checkSecrets } from './leaks.testing'
import { newRoom } from './room'

/* Tables where everyone brings a deck of their own. */

const first = startDeck('taroker').cards
/** Somebody who owns extra copies, and plays with these cards. */
const owner = (cards: Cards, more: Partial<Record<CardKey, number>> = {}): Profile => ({ ...newProfile(0, 0), cards: more, decks: { taroker: { at: 0, decks: [{ name: 'Mine', cards }] } } })
const suns: Cards = { ...first, 'tarot:sun': 3, 'ritual:58': 2 }
const MORE = { 'tarot:sun': 2, 'ritual:58': 1 } as const

const idOf = (name: string) => `hiddenprofile${name.toLowerCase()}`.padEnd(32, '0')
function table(mode: 'decks' | undefined, profiles: Record<string, Profile> = {}) {
  const hub = new Hub('taroker', 77, { wins: 1, lastRound: 2 }, undefined, mode)
  // The server knows them before they come in.
  for (const [name, profile] of Object.entries(profiles)) hub.profiles[idOf(name)] = profile
  const [ann, ben] = ['Ann', 'Ben'].map((name, i) => hub.join(name, {}, tarokerBrain(i + 1)))
  hub.wait(500)
  return { hub, ann, ben }
}
const seatsOf = (hub: Hub) => hub.room!.seats.map(({ deck }) => deck)
const shown = (hub: Hub, at: number) => hub.devices[0].room!.seats[at].deck

describe('a table where everyone brings a deck', () => {
  it('looks up what each of them brings, and tells the others only how many cards that are', () => {
    const { hub, ann, ben } = table('decks', { Ann: owner(suns, MORE) })
    expect(hub.room!.mode).toBe('decks')
    expect(ben.room!.mode).toBe('decks')
    expect(hub.listing).toMatchObject({ mode: 'decks' })
    expect(seatsOf(hub).slice(0, 2)).toEqual([suns, first])
    expect(ben.room!.seats[0].deck).toEqual({ cards: 167 })
    expect(JSON.stringify(ben.room)).not.toContain('tarot:sun')
    expect(JSON.stringify(ann.room)).not.toContain('tarot:sun')
  })
  it('plays with exactly those cards, and everybody only sees their own list', () => {
    const { hub, ann, ben } = table('decks', { Ann: owner(suns, MORE) })
    hub.say(ann, { type: 'start' })
    const { state } = hub.room!.play as { state: TarokerState }
    expect(state.settings.decks).toBe(true)
    expect(state.players[0].deck).toEqual(forTaroker(suns))
    expect(state.players[1].deck).toEqual(forTaroker(first))
    expect(missing(state)).toBeNull()
    expect((ann.view as unknown as { deck: object }).deck).toEqual(forTaroker(suns))
    expect((ben.view as unknown as { deck: object }).deck).toEqual(forTaroker(first))
    hub.play()
    expect(missing((hub.room!.play as { state: TarokerState }).state)).toBeNull()
  }, 60_000)
  it('gives every computer player the deck for the way it plays', () => {
    const { hub, ann } = table('decks')
    const seat = hub.room!.seats.findIndex(({ kind }) => kind === 'computer')
    hub.say(ann, { type: 'bot', seat, chosen: { level: 'hard', archetype: 'gambler' } })
    expect(shown(hub, seat)).toBeUndefined()
    hub.say(ann, { type: 'start' })
    expect((hub.room!.play as { state: TarokerState }).state.players[seat].deck).toEqual(forTaroker(botDeck('taroker', { level: 'hard', archetype: 'gambler' })))
  })
  it('does not begin while a deck has more in it than its owner has', () => {
    // Somebody says they have three Suns, but their profile knows of one.
    const { hub, ann, ben } = table('decks', { Ben: owner(suns) })
    expect(ann.room!.seats[1].deck).toBe('unready')
    hub.say(ann, { type: 'start' })
    expect(hub.room!.play).toBeNull()
    expect(ann.refusals).toEqual(['move'])
    // They can play with the first deck instead.
    hub.say(ben, { type: 'deck', start: true })
    expect(ann.room!.seats[1].deck).toEqual({ cards: 164 })
    hub.say(ann, { type: 'start' })
    expect(hub.room!.play).not.toBeNull()
  })
  it('looks again when somebody has changed their deck, and never believes what a device says', () => {
    const { hub, ann, ben } = table('decks', { Ben: owner({ 'tarot:sun': 1 }) })
    expect(ann.room!.seats[1].deck).toBe('unready')
    hub.say(ben, { type: 'deck', deck: suns, cards: suns })
    hub.wait(500)
    expect(ann.room!.seats[1].deck).toBe('unready')
    hub.profiles[idOf('Ben')] = owner(suns, MORE)
    hub.say(ben, { type: 'deck' })
    hub.wait(500)
    expect(ann.room!.seats[1].deck).toEqual({ cards: 167 })
  })
  it('keeps what somebody brings when they stand up, sit down and come back', () => {
    const { hub, ann, ben } = table('decks', { Ben: owner(suns, MORE) })
    hub.say(ben, { type: 'stand' })
    hub.say(ben, { type: 'sit' })
    expect(ann.room!.seats[1].deck).toEqual({ cards: 167 })
    hub.cut(ben)
    hub.connect(ben)
    hub.wait(500)
    expect(ann.room!.seats[1].deck).toEqual({ cards: 167 })
  })
  it('does not let a deck change in the middle of a game', () => {
    const { hub, ann, ben } = table('decks')
    hub.say(ann, { type: 'start' })
    const before = (hub.room!.play as { state: TarokerState }).state.players[1].deck
    hub.profiles[idOf('Ben')] = owner(suns, MORE)
    hub.say(ben, { type: 'deck' })
    hub.say(ben, { type: 'deck', start: true })
    hub.wait(200)
    expect((hub.room!.play as { state: TarokerState }).state.players[1].deck).toEqual(before)
  })
})

describe('a table where everyone has the same cards', () => {
  it('asks for no deck and shows none', () => {
    const { hub, ann } = table(undefined, { Ben: owner({ 'tarot:sun': 1 }) })
    expect(ann.room).not.toHaveProperty('mode')
    expect(hub.listing).not.toHaveProperty('mode')
    expect(ann.room!.seats.map((seat) => 'deck' in seat)).not.toContain(true)
    hub.say(ann, { type: 'start' })
    expect((hub.room!.play as { state: TarokerState }).state.settings.decks).toBeUndefined()
  })
  it('is what a room is when it was made with anything else', () => {
    for (const mode of [undefined, null, 'basic', 'ranked', 7, {}]) expect(newRoom('m4kq7wd2xv', 'taroker', undefined, 0, 1, undefined, mode)).not.toHaveProperty('mode')
  })
  it('still shows everybody the looks of the others', () => {
    const golden = { ...newProfile(0, 0), looks: { own: ['golden:tarot:sun'], worn: { 'tarot:sun': 'golden' }, fresh: [] } }
    const { ann, ben } = table(undefined, { Ben: golden })
    expect(ann.room!.seats[1].worn).toEqual({ 'tarot:sun': 'golden' })
    expect(ben.room!.seats[0]).not.toHaveProperty('worn')
  })
})

checkSecrets('taroker', 901, 925, 4, null, 'decks')
