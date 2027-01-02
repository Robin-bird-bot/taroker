import { describe, expect, it } from 'vitest'
import { CHARACTER_LINES } from '../data'
import { REACTIONS_APART, type Reaction } from '../engine/reactions'
import { Hub, tarokerBrain, warotBrain, type Device } from './hub.testing'
import type { FromRoom } from './messages'

/** Plays a game with two people in it and two computer players who like to talk, and writes down who heard what. */
function heardIn(game: 'taroker' | 'warot', settings: unknown, seed: number) {
  const hub = new Hub(game, seed, settings)
  const heard: { device: Device; at: number; message: FromRoom; text: string }[] = []
  hub.onSent = (device, message) => {
    if (message.type === 'react') heard.push({ device, at: hub.now, message, text: JSON.stringify(message) })
  }
  const brain = game === 'taroker' ? tarokerBrain : warotBrain
  const devices = [hub.join('One', {}, brain(5)), hub.join('Two', {}, brain(6))]
  hub.say(devices[0], { type: 'start' })
  hub.play()
  return { hub, heard, devices }
}

describe('what computer players say in a room', () => {
  it('is the same for everybody who sees it, not too often, and never says how somebody plays', () => {
    let all = 0
    for (const seed of [3, 4]) {
      const { hub, heard, devices } = heardIn('taroker', {}, seed)
      const times = [...new Set(heard.map(({ at }) => at))]
      all += times.length
      for (const at of times) {
        const some = heard.filter((one) => one.at === at)
        expect(new Set(some.map(({ text }) => text)).size).toBe(1)
        expect(some.length).toBeLessThanOrEqual(devices.length)
      }
      times.slice(1).forEach((at, i) => expect(at - times[i]).toBeGreaterThanOrEqual(REACTIONS_APART))
      for (const { message } of heard) {
        expect(Object.keys(message).sort()).toEqual(['at', 'mood', 'text', 'type'])
        // Only computer players talk.
        expect(hub.room!.seats[(message as unknown as Reaction).at].kind).toBe('computer')
      }
      // The words are those of the character, and say nothing about how it plays.
      for (const { message } of heard) {
        const { at, mood, text } = message as unknown as Reaction
        expect(CHARACTER_LINES[hub.room!.seats[at].person.character][mood]).toContain(text)
      }
    }
    expect(all).toBeGreaterThan(0)
  }, 30_000)
  it('goes only to who sees that round of a tournament', () => {
    const { heard } = heardIn('warot', { players: 4, others: 2 }, 9)
    for (const { message } of heard) expect([0, 1]).toContain((message as unknown as Reaction).at)
  })
})
