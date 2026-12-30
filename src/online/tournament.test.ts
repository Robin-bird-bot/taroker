import { describe, expect, it } from 'vitest'
import { duelOf, tournament, type TournamentState, type TournamentView } from '../games/warot/tournament'
import { Hub, warotBrain, type Device } from './hub.testing'
import { PATIENCE } from './room'

const stateOf = (hub: Hub) => hub.room!.play!.state as TournamentState
const viewOf = (device: Device) => device.view as unknown as TournamentView
const gameOf = (hub: Hub, seat: number) => duelOf(stateOf(hub), seat)!.duel.game
/** A table with so many people, and computer players on the rest of the seats. */
function table(people: number, seats: number) {
  const hub = new Hub('warot', 11)
  for (let i = 0; i < people; i++) hub.join(`P${i}`, {}, warotBrain(i + 1))
  while (hub.room!.seats.length < seats) hub.say(hub.devices[0], { type: 'seat', change: 'add' })
  hub.say(hub.devices[0], { type: 'start' })
  return hub
}
const shown = (hub: Hub, ...devices: Device[]) => devices.forEach((device) => hub.say(device, { type: 'shown', number: device.number }))
/** The device does whatever is asked of it now. False if nothing is. */
function moves(hub: Hub, device: Device, number = device.number): boolean {
  const move = device.brain(device.view!)
  if (move) hub.say(device, { type: 'action', number, action: move })
  return move !== null
}
/** Everyone picks a Tarot and is ready, and the first rounds begin. */
function begun(people = 4, seats = 4) {
  const hub = table(people, seats)
  for (const device of hub.devices) moves(hub, device)
  shown(hub, ...hub.devices)
  hub.wait(1500)
  for (const device of hub.devices) moves(hub, device)
  shown(hub, ...hub.devices)
  return hub
}

