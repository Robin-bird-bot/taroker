import { describe, expect, it } from 'vitest'
import type { Person } from '../engine/people'
import { newProfile } from '../profile/profile'
import { Hub, tarokerBrain } from './hub.testing'

/* The special colors of a name at a table with others: everybody sees them, and only on those who own them. */

const idOf = (name: string) => `hiddenprofile${name.toLowerCase()}`.padEnd(32, '0')
const owner = (colors: string[], color: string | null) => ({ ...newProfile(0, 0), colors, color })
function table(ben: Partial<Person>, colors: string[], color: string | null, mode?: 'decks') {
  const hub = new Hub('taroker', 5, { wins: 1 }, undefined, mode)
  hub.profiles[idOf('Ben')] = owner(colors, color)
  const devices = [hub.join('Ann', {}, tarokerBrain(1)), hub.join('Ben', ben, tarokerBrain(2))]
  hub.wait(500)
  return { hub, ann: devices[0], ben: devices[1], seen: () => devices[0].room!.seats[1].person }
}

describe('special name colors at a table', () => {
  it('are looked up in the profile, and never believed from a device', () => {
    expect(table({}, ['fiery'], 'fiery').seen().special).toBe('fiery')
    expect(table({ special: 'gold' }, ['fiery'], null).seen()).not.toHaveProperty('special')
    expect(table({ special: 'gold' }, ['fiery'], 'gold').seen()).not.toHaveProperty('special')
  })
  it('the moving shades on a character stand still on whoever does not own them', () => {
    const wears = ['#ff9024~fiery', 12, '#ffd166~gold', 4, 3]
    expect(table({ wears }, ['fiery'], null).seen().wears).toEqual(['#ff9024~fiery', 12, '#ffd166', 4, 3])
  })
  it('stay with somebody who stands up, sits down and comes back, and can be changed at any time', () => {
    const { hub, ann, ben, seen } = table({}, ['fiery', 'cups'], 'fiery')
    hub.say(ben, { type: 'stand' })
    expect(ann.room!.watchers[0].special).toBe('fiery')
    hub.say(ben, { type: 'sit' })
    hub.cut(ben)
    hub.connect(ben)
    hub.wait(500)
    expect(seen().special).toBe('fiery')
    hub.say(ann, { type: 'start' })
    for (const color of ['cups', null]) {
      hub.profiles[idOf('Ben')] = owner(['fiery', 'cups'], color)
      hub.say(ben, { type: 'deck', dye: true })
      hub.wait(500)
      expect(seen().special).toBe(color ?? undefined)
    }
    hub.play()
  }, 60_000)
  it('are in the list of open tables', () => {
    const { hub } = table({}, ['wands'], 'wands')
    expect(hub.listing!.people.map(({ special }) => special)).toEqual([undefined, 'wands'])
  })
  it('another color does not take back that somebody plays with the first deck', () => {
    const { hub, ann, ben } = table({}, ['fiery'], null, 'decks')
    hub.profiles[idOf('Ben')] = { ...owner(['fiery'], null), decks: { taroker: { at: 0, decks: [{ name: 'Mine', cards: { 'tarot:sun': 1 } }] } } }
    hub.say(ben, { type: 'deck' })
    hub.wait(500)
    expect(ann.room!.seats[1].deck).toBe('unready')
    hub.say(ben, { type: 'deck', start: true })
    const first = ann.room!.seats[1].deck
    expect(first).not.toBe('unready')
    hub.say(ben, { type: 'deck', dye: true })
    hub.wait(500)
    expect(ann.room!.seats[1].deck).toEqual(first)
  })
})
