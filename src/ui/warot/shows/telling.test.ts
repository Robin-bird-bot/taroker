import { describe, expect, it } from 'vitest'
import { WAROT_WAR_ITEMS } from '../../../data'
import { playBotGame } from '../../../games/warot/bots'
import { withGoods } from '../../../games/warot/goods'
import { createGame, warot } from '../../../games/warot/rules'
import { STANDARD } from '../../../games/warot/settings'
import type { WarotState } from '../../../games/warot/state'
import type { SeenCard } from '../../../games/warot/view'
import type { WarotScene } from '../tableData'
import { isEnded, tell } from './telling'

/* What the table shows in the middle of a move is put together from the view before it and the one after it. */

const ITEMS = WAROT_WAR_ITEMS.map(({ id }) => id)
/** Goes through whole games with everything switched on and every War item in both bags, or only these, and looks at every move as somebody sees it. */
function everyMove(seeds: number[], look: (from: WarotScene, to: WarotScene) => void, items = ITEMS) {
  for (const seed of seeds) {
    let last: WarotState | null = null
    playBotGame(seed, (state) => {
      const before = last
      last = state
      if (!before || before.round !== state.round || before.phase !== 'playing') return
      look(warot.viewFor(before, 0), warot.viewFor(state, 0))
      look(warot.watch(before), warot.watch(state))
    }, [0, 1].reduce((state, seat) => withGoods(state, seat, { items }), createGame(['You', 'Ash'], seed, STANDARD)))
  }
}
const marksOf = (held: SeenCard | null) => held && [held.frozen, held.burning, held.charged]

describe('telling a move on the Warot table', { timeout: 60_000 }, () => {
  it('ends with the table as it now is, once everything has been shown', () => {
    let count = 0
    everyMove([31, 32, 33, 34, 35, 36], (from, to) => {
      if (isEnded(to)) return
      const t = tell(from, to, () => {})
      for (const entry of t.news) t.done(entry)
      t.spot()
      const { players, hand } = t.outcome()
      expect(players.map(({ lanes, lost, cardsInHand, cardsInDeck }) => ({ lanes, lost, cardsInHand, cardsInDeck }))).toEqual(to.players.map(({ lanes, lost, cardsInHand, cardsInDeck }) => ({ lanes, lost, cardsInHand, cardsInDeck })))
      expect(hand).toEqual(to.hand)
      count++
    })
    expect(count).toBeGreaterThan(200)
  })
  it('keeps what the weather does for when it is shown', () => {
    const seen = new Set<string>()
    const weathers = ['storm', 'fiery', 'icy', 'void', 'windy', 'holy']
    // Until every weather has been there, which depends on who plays what.
    for (let seed = 41; seed < 120 && !weathers.every((id) => seen.has(id)); seed++) everyMove([seed], (from, to) => {
      if (isEnded(to)) return
      const t = tell(from, to, () => {})
      for (const entry of t.news) {
        if (entry.type !== 'weather' || t.news.some(({ type }) => type === 'cast' || type === 'shuffled')) continue
        for (const { seat, lane } of entry.struck) {
          const [now, old] = [t.outcome().players[seat].lanes[lane], from.players[seat].lanes[lane]]
          // A card that has just been put there had nothing on it.
          const isNew = t.news.some((each) => each.type === 'play' && each.seat === seat && each.lane === lane)
          if (now) expect(marksOf(now), entry.item).toEqual(isNew ? [0, false, false] : marksOf(old))
          // A 2 that was just used is another card before the wind comes.
          const isChanged = t.news.some(({ type }) => ['ability', 'perk', 'swap'].includes(type))
          if (old && !isNew && !isChanged && entry.item === 'windy') expect(now?.card).toEqual(old.card)
          seen.add(entry.item)
        }
      }
    }, weathers)
    expect([...seen]).toEqual(expect.arrayContaining(weathers))
  })
  it('keeps the cards in their places until the smoke has mixed them', () => {
    let count = 0
    for (let seed = 61; seed < 140 && count <= 3; seed++) everyMove([seed], (from, to) => {
      if (isEnded(to) || to.watching) return
      const t = tell(from, to, () => {})
      const smoke = t.news.find((entry) => entry.type === 'shuffled' && entry.by !== undefined)
      if (!smoke || smoke.type !== 'shuffled' || smoke.seat !== 0 || t.news.some(({ type }) => ['cast', 'weather', 'ability', 'perk', 'attached'].includes(type))) return
      const lanes = t.outcome().players[0].lanes
      from.players[0].lanes.forEach((old, lane) => {
        const isOther = t.news.some((entry) => (entry.type === 'play' && entry.seat === 0 && entry.lane === lane) || (entry.type === 'fight' && entry.lost.some((dead) => dead.seat === 0 && dead.lane === lane)))
        if (old && !isOther) expect(lanes[lane]?.card).toEqual(old.card)
      })
      count++
    })
    expect(count).toBeGreaterThan(3)
  })
})
