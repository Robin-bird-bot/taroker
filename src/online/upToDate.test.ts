import { expect, it } from 'vitest'
import type { WarotState } from '../games/warot/state'
import { tournament, type TournamentState } from '../games/warot/tournament'
import { Hub, warotBrain } from './hub.testing'
import type { Room } from './room'
import { upToDate } from './upToDate'

/** A game for two, right after its first round. */
function between(): Hub {
  const hub = new Hub('warot', 5, { auc: 0 })
  hub.join('one', { character: 1 }, warotBrain(1))
  hub.say(hub.devices[0], { type: 'start' })
  const hasOffers = () => (hub.room!.play!.state as WarotState).players.some(({ todo }) => todo[0]?.type === 'arrange' && todo[0].options)
  try {
    hub.play(() => {
      if (hasOffers()) throw 'there'
    })
  } catch (reason) {
    if (reason !== 'there') throw reason
  }
  return hub
}
/** The same room as the version of 29 December 2026 wrote it down. */
function asBefore(room: Room): Room {
  const old = JSON.parse(JSON.stringify(room))
  old.play.movedAt = 123
  for (const player of old.play.state.players)
    player.todo = player.todo.flatMap(({ options, ...step }: { type: string; options?: unknown }) => (step.type === 'arrange' && options ? [{ type: 'pick', options }, step] : step.type === 'arrange' ? [step] : [options ? { ...step, options } : step]))
  return old
}

it('brings a game that an older version has stored into the form of today', () => {
  const room = JSON.parse(JSON.stringify(between().room)) as Room
  const old = asBefore(room)
  expect(JSON.stringify(old)).toContain('"type":"pick"')
  expect(upToDate(old)).toEqual({ ...room, play: { ...room.play, movedAt: [123, 123] } })
})
it('gives a tournament of 30 December its losses, and whoever rested then waits out that round', () => {
  const hub = new Hub('warot', 7, { auc: 0 })
  for (let i = 0; i < 3; i++) hub.join(`P${i}`, {}, warotBrain(i))
  hub.say(hub.devices[0], { type: 'start' })
  for (const device of hub.devices) hub.say(device, { type: 'action', number: device.number, action: device.brain(device.view!) })
  const { room } = hub
  const old = JSON.parse(JSON.stringify(room))
  // The third one rested then, and there was no Reaper.
  const { state } = old.play
  state.duels.pop()
  state.rests = 2
  for (const entrant of state.entrants) {
    entrant.rested = entrant.faced
    delete entrant.faced
    delete entrant.losses
  }
  const now = upToDate(old)
  const { entrants, duels } = now.play!.state as TournamentState
  expect(entrants.map(({ losses, faced }) => [losses, faced])).toEqual([[0, 0], [0, 0], [0, 1]])
  expect([duels.length, 'rests' in (now.play!.state as object)]).toEqual([1, false])
  // It goes on to the end like that.
  hub.room = now
  hub.play()
  expect(tournament.viewFor(hub.room!.play!.state as TournamentState, 0).stage).toBe('over')
})
it('lets people watch at a table from before anybody could', () => {
  const hub = between()
  const { watchers: _, ...old } = JSON.parse(JSON.stringify(hub.room)) as Room
  expect(upToDate(old as Room)).toEqual(hub.room)
  hub.room = upToDate(old as Room)
  expect(hub.join('late')).toMatchObject({ you: -1, refusals: [] })
  hub.play()
  expect((hub.room!.play!.state as WarotState).phase).toBe('gameOver')
})
it('leaves everything else alone', () => {
  const { room } = between()
  expect(upToDate(room!)).toBe(room)
  const empty = { ...room!, play: null }
  expect(upToDate(empty)).toBe(empty)
})
