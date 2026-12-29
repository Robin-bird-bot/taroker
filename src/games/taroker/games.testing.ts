import { expect, it } from 'vitest'
import { playBotGame } from './bots'
import { constellation } from './constellations'
import { partsOf, RITUAL_IDS } from './rituals'
import { taroker } from './rules'
import { stepPoints } from './scoring'
import { STANDARD } from './settings'
import { TAROT_IDS, tarotOf, type RitualId, type TarotId } from './state'
import { missing } from './testing'
import { THEMED_IDS } from './themes'

/** Bots hardly ever find these worth their Burden. `bots/themed.test.ts` checks that they know when they are. */
const SELDOM: TarotId[] = ['celestial-moon', 'celestial-justice', 'celestial-judgement', 'plagued-world']

/** Bots play whole games. Every card is counted after every single action, and every score is added up again. */
export function checkGames(seats: number, games: number, first = 1) {
  it(`${seats} players: all ${games} games finish with one winner, no card is lost, and every Tarot and Ritual gets used`, () => {
    const used = new Set<TarotId>()
    const played = new Set<RitualId>()
    for (let seed = first; seed < first + games; seed++) {
      const game = playBotGame(seats, seed * 7919, undefined, (state, action) => {
        const wrong = missing(state)
        if (wrong) throw new Error(`Seed ${seed * 7919}: ${wrong} after ${JSON.stringify(action)}`)
        if (action?.type === 'tarot') used.add(tarotOf(action.tarot))
        if (action?.type === 'play') action.tarots?.forEach((id) => used.add(tarotOf(id)))
        if (action?.type === 'place') [action.ritual, action.partner].forEach((id) => id !== undefined && played.add(id))
        for (const { active } of state.players) active.flatMap(partsOf).forEach((id) => played.add(id))
        // Only these change what hands on the table are worth.
        if (!action || !['play', 'tarot', 'power', 'choose'].includes(action.type)) return
        for (const player of taroker.viewFor(state, 0).players) {
          for (const { total, steps, faceDown } of player.played) {
            if (total < 0 && !constellation(state.constellation).below) throw new Error('a hand below 0')
            if (!faceDown && steps.reduce((sum, step) => sum + stepPoints(step), 0) !== total) throw new Error(`Seed ${seed * 7919}: a hand of ${total} does not add up`)
          }
        }
      })
      expect(game.phase).toBe('gameOver')
      expect(game.champions.map((seat) => game.players[seat].wins)).toEqual([STANDARD.wins])
    }
    expect([...used]).toEqual(expect.arrayContaining([...TAROT_IDS, ...THEMED_IDS.filter((id) => !SELDOM.includes(id))]))
    // One or two may miss out by chance. `bots/rituals.test.ts` has a round with every single one.
    expect(RITUAL_IDS.filter((id) => !played.has(id)).length).toBeLessThanOrEqual(2)
  }, 180_000)
}
