/** Shared by the tests: whole games over messages. They are spread over several files, which run side by side. */
import './quick.testing'
import { expect, it } from 'vitest'
import type { Game } from '../data'
import { ONLINE } from './games'
import { BAD, Hub, tarokerBrain, warotBrain } from './hub.testing'

/** With `size`, so many sit at the table, the computer players included. */
export function checkOnline(game: Game, first: number, last: number, size?: number, more: object = {}) {
  it(`${game} games ${first} to ${last}${size ? ` for ${size}` : ''} all finish, and every device ends up with what the room knows`, { timeout: 300_000 }, () => {
    const seen = { cuts: 0, refused: 0, left: 0, played: 0 }
    for (let seed = first; seed <= last; seed++) {
      const settings = { ...(seed % 3 === 0 ? { timer: 15, wins: 2 } : { wins: seed % 2 ? 1 : 2 }), ...more }
      const hub = new Hub(game, seed * 7919, settings, BAD)
      const people = 1 + (seed % (size ?? (game === 'warot' ? 2 : 4)))
      for (let i = 0; i < people; i++) hub.join(`tab-${i}`, { character: i, color: i % 3 }, game === 'warot' ? warotBrain(seed * 10 + i) : tarokerBrain(seed * 10 + i))
      while (size && hub.room!.seats.length < size) hub.say(hub.devices[0], { type: 'seat', change: 'add' })
      hub.say(hub.devices[0], { type: 'start' })
      expect(hub.room!.play, `${seed}`).not.toBeNull()
      let checks = 0
      const same = () => {
        for (const device of hub.devices) if (device.link && device.view && hub.room?.play) expect(device.view, `game ${seed}, seat ${device.you}`).toEqual(hub.truth(device))
      }
      hub.play(() => {
        if (hub.room!.seats.some(({ lostAt }) => lostAt !== null && hub.now - lostAt > 30_000)) seen.played++
        if (++checks % 97 === 0) same()
      })
      // Everyone comes back to see how it ended.
      for (const device of hub.devices) if (!device.link && !device.hasLeft && hub.room?.play) hub.connect(device)
      same()
      seen.left += hub.devices.filter(({ hasLeft }) => hasLeft).length
      seen.refused += hub.devices.reduce((sum, { refusals }) => sum + refusals.filter((why) => why === 'move').length, 0)
      for (const device of hub.devices) if (!device.hasLeft && hub.room?.play) expect((device.view as unknown as { phase: string }).phase).toBe('gameOver')
      expect(ONLINE[game].isOver(hub.room!.play!.state)).toBe(true)
    }
    // Something did go wrong on the way, or this would prove nothing.
    expect(seen.refused).toBeGreaterThan(0)
    expect(seen.played).toBeGreaterThan(0)
  })
}
