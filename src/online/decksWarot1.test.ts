import { expect, it } from 'vitest'
import { PERKS } from '../data'
import { copiesIn } from '../games/warot/decks'
import { STANDARD } from '../games/warot/settings'
import type { WarotState } from '../games/warot/state'
import type { TournamentState } from '../games/warot/tournament'
import { forWarot, type Cards } from '../profile/brings'
import { startDeck } from '../profile/decks'
import { newProfile } from '../profile/profile'
import { Hub, warotBrain } from './hub.testing'
import { checkSecrets } from './leaks.testing'

const first = startDeck('warot').cards
const mine: Cards = { ...first, 'perk:strong': 3, 'wtarot:sun': 2, 'spell:arrows': 4 }

function table(size: number) {
  const hub = new Hub('warot', 77, STANDARD, undefined, 'decks')
  hub.profiles['hiddenprofileann'.padEnd(32, '0')] = { ...newProfile(0, 0), cards: { 'perk:strong': 2, 'wtarot:sun': 1, 'spell:arrows': 3 }, decks: { warot: { at: 0, decks: [{ name: 'Mine', cards: mine }] } } }
  const ann = hub.join('Ann', {}, warotBrain(1))
  for (let i = 1; i < size; i++) hub.join(`Other${i}`, {}, warotBrain(i + 1))
  while (hub.room!.seats.length > size) hub.say(ann, { type: 'seat', change: hub.room!.seats.findLastIndex(({ kind }) => kind === 'computer') })
  hub.wait(1000)
  hub.say(ann, { type: 'start' })
  return { hub, ann }
}
it('everybody at a table for Warot plays with the deck the room looked up', () => {
  const { hub, ann } = table(2)
  const { state } = hub.room!.play as { state: WarotState }
  expect(state.settings!.decks).toBe(true)
  const [a, b] = state.players
  expect(a.own!.perks).toEqual(forWarot(mine).perks)
  expect(a.own!.spells).toEqual(forWarot(mine).spells)
  // Nobody has ever heard of the other one: they have the deck that everybody begins with, one of every perk.
  expect(copiesIn(b.own!, 'perk')).toHaveLength(PERKS.length)
  expect((ann.view as unknown as { own: object }).own).toEqual(a.own)
  expect(JSON.stringify(ann.view)).not.toContain(JSON.stringify(b.own!.spells))
})
it('and so does everybody in a tournament', () => {
  const { hub } = table(4)
  const { state } = hub.room!.play as { state: TournamentState }
  const perks = state.entrants.map(({ player }) => player.own!.perks)
  expect(perks).toEqual([forWarot(mine).perks, ...Array(3).fill(forWarot(first).perks)])
})

// What somebody sees in a lot, and what is left of their deck, is theirs alone.
checkSecrets('warot', 401, 420, 2, STANDARD, 'decks')
