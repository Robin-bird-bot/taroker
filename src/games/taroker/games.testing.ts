import { expect, it } from 'vitest'
import { playBotGame } from './bots'
import { TAROT_IDS, tarotOf, WINS_NEEDED, type TarotId } from './state'
import { missing } from './testing'
import { taroker } from './rules'

/** Bots play whole games. Every card is counted after every single action. */
export function checkGames(seats: number, games: number, first = 1) {
  it(`${seats} players: all ${games} games finish with one winner, no card is lost, and every Tarot gets used`, () => {
    const used = new Set<TarotId>()
    for (let seed = first; seed < first + games; seed++) {
      const game = playBotGame(seats, seed * 7919, undefined, (state, action) => {
        const wrong = missing(state)
        if (wrong) throw new Error(`Seed ${seed * 7919}: ${wrong} after ${JSON.stringify(action)}`)
        if (action?.type === 'tarot') used.add(tarotOf(action.tarot))
        if (action?.type === 'play') action.tarots?.forEach((id) => used.add(tarotOf(id)))
        for (const player of taroker.viewFor(state, 0).players) for (const hand of player.played) if (hand.total < 0) throw new Error('a hand below 0')
      })
      expect(game.phase).toBe('gameOver')
      expect(game.players[game.champion!].wins).toBe(WINS_NEEDED)
    }
    expect([...used].sort()).toEqual([...TAROT_IDS].sort())
  }, 90_000)
}