describe('a tournament at a table', () => {
  it('begins with three or four players. With two it is a game for two', () => {
    expect(table(2, 2).room!.play!.state).toMatchObject({ phase: 'between', players: [{}, {}] })
    for (const seats of [3, 4]) {
      const hub = table(2, seats)
      expect(stateOf(hub)).toMatchObject({ phase: 'tarots', round: 0 })
      expect(viewOf(hub.devices[1])).toMatchObject({ you: 1, stage: 'tarot' })
    }
  })

  it('two rounds go on side by side: nobody comes too late because of the others', () => {
    const hub = begun()
    const [one, two, three, four] = hub.devices
    expect(stateOf(hub).duels.map(({ seats, game }) => [seats, game.phase])).toEqual([[[0, 1], 'placing'], [[2, 3], 'placing']])
    // The first two play a while, and the third one still looks at what they saw before all that.
    const { number } = three
    for (let i = 0; i < 40; i++) if (!moves(hub, one)) moves(hub, two)
    expect(gameOf(hub, 0).turns).toBeGreaterThan(3)
    moves(hub, three, number)
    expect([one, two, three, four].map(({ refusals }) => refusals)).toEqual([[], [], [], []])
    expect(gameOf(hub, 2).players[0].lanes.filter(Boolean)).toHaveLength(1)
  })

  it('of the others only the board is sent, and their cards go down on it while they play', () => {
    const hub = begun()
    const [one, two, three] = hub.devices
    const before = JSON.stringify(viewOf(three).duel)
    const cards = new Set<number>()
    for (let i = 0; i < 400 && viewOf(one).stage !== 'waiting'; i++) {
      if (!moves(hub, one)) moves(hub, two)
      cards.add(viewOf(three).rows[0].cards)
    }
    expect(cards.size).toBeGreaterThan(2)
    expect(JSON.stringify(viewOf(three).duel)).toBe(before)
    // Whoever is done sees who still plays.
    expect(viewOf(one)).toMatchObject({ stage: 'waiting', duel: null, log: [] })
    expect(viewOf(one).rows.map(({ doing }) => doing)).toEqual(['ready', viewOf(two).stage === 'waiting' ? 'ready' : 'choosing', 'fighting', 'fighting'])
  })

  it('a round without a person in it goes fast, and one with a person as always', () => {
    const hub = begun(1, 4)
    const mine = gameOf(hub, 0)
    hub.wait(30_000)
    expect(gameOf(hub, 2).phase).not.toBe('placing')
    expect(viewOf(hub.devices[0]).rows.map(({ doing }) => doing)).toEqual(['fighting', 'fighting', 'ready', 'ready'])
    // The computer player across from the person waits for them.
    expect(gameOf(hub, 0)).toEqual(mine)
  })

  it('with three, one of them plays the Reaper, who does everything by himself and is told nothing', () => {
    const hub = begun(3, 3)
    const [one, two, three] = hub.devices
    expect(stateOf(hub).duels.map(({ seats }) => seats)).toEqual([[0, 1], [2, 3]])
    expect(viewOf(three)).toMatchObject({ stage: 'round', seats: [2, 3], duel: { you: 0, phase: 'placing', players: [{ name: 'P2' }, { name: 'The Reaper' }] } })
    expect(one.room!.seats).toHaveLength(3)
    // Only the third one plays, and the Reaper answers.
    for (let i = 0; i < 2000 && viewOf(three).stage !== 'waiting'; i++) {
      shown(hub, three)
      if (!moves(hub, three)) hub.wait(500)
    }
    expect(three.refusals).toEqual([])
    const [, , { wins, losses }] = viewOf(one).rows
    expect(viewOf(one).rows).toHaveLength(3)
    expect(wins + losses).toBeLessThan(2)
    expect(stateOf(hub).duels[1].end).not.toBeNull()
    // The round after waits for the other two, and is against one of them.
    expect(viewOf(three)).toMatchObject({ round: 1, stage: 'waiting' })
    for (let i = 0; i < 4000 && viewOf(three).stage === 'waiting'; i++) {
      shown(hub, one, two)
      if (!moves(hub, one) && !moves(hub, two)) hub.wait(500)
    }
    expect(viewOf(three)).toMatchObject({ round: 2, stage: 'meeting', seats: [0, 2] })
    // Now it is somebody else's turn to face him, who has never been met by him before.
    expect(stateOf(hub).duels[1].seats).toEqual([1, 3])
  })

  it('goes on by itself for a computer player and the Reaper', () => {
    const hub = begun(2, 3)
    expect(stateOf(hub).duels[1].seats).toEqual([2, 3])
    hub.wait(60_000)
    expect(stateOf(hub).duels[1].end).toMatchObject({ looking: [false, false] })
    expect(tournament.waitingFor(stateOf(hub)).filter((seat) => seat > 1)).toEqual([])
  })

  it('a slow device holds up only its own round', () => {
    const hub = begun(2, 4)
    // The two people play each other. One of them never says that anything has been shown.
    expect(stateOf(hub).duels[0].seats).toEqual([0, 1])
    hub.wait(7_000)
    expect(gameOf(hub, 2).phase).not.toBe('placing')
  })

  it('the computer goes on for whoever has been gone for half a minute, also in a head to head', () => {
    const hub = table(3, 3)
    const [one, two] = hub.devices
    for (const device of hub.devices) moves(hub, device)
    moves(hub, one)
    expect(viewOf(one)).toMatchObject({ stage: 'meeting', ready: [true, false] })
    hub.cut(two)
    hub.wait(PATIENCE - 1000)
    expect(viewOf(one).stage).toBe('meeting')
    hub.wait(1500)
    expect(viewOf(one)).toMatchObject({ stage: 'round', duel: { phase: 'placing' } })
    hub.connect(two)
    expect(viewOf(two)).toMatchObject({ stage: 'round', duel: { you: 1 } })
  })

  it('goes on to the end when everybody else has left', () => {
    const hub = begun(3, 4)
    const [one, two, three] = hub.devices
    for (const device of [two, three]) hub.say(device, { type: 'leave' })
    for (let i = 0; i < 20_000 && stateOf(hub).phase !== 'over'; i++) {
      shown(hub, one)
      if (!moves(hub, one)) hub.wait(400)
    }
    expect(stateOf(hub).phase).toBe('over')
    expect(tournament.waitingFor(stateOf(hub))).toEqual([])
    expect(viewOf(one)).toMatchObject({ phase: 'gameOver', stage: 'over' })
    // And then everyone is back at the table, for another one.
    hub.say(one, { type: 'again' })
    expect(one.room).toMatchObject({ table: null, seats: [{ kind: 'person' }, {}, {}, {}] })
  })
})
