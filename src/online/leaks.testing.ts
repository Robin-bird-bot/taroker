/** Shared by the tests: whole online games in which everything that is sent is looked through. Spread over several files, which run side by side. */
import { expect, it } from 'vitest'
import type { Game } from '../data'
import { anySettings } from '../games/taroker/testing'
import type { TarokerState } from '../games/taroker/state'
import { wildPlayer } from '../games/taroker/wild.testing'
import type { WarotState } from '../games/warot/state'
import type { TournamentState } from '../games/warot/tournament'
import { ONLINE } from './games'
import { Hub, tarokerBrain, warotBrain } from './hub.testing'
import { markHands, marksIn, markTaroker, markTournament, markWarot } from './secrets.testing'

/** Plays online games and looks, for every device and everything that is sent, for what must not be in it. */
function leaks(game: Game, first: number, last: number, size: number) {
  const found = new Set<string>()
  let looked = 0
  /** How often somebody was sent a round they only watch. */
  let watched = 0
  for (let seed = first; seed <= last; seed++) {
    const hub = new Hub(game, seed * 104_729, game === 'taroker' ? { ...anySettings(seed), wins: 1, lastRound: 4, timer: 0 } : null)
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
      if ((message.view as { duel?: { watching?: true } }).duel?.watching) watched++
      const { state } = hub.room.play
      const versions = 'entrants' in (state as object) ? [markTournament(state as TournamentState, device.you, hub.watchedBy(device))] : game === 'warot' ? [markWarot(state as WarotState, device.you)] : [markTaroker(state as TarokerState, device.you), markHands(state as TarokerState, device.you)]
      for (const version of versions) for (const mark of marksIn(JSON.stringify(ONLINE[game].viewFor(version, device.you, hub.watchedBy(device))))) found.add(`${mark}, ${(state as { phase: string }).phase}, ${(state as TarokerState).pending?.type}`)
    }
    hub.devices.forEach((device) => (device.acted = 0))
    hub.say(hub.devices[0], { type: 'start' })
    hub.play()
  }
  expect(looked).toBeGreaterThan(100)
  if (game === 'warot' && size > 2) expect(watched).toBeGreaterThan(50)
  return [...found]
}

export const checkSecrets = (game: Game, first: number, last: number, size = game === 'warot' ? 2 : 4) =>
  it(`${game} for ${size} never sends anything hidden, in games ${first} to ${last}`, { timeout: 300_000 }, () => expect(leaks(game, first, last, size)).toEqual([]))
