import { describe, expect, it } from 'vitest'
import { act, burden, cards, choose, hold, missing, myTurn, named, newRound, refusal, table, totals, useTarot } from '../testing'
import { playAction } from '../rules'
import type { TarokerState } from '../state'

const [ME, ASH] = [0, 1]
const mine = (state: TarokerState) => state.players[ME]

it.each([
  ['Kc Kp', 30], // one of each, so all gain
  ['Kc Kp Ks', 41], // two against one: the King of Pentagrams loses 2
  ['Kc *', 28],
])('Corrupted Justice turns %s into %i', (text, total) => {
  expect(totals(useTarot(table(myTurn(), ASH, text), 'corrupted-justice', ASH), ASH)).toEqual([total])
})

describe('Corrupted Priestess', () => {
  const swapped = (lying: string, held: string, out: string[], into: string[]) =>
    choose(choose(useTarot(hold(table(myTurn(), ME, lying), ME, held, ['corrupted-priestess']), 'corrupted-priestess', ME), ...out), ...into)
  it('reads the hand again, and gives 10 when it is another type', () => {
    const state = swapped('9c 9p 4s 4w', '9s 9w 2p', ['swords-4', 'wands-4'], ['swords-9', 'wands-9'])
    expect([mine(state).played[0].hand, totals(state, ME), named(mine(state).hand)]).toEqual(['four-of-a-kind', [56], 'pentagrams-2 swords-4 wands-4'])
    expect(missing(state)).toBeNull()
  })
  it('gives nothing for the same type', () => {
    expect(totals(swapped('Kc Kp', 'Ac As 2p', ['cups-K', 'pentagrams-K'], ['cups-A', 'swords-A']), ME)).toEqual([22])
  })
  it('leaves the type as it was when the cards make no hand', () => {
    const state = swapped('Kc Kp', 'Qs 2p', ['pentagrams-K'], ['swords-Q'])
    expect([mine(state).played[0].hand, totals(state, ME)]).toEqual(['pair', [25]])
  })
})

describe('Corrupted Hanged Man', () => {
  it('draws up after a hand and lets you play two more of other types for free', () => {
    let state = act(useTarot(hold(myTurn(), ME, 'Kc Ks 5p', ['corrupted-hanged-man']), 'corrupted-hanged-man'), playAction(ME, cards('Kc Ks')))
    expect([state.turn, mine(state).hand.length, mine(state).handsLeft]).toEqual([ME, 7, 2])
    expect(refusal(hold(state, ME, '9c 9s 5p'), playAction(ME, cards('9c 9s')))).toBe('Play another kind of hand.')
    state = act(hold(state, ME, '9c 9s 5p 5w'), playAction(ME, cards('5p')))
    state = act(hold(state, ME, '9c 9s 5w 5c'), playAction(ME, cards('9c 9s 5w 5c')))
    expect([state.turn, mine(state).played.length, mine(state).handsLeft, mine(state).hand.length]).toEqual([ASH, 3, 2, 7])
  })
  it('can end after any of them, at no cost', () => {
    const state = act(act(useTarot(hold(myTurn(), ME, 'Kc Ks 5p', ['corrupted-hanged-man']), 'corrupted-hanged-man'), playAction(ME, cards('Kc Ks'))), { type: 'done', seat: ME })
    expect([state.turn, mine(state).handsLeft]).toEqual([ASH, 2])
  })
})

describe('Corrupted Tower', () => {
  const asked = (lying = 'Kc Kp') => useTarot(hold(table(myTurn(), ME, lying), ME, 'Ks Kw 2c 7p', ['corrupted-tower']), 'corrupted-tower', ME)
  it('adds a hand built through one of its cards, without counting that card twice', () => {
    const state = choose(asked(), 'swords-K', 'wands-K')
    expect([totals(state, ME), named(mine(state).hand), missing(state)]).toEqual([[52], 'cups-2 pentagrams-7', null])
  })
  it('picks the card that gives most', () => {
    // Through the Jack this would be nothing, and through the 7 it is a pair.
    expect(totals(choose(asked('7c'), 'pentagrams-7'), ME)).toEqual([14])
  })
  it('does not take cards that make no hand, and can be left alone', () => {
    expect(refusal(asked(), { type: 'choose', seat: ME, picks: ['swords-K', 'cups-2'] })).toMatch(/no hand/)
    expect(totals(choose(asked()), ME)).toEqual([26])
  })
})

it('Corrupted Hierophant: three Rituals, and two cards for each you discard', () => {
  const before = myTurn()
  let state = useTarot(before, 'corrupted-hierophant')
  const came = mine(state).rituals.slice(-3)
  expect(state.pending).toMatchObject({ of: 'rituals', options: came.map(String), min: 0, max: 3 })
  state = choose(state, String(came[0]), String(came[2]))
  expect([mine(state).rituals.length - mine(before).rituals.length, mine(state).usedRituals.slice(-2), mine(state).hand.length]).toEqual([1, [came[0], came[2]], 11])
  expect(missing(state)).toBeNull()
})

it.each([
  ['Kc Kp', 4],
  ['2c 2p', 26],
  ['Ac Ap', 22], // Aces stay 11
  ['7c 7p', 16],
])('Corrupted Strength turns %s into %i', (text, total) => {
  expect(totals(useTarot(table(myTurn(), ASH, text), 'corrupted-strength', ASH), ASH)).toEqual([total])
})

it('Corrupted Temperance: 5 for each Burden, and they are all cured after the round', () => {
  const state = useTarot(burden(table(myTurn(), ME, 'Kc Kp'), ME, { id: 'fiery', stacks: 3 }, { id: 'hexed', stacks: 1 }), 'corrupted-temperance', ME)
  expect(totals(state, ME)).toEqual([36])
  // The one it brings along comes after that.
  const { burdens } = mine(newRound(state))
  expect(burdens).toMatchObject([{ id: 'corrupted', stacks: 1 }])
})

describe('Corrupted Fool', () => {
  it.each([
    ['Kc *', 18], // the Joker's 13 are gone, and the King of Cups gains 5
    ['Kc Kp *', 31], // only the King beside it
    ['Kc Jc 8c 5c *', 66], // a flush: 37, 5 for each of the four, 5 and 4
  ])('turns %s into %i', (text, total) => {
    expect(totals(useTarot(table(myTurn(), ASH, text), 'corrupted-fool', ASH), ASH)).toEqual([total])
  })
  it('needs a Joker', () => {
    expect(refusal(hold(table(myTurn(), ASH, 'Kc Kp'), ME, '2p', ['corrupted-fool']), { type: 'tarot', seat: ME, tarot: 'corrupted-fool', on: { seat: ASH, hand: 0 } })).toMatch(/no Joker/)
  })
})
