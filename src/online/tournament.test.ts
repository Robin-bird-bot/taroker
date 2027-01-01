import { describe, expect, it } from 'vitest'
import { warot } from '../games/warot/rules'
import { duelOf, roundId, tournament, type TournamentState, type TournamentView } from '../games/warot/tournament'
import { Hub, warotBrain, type Device } from './hub.testing'
import { PATIENCE } from './room'

const stateOf = (hub: Hub) => hub.room!.play!.state as TournamentState
const viewOf = (device: Device) => device.view as unknown as TournamentView
const gameOf = (hub: Hub, seat: number) => duelOf(stateOf(hub), seat)!.duel.game
/** A table with so many people, and computer players on the rest of the seats. Without War items, so that a round begins with the opening cards. */
function table(people: number, seats: number) {
  const hub = new Hub('warot', 11, { field: 0 })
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

  /** The first two have finished their round and picked what they wanted. The other two still play. */
  function waiting(people = 4) {
    const hub = begun(people)
    const [one, two] = hub.devices
    for (let i = 0; i < 400 && (viewOf(one).stage !== 'waiting' || viewOf(two).stage !== 'waiting'); i++) if (!moves(hub, one)) moves(hub, two)
    return hub
  }
  const SECOND = roundId(1, 1)

  it('whoever waits can look into the other round, and sees what both of those see', () => {
    const hub = waiting()
    const [one, two, three, four] = hub.devices
    hub.say(one, { type: 'watch', round: SECOND })
    expect(viewOf(one)).toMatchObject({ stage: 'waiting', seats: [2, 3], duel: { watching: true, hand: [], actions: [] } })
    expect(viewOf(two).duel).toBeNull()
    // It goes on in front of them.
    const { number } = one
    for (let i = 0; i < 12; i++) if (!moves(hub, three)) moves(hub, four)
    expect(one.number).toBeGreaterThan(number)
    expect(viewOf(one).duel!.turns).toBe(gameOf(hub, 2).turns)
    expect(viewOf(one).log).toEqual(JSON.parse(JSON.stringify(warot.watch(gameOf(hub, 2)).log)))
    // Nobody is told, and nobody waits for them.
    expect(JSON.stringify(three.view)).not.toContain('watch')
    expect(three.room).toMatchObject({ watchers: [], eyes: 0 })
    hub.say(one, { type: 'watch', round: null })
    expect(viewOf(one)).toMatchObject({ stage: 'waiting', duel: null, log: [] })
  })

  it('whoever plays cannot look into another round', () => {
    const hub = begun()
    const [one] = hub.devices
    const before = JSON.stringify(viewOf(one))
    hub.say(one, { type: 'watch', round: SECOND })
    expect(JSON.stringify(viewOf(one))).toBe(before)
    for (const round of ['1', 1.5, {}, undefined]) hub.say(one, { type: 'watch', round })
    expect(one.refusals).toEqual([])
  })

  it('the next head to head comes by itself, also out of a round that is watched', () => {
    const hub = waiting()
    const [one, , three, four] = hub.devices
    hub.say(one, { type: 'watch', round: SECOND })
    for (let i = 0; i < 400 && viewOf(three).stage === 'round' && viewOf(three).duel!.phase !== 'roundEnd'; i++) if (!moves(hub, three)) moves(hub, four)
    // How it ended stays there while those two choose, and what they choose is not there.
    expect(viewOf(one)).toMatchObject({ stage: 'waiting', round: 1, duel: { watching: true, phase: 'roundEnd' } })
    for (let i = 0; i < 60 && viewOf(one).round === 1; i++) [three, four].forEach((device) => moves(hub, device))
    expect(viewOf(one)).toMatchObject({ stage: 'meeting', round: 2 })
    expect(viewOf(one).duel!.watching).toBeUndefined()
  })

  it('two computer players go at normal speed while somebody watches, and wait until that has been shown', () => {
    /** How far two computer players get in so long. The only person has finished their own round. */
    function progress(time: number, isWatched: boolean, isShown: boolean) {
      const hub = begun(1)
      const [device] = hub.devices
      const [mine, theirs] = stateOf(hub).duels
      hub.room!.play!.state = { ...stateOf(hub), duels: [{ ...mine, end: { game: mine.game, looking: [false, false] } }, theirs] }
      const before = theirs.game.log.length
      if (isWatched) hub.say(device, { type: 'watch', round: SECOND })
      let far = 0
      for (let passed = 0; passed < time; passed += 100) {
        if (isShown) shown(hub, device)
        hub.wait(100)
        const { duels, round } = stateOf(hub)
        // Their round can be over before the time is.
        if (duels[1].end || round !== theirs.game.round) return isWatched ? far : Infinity
        if (isWatched) expect(viewOf(device).duel!.watching).toBe(true)
        far = duels[1].game.log.length - before
      }
      return far
    }
    const [unseen, quick, slow] = [progress(15_000, false, false), progress(15_000, true, true), progress(15_000, true, false)]
    expect(unseen).toBeGreaterThan(3 * quick)
    expect(quick).toBeGreaterThan(slow)
    // A device that never says that it has shown anything does not stop them for good.
    expect(slow).toBeGreaterThan(0)
  })

  it('a round without a person in it goes fast, and one with a person as always', () => {
    const hub = begun(1, 4)
    const down = (seat: number) => gameOf(hub, 0).players[seat].lanes.filter(Boolean).length
    hub.wait(30_000)
    expect(gameOf(hub, 2).phase).not.toBe('placing')
    expect(viewOf(hub.devices[0]).rows.map(({ doing }) => doing)).toEqual(['fighting', 'fighting', 'ready', 'ready'])
    // The computer player across from the person puts its cards down when it likes, and then waits for them.
    for (let i = 0; i < 10 && down(1) < gameOf(hub, 0).opening[1]; i++) hub.wait(500)
    expect(gameOf(hub, 0)).toMatchObject({ phase: 'placing', turns: 0 })
    expect([down(0), down(1)]).toEqual([0, gameOf(hub, 0).opening[1]])
    // Their time begins once their device has shown everything, or after eight seconds.
    hub.wait(9_000)
    expect([gameOf(hub, 0).phase, down(0)]).toEqual(['playing', gameOf(hub, 0).opening[0]])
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
