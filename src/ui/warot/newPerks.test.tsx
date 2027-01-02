import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { warot } from '../../games/warot/rules'
import type { WarotState } from '../../games/warot/state'
import { act, attack, pass, playCard, seen, table, use } from '../../games/warot/testing'
import { playingCardName } from '../cards/catalogue'
import { screenFor } from '../table/screen'
import { Offered } from './layouts/Offered'
import { chooseAction, NOTHING, tableData } from './tableData'
import { tell } from './shows/telling'

/* The perks of A 1.0 on the table: Intel's two cards, the cards that Hunter and Doomsayer show, and the sparks on a Spellsword. */

const dataOf = (state: WarotState, seat = 0, busy = false) => tableData(warot.viewFor(state, seat), NOTHING, [], busy)
const laneOf = (state: WarotState, side: 'you' | 'them', lane: number, seat = 0) => dataOf(state, seat).lanes.find((one) => one.side === side && one.lane === lane)!.card!

describe('the two cards of Intel', () => {
  const asking = act(table({ lanes: ['2W', '3S'], perks: ['intel 2'] }, { lanes: ['KC', '3C'] }), use(0, 'two'))
  const offered = asking.pending?.type === 'choice' ? asking.pending.cards! : []
  it('lie in front of the table for their owner alone, once nothing is being shown any more', () => {
    expect(dataOf(asking).offer?.cards.map(({ id }) => id)).toEqual(['0', '1'])
    expect([dataOf(asking, 0, true).offer, dataOf(asking, 1).offer]).toEqual([null, null])
    expect(dataOf(asking).message.text).toBe('')
    for (const card of offered) expect(JSON.stringify(dataOf(asking, 1))).not.toContain(`"${playingCardName(card)}"`)
  })
  it('are two buttons that say what they are, and each answers with its card', () => {
    const html = renderToStaticMarkup(<Offered offer={dataOf(asking).offer!} screen={screenFor(1440, 900)} middle={40} onPick={() => {}} />)
    expect([...html.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map(([, name]) => name)).toEqual(offered.map(playingCardName))
    for (const [i, card] of offered.entries()) {
      const answer = chooseAction(warot.viewFor(asking, 0), { card: String(i) })!
      const state = act(asking, answer)
      expect(laneOf(state, 'you', 0).name).toContain(playingCardName(card))
      expect(dataOf(state).offer).toBeNull()
    }
  })
})

describe('a card that one of your perks shows', () => {
  const start = () => pass(pass(table({ lanes: ['8S', 'AC', '4P'], perks: ['hunter 8'] }, { lanes: ['9C', '5W', 'KP'] })))
  it('lies open for you with an eye in the colour of the perk, says why, and lies face down for everybody else', () => {
    const state = start()
    expect(laneOf(state, 'them', 1)).toMatchObject({ name: expect.stringContaining('5 of Wands'), look: { spiedBy: 'swords', isSeen: false } })
    expect(laneOf(state, 'them', 1).why.map(({ name }) => name)).toContain('Only you see it: Hunter')
    expect(laneOf(state, 'them', 0)).toMatchObject({ name: 'Face-down card', look: { spiedBy: null } })
    // Its owner sees it as always, and is not told.
    expect(laneOf(state, 'you', 1, 1)).toMatchObject({ look: { spiedBy: null, isSeen: false } })
    expect(laneOf(state, 'you', 1, 1).why.map(({ name }) => name).join()).not.toMatch(/Hunter|Only you/)
  })
  it('turns over after everything else has been shown', () => {
    const from = warot.viewFor(start(), 0)
    const to = warot.viewFor(seen(act(start(), attack(0, 1))), 0)
    const t = tell(from, to, () => {})
    for (const entry of t.news) t.done(entry)
    expect(t.outcome().players[1].lanes.map((held) => held && held.card)).toEqual([null, null, null])
    expect(t.spot()).toEqual([{ seat: 1, lane: 0 }])
    expect(t.scene().players[1].lanes[0]).toEqual(to.players[1].lanes[0])
    expect(t.outcome().players.map(({ lanes }) => lanes)).toEqual(to.players.map(({ lanes }) => lanes))
    expect(t.spot()).toEqual([])
  })
})

describe('a Hunter that moves to a new card', () => {
  it('lets both turn over together, after the new card has come down', () => {
    const before = act(pass(pass(table({ lanes: ['8S', 'AC', '4P'], perks: ['hunter 8'] }, { lanes: ['9C', '5W'], hand: ['3S'] }))), { type: 'draw', seat: 0 })
    const [from, to] = [before, act(before, playCard('1-2', 2, 1))].map((state) => warot.viewFor(state, 0))
    const t = tell(from, to, () => {})
    const cards = () => t.outcome().players[1].lanes.map((held) => held && held.card && playingCardName(held.card))
    expect(cards()).toEqual([null, '5 of Wands', null])
    expect(t.spot()).toEqual([{ seat: 1, lane: 2 }, { seat: 1, lane: 1 }])
    expect(cards()).toEqual([null, null, '3 of Swords'])
    expect(t.outcome().players.map(({ lanes }) => lanes)).toEqual(to.players.map(({ lanes }) => lanes))
  })
})

describe('the Spellsword', () => {
  const sparksOf = (more: Partial<WarotState['players'][number]>) => {
    const state = table({ lanes: ['8W', '5C'], perks: ['spellsword 8'] }, { lanes: ['9C'] })
    const now = { ...state, players: [{ ...state.players[0], ...more }, state.players[1]] }
    return [laneOf(now, 'you', 0).look.isSparking, laneOf(now, 'you', 1).look.isSparking]
  }
  it('sparks while a spell makes it stronger, and no other card does', () => {
    expect([sparksOf({}), sparksOf({ sparks: true })]).toEqual([[false, false], [true, false]])
  })
  it('does not give itself away while it lies face down', () => {
    const state = table({ lanes: ['9C'] }, { lanes: ['8W'], perks: ['spellsword 8'] })
    const now = { ...state, players: [state.players[0], { ...state.players[1], sparks: true as const }] }
    expect(laneOf(now, 'them', 0).look.isSparking).toBe(false)
  })
})
