import { describe, expect, it } from 'vitest'
import { cardId } from '../../engine/cards'
import { endRound } from './rounds'
import { warot } from './rules'
import type { WarotState } from './state'
import { act, attack, card, choose, lanesOf, names, pass, seen, table, use, useHand, type Side } from './testing'

/*
 * docs/rules/WAROT-ITEMS.md, "Changed cards": a 2 that was used and lives through the round is that 2 again, in its own suit.
 * One that dies stays what it became.
 */

const next = (state: WarotState) => act(state, { type: 'nextRound' })
/** Your 2 of Cups in lane 1 has been used, and it is your turn again. */
const changed = (you: Side = {}, them: Side = {}, seed = 3) => pass(act(table({ lanes: ['KS', '2C'], deck: ['9S', '8S'], ...you }, { lanes: ['QC', null], ...them }, seed), use(1, 'two')))
const became = (state: WarotState, lane = 1) => cardId(state.players[0].lanes[lane]!.card)

describe('a 2 that was used', () => {
  it('is what it became for the whole round, also in the turns after it', () => {
    const state = pass(pass(changed()))
    expect(became(state)).toBe(became(changed()))
    expect(became(state)).not.toBe('cups-2')
    expect(warot.viewFor(state, 0).players[0].lanes[1]).toMatchObject({ card: state.players[0].lanes[1]!.card, two: card('2C') })
  })
  it('is that 2 again if it lives through the round in play', () => {
    const state = seen(act(changed(), attack(0, 0)))
    expect(state).toMatchObject({ phase: 'roundEnd', winner: 0 })
    expect(names(state.players[0].deck)).toEqual(['swords-9', 'swords-8', 'swords-K', 'cups-2'])
    expect(JSON.stringify(state.players[0].deck)).not.toContain('marks')
    // Your deck by rank counts it as a 2.
    const { step } = warot.viewFor(next(state), 0)
    expect(step?.type === 'arrange' && step.left[1]).toBe(1)
  })
  it('is that 2 again if it is in the hand when the round ends', () => {
    // An Ace takes its place, so it goes into the hand as what it is now. Only a 2 to 6 can be swapped like that.
    const small = Array.from({ length: 200 }, (_, seed) => changed({ hand: ['AW'], perks: ['subterfuge A'] }, {}, seed)).find((state) => /-[3-6]$/.test(became(state)))!
    const now = became(small)
    const inHand = act(small, useHand('0-2', 1))
    expect(names(inHand.players[0].hand)).toEqual([now])
    const state = seen(act(inHand, attack(0, 0)))
    expect(state.winner).toBe(0)
    expect(names(state.players[0].deck).sort()).toEqual(['cups-2', 'swords-8', 'swords-9', 'swords-K', 'wands-A'])
  })
  it('is that 2 again in a hand that is kept after a draw both agreed on', () => {
    const state = changed()
    const { lanes } = state.players[0]
    const held = { ...state, players: [{ ...state.players[0], lanes: [lanes[0], null, null], hand: [lanes[1]!] }, state.players[1]] }
    expect(names(endRound(held, null, 'asked').players[0].hand)).toEqual(['cups-2'])
  })
  it('stays what it became if it dies', () => {
    const now = changed()
    const beats = became(now).endsWith('A') ? '5C' : became(now).endsWith('K') ? 'AP' : 'KP'
    const state = seen(act({ ...now, turn: 1, players: [now.players[0], { ...now.players[1], lanes: [{ key: 'x', card: card(beats) }, null, null] }] }, attack(0, 1, 1)))
    expect(names(state.players[0].lost)).toEqual([became(now)])
    expect(JSON.stringify(state.players[0].lost)).not.toContain('marks')
    // That is also how it comes back out of the discard, and how it goes into the deck in the end.
    const won = endRound(state, 0)
    expect(names(won.players[0].lost)).toEqual([became(now)])
    expect(names(next(won).players[0].lost)).toEqual([became(now)])
  })
  it('stays what it became if the round is lost with it, in play or in the hand', () => {
    const state = changed()
    for (const winner of [1, null]) expect(names(endRound(state, winner).players[0].lost)).toEqual(['swords-K', became(state)])
    const { lanes } = state.players[0]
    const inHand = { ...state, players: [{ ...state.players[0], lanes: [null, null, null], hand: [lanes[1]!] }, state.players[1]] }
    expect(names(endRound(inHand, 1).players[0].lost)).toEqual([became(state)])
  })
  it('is that 2 again when it goes under the deck during the round', () => {
    // As a 3 with Shield Pack it can be used from the hand, and then goes under the deck.
    const held = { key: 'two', card: card('3P'), marks: { two: card('2C') } }
    const start = table({ lanes: ['9S'], perks: ['shield-pack 3'], mana: { blue: 2 }, deck: ['5C', '6C'] }, { lanes: ['9C'] })
    const state = act({ ...start, players: [{ ...start.players[0], hand: [held] }, start.players[1]] }, useHand('two', 0))
    expect(state.players[0].deck.at(-1)).toEqual({ key: 'two', card: card('2C') })
  })
  it('comes back to the hand as what it became with Infinite, and is that 2 again after the round', () => {
    const start = table({ lanes: ['KS', '9P'], marks: [{}, { two: card('2C') }], perks: ['infinite 9'] }, { lanes: ['QC'] })
    const state = seen(act({ ...start, turn: 1 }, attack(0, 1, 1)))
    expect(state.players[0].hand).toEqual([{ key: '0-1', card: card('9P'), marks: { deaths: 1, two: card('2C') } }])
    expect(names(endRound(state, 0).players[0].deck)).toContain('cups-2')
  })
  it('was changed again: what came on top is gone first, and then it is the 2', () => {
    // A Shapeshifter that was a 2, and is a copy of a King now.
    const start = table({ lanes: ['7W', '3P'], marks: [{ two: card('2C') }], hand: ['KS'], perks: ['shapeshifter 7'], mana: { white: 4 } }, { lanes: ['8C'] })
    const copy = act(start, use(0, 'shapeshifter'), choose('0-2'))
    expect(lanesOf(copy, 0)[0]).toBe('swords-K')
    expect(names(endRound(copy, 0).players[0].deck)).toContain('cups-2')
    // Dead, it is not a King any more, but still what the 2 became.
    expect(names(endRound(copy, 1).players[0].lost)).toEqual(['wands-7', 'pentagrams-3', 'swords-K'])
  })
  it('means nothing for a copy of a 2: that is its own card again', () => {
    const start = table({ lanes: ['7W', '3P'], hand: ['2S'], perks: ['shapeshifter 7'], mana: { white: 4 } }, { lanes: ['8C'] })
    const copy = act(pass(act(start, use(0, 'shapeshifter'), choose('0-2'))), use(0, 'two'))
    expect(copy.players[0].lanes[0]).toMatchObject({ marks: { was: card('7W') } })
    for (const winner of [0, 1]) {
      const { deck, lost } = endRound(copy, winner).players[0]
      expect(names([...deck, ...lost])).toContain('wands-7')
    }
  })
  it('is never told to the other player', () => {
    for (let seed = 0; seed < 40; seed++) {
      const state = changed({}, {}, seed)
      expect(JSON.stringify(warot.viewFor(state, 1))).not.toMatch(/"two":\{/)
      expect(JSON.stringify(warot.watch(state))).not.toMatch(/"two":\{/)
    }
  })
})
