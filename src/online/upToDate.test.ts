import { expect, it } from 'vitest'
import type { WarotState } from '../games/warot/state'
import { Hub, warotBrain } from './hub.testing'
import type { Room } from './room'
import { upToDate } from './upToDate'

/** A game for two, right after its first round. */
function between(): Hub {
  const hub = new Hub('warot', 5)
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
it('leaves everything else alone', () => {
  const { room } = between()
  expect(upToDate(room!)).toBe(room)
  const empty = { ...room!, play: null }
  expect(upToDate(empty)).toBe(empty)
})
