/** Shared by the tests: whole online games in which everything that is sent is looked through. Spread over several files, which run side by side. */
import './quick.testing'
import { expect, it } from 'vitest'
import type { Game } from '../data'
import { WATCHER } from '../engine/turns'
import { anySettings } from '../games/taroker/testing'
import type { TarokerState } from '../games/taroker/state'
import { wildPlayer } from '../games/taroker/wild.testing'
import type { WarotState } from '../games/warot/state'
import type { TournamentState } from '../games/warot/tournament'
import { ONLINE } from './games'
import { Hub, tarokerBrain, warotBrain } from './hub.testing'
import { markHands, marksIn, markTaroker, markTournament, markWarot } from './secrets.testing'

/** Plays online games and looks, for every device and everything that is sent, for what must not be in it. */
function leaks(game: Game, first: number, last: number, size: number, settings: object | null, mode?: 'decks') {
  const found = new Set<string>()
  let looked = 0
  /** How often somebody was sent a round they only watch. */
  let watched = 0
  for (let seed = first; seed <= last; seed++) {
    const hub = new Hub(game, seed * 104_729, game === 'taroker' ? { ...anySettings(seed), wins: 1, lastRound: 4, timer: 0 } : settings, undefined, mode)
    for (let i = 0; i < size; i++) {
      const plain = game === 'warot' ? warotBrain(seed + i) : tarokerBrain(seed + i)
      // Some of them try whatever is possible, so that everything is played by someone.
      const wild = wildPlayer(seed * 10 + i)
      hub.join(`tab-${i}`, {}, (view, wasRefused) => {
        const move = plain(view)
        const { phase } = view as unknown as { phase: string }
        return move && game === 'taroker' && phase === 'playing' && i % 2 && !wasRefused ? wild(view as never) : move
      })
    }
    hub.onSent = (device, message) => {
      if (message.type === 'ping') return
      const text = JSON.stringify(message)
      for (const word of ['"seed"', '"veiled"', '"skies"', '"todo"', '"luck"', '"key-', '"joins"']) {
        if (text.includes(word) && !(message.type === 'room' && word === '"key-') && !(game === 'warot' && word === '"todo"')) found.add(`${message.type} has ${word}`)
      }
      if (message.type === 'room') {
        for (const other of hub.devices) if (other !== device && other.key && text.includes(other.key)) found.add('the key of another seat')
        return
      }
      if (message.type !== 'view' || !hub.room?.play) return
      looked++
      const { watching, duel } = message.view as { watching?: true; duel?: { watching?: true } }
      if (watching || duel?.watching) watched++
      const seat = Math.max(device.you, WATCHER)
      // What goes out is really the view of a watcher, and not that of a player.
      if (seat === WATCHER && JSON.stringify({ ...message.view, log: 0 }) !== JSON.stringify({ ...hub.truth(device), log: 0 })) found.add('a watcher gets something else')
      const { state } = hub.room.play
      const versions = 'entrants' in (state as object) ? [markTournament(state as TournamentState, seat, hub.watchedBy(device))] : game === 'warot' ? [markWarot(state as WarotState, seat)] : [markTaroker(state as TarokerState, seat), markHands(state as TarokerState, seat)]
      for (const version of versions) for (const mark of marksIn(JSON.stringify(ONLINE[game].viewFor(version, seat, hub.watchedBy(device))))) found.add(`${mark}, ${(state as { phase: string }).phase}, ${(state as TarokerState).pending?.type}`)
    }
    hub.devices.forEach((device) => (device.acted = 0))
    // Somebody looks on from the start, and somebody else comes too late to play.
    const early = hub.join('early')
    if (early.you >= 0) hub.say(early, { type: 'stand' })
    while (hub.room!.seats.length > size) hub.say(hub.devices[0], { type: 'seat', change: hub.room!.seats.findLastIndex(({ kind }) => kind === 'computer') })
    // What everyone brings is looked up in their profile, which takes a moment.
    if (mode) hub.wait(1000)
    hub.say(hub.devices[0], { type: 'start' })
    hub.join('late')
    expect(hub.devices.slice(-2).map(({ you }) => you)).toEqual([-1, -2])
    hub.play()
  }
  expect(looked).toBeGreaterThan(100)
  expect(watched).toBeGreaterThan(50)
  return [...found]
}

export const checkSecrets = (game: Game, first: number, last: number, size = game === 'warot' ? 2 : 4, settings: object | null = null, mode?: 'decks') =>
  it(`${game} for ${size}${mode ? ' with own decks' : ''} never sends anything hidden, in games ${first} to ${last}`, { timeout: 300_000 }, () => expect(leaks(game, first, last, size, settings, mode)).toEqual([]))
