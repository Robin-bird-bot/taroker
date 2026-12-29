import { describe, expect, it } from 'vitest'
import { act, cards, choose, hold, missing, myTurn, named, refusal, stack, table, totals, useTarot } from '../testing'
import { playAction } from '../rules'
import { withPlayer } from '../state'

const [ME, ASH, VESPER] = [0, 1, 2]

describe('Fiery Justice', () => {
  it.each([
    ['Kp Kc', 28], // only the King of Pentagrams
    ['As', 17], // a High Card gains 6
    ['5c 6p 7c 8c 9w', 45], // a straight does too, and two of its cards gain 2
  ])('turns %s into %i', (text, total) => {
    expect(totals(useTarot(table(myTurn(), ASH, text), 'fiery-justice', ASH), ASH)).toEqual([total])
  })
})

describe('Fiery Emperor', () => {
  it.each([
    ['Kp Kc 3s 3w', 38], // 3 for each King
    ['Kp Kc', 36], // only face cards: 10 instead
    ['3s 3w', 6],
  ])('turns %s into %i', (text, total) => {
    expect(totals(useTarot(table(myTurn(), ASH, text), 'fiery-emperor', ASH), ASH)).toEqual([total])
  })
})

describe('Fiery Devil', () => {
  it('burns as many face cards as you pick, for 4 points each', () => {
    const asked = useTarot(hold(table(myTurn(), ME, 'Ap Ac'), ME, 'Kc Qs Jw 2p', ['fiery-devil']), 'fiery-devil', ME)
    expect(asked.pending).toMatchObject({ tarot: 'fiery-devil', of: 'hand', options: ['cups-K', 'swords-Q', 'wands-J'], min: 1, max: 3 })
    const state = choose(asked, 'cups-K', 'swords-Q')
    expect([totals(state, ME), named(state.players[ME].hand)]).toEqual([[30], 'wands-J pentagrams-2'])
    expect(named(state.players[ME].played[0].tarots[0].cards)).toBe('cups-K swords-Q')
    expect(missing(state)).toBeNull()
  })
  it('needs a face card', () => {
    const state = hold(table(myTurn(), ME, 'Ap Ac'), ME, '2p Ks', ['fiery-devil'])
    expect(refusal(hold(state, ME, '2p', ['fiery-devil']), { type: 'tarot', seat: ME, tarot: 'fiery-devil', on: { seat: ME, hand: 0 } })).toMatch(/face card/)
    // The King goes into the hand itself, so there is none left to burn.
    expect(refusal(state, playAction(ME, cards('Ks'), 'high-card', ['fiery-devil']))).toMatch(/face card/)
  })
})

describe('Fiery Chariot', () => {
  const begun = () => useTarot(stack(hold(myTurn(), ME, 'Kc Ks 9c 9w 2p', ['fiery-chariot']), ME, '2c 3c 4w 5s'), 'fiery-chariot')
  it('makes room for a second hand that is free, with three more cards in between', () => {
    const between = act(begun(), playAction(ME, cards('Kc Ks')))
    expect([between.turn, named(between.players[ME].hand), between.players[ME].handsLeft]).toEqual([ME, 'cups-9 wands-9 pentagrams-2 cups-2 cups-3 wands-4', 2])
    const state = act(between, playAction(ME, cards('9c 9w')))
    expect([state.turn, totals(state, ME), state.players[ME].handsLeft, state.players[ME].hand.length, missing(state)]).toEqual([ASH, [26, 18], 2, 7, null])
  })
  it('costs no more when you stop after one', () => {
    const state = act(act(begun(), playAction(ME, cards('Kc Ks'))), { type: 'done', seat: ME })
    expect([state.turn, totals(state, ME), state.players[ME].handsLeft]).toEqual([ASH, [26], 2])
  })
  it('gives a second hand in the last turn as well', () => {
    const last = act(withPlayer(begun(), ME, () => ({ handsLeft: 1 })), playAction(ME, cards('Kc Ks')))
    expect([last.turn, last.players[ME].handsLeft]).toEqual([ME, 0])
    expect(totals(act(last, playAction(ME, cards('9c 9w'))), ME)).toEqual([26, 18])
  })
  it('is played at the start of a turn, and once', () => {
    const between = act(hold(begun(), ME, 'Kc Ks 9c 9w', ['fiery-chariot#2']), playAction(ME, cards('Kc Ks')))
    for (const state of [between, hold(begun(), ME, 'Kc Ks', ['fiery-chariot#2'])]) {
      expect(refusal(state, { type: 'tarot', seat: ME, tarot: 'fiery-chariot#2' })).toMatch(/start of your turn/)
    }
  })
})

it('Fiery Sun: a rank burns in every hand and on the table, and the hand gains 2 for each card', () => {
  let state = hold(hold(hold(table(table(myTurn(), ME, 'Ap Ac'), ASH, '9c 9p 4s 4p'), ASH, '9s 9w 4c'), VESPER, '3p'), ME, '9c 2p', ['fiery-sun'])
  state = choose(useTarot(state, 'fiery-sun', ME), '9')
  // Two on the table, two in Ash's hand and one in yours.
  expect([totals(state, ME), totals(state, ASH), state.players[ASH].played[0].hand]).toEqual([[32], [8], 'two-pair'])
  expect(state.players.map(({ hand }) => named(hand))).toEqual(['pentagrams-2', 'cups-4', 'pentagrams-3'])
})

describe('Fiery Lovers', () => {
  it('joins two hands into one with both bonuses, under the better name', () => {
    let state = table(table(myTurn(), ME, 'Ap Ac As 5p 5c'), ME, 'Qp Qc Qs Qw')
    expect(totals(state, ME)).toEqual([51, 58])
    state = useTarot(state, 'fiery-lovers', ME)
    // 91 for the cards, 8 and 10 for the hands, 3 more for four cards and 3 less for five.
    expect([totals(state, ME), state.players[ME].played.length, state.players[ME].played[0].hand]).toEqual([[106], 1, 'four-of-a-kind'])
    expect(missing(state)).toBeNull()
  })
  it('asks which one when there are more, and brings its Tarots along', () => {
    let state = table(table(table(myTurn(), ME, 'Kp Kw'), ME, '5p'), ME, '7w', ['star'])
    state = useTarot(state, 'fiery-lovers', ME)
    const [, , seven] = state.players[ME].played
    expect(state.pending).toMatchObject({ of: 'hands', options: state.players[ME].played.slice(1).map(({ id }) => String(id)) })
    state = choose(state, String(seven.id))
    // Two Kings and a 7: 33, 3 more each, and The Star gives its Wands 3 again.
    expect([totals(state, ME), state.players[ME].played[0].tarots.map(({ tarot }) => tarot)]).toEqual([[48, 5], ['fiery-lovers', 'star']])
  })
  it('needs two hands', () => {
    expect(refusal(hold(table(myTurn(), ME, 'Kp Kw'), ME, '2p', ['fiery-lovers']), { type: 'tarot', seat: ME, tarot: 'fiery-lovers', on: { seat: ME, hand: 0 } })).toMatch(/two hands/)
  })
})

describe('Fiery Wheel', () => {
  it('passes cards to a neighbour, who discards as many. Then you draw back up', () => {
    let state = useTarot(hold(myTurn(4), ME, '9c 4s 2p 3p', ['fiery-wheel']), 'fiery-wheel')
    expect(state.pending).toMatchObject({ of: 'hand', options: ['cups-9', 'swords-4'], min: 1, max: 2 })
    state = choose(state, 'cups-9', 'swords-4')
    expect(state.pending).toMatchObject({ of: 'players', options: ['1', '3'] })
    const before = state.players[3]
    state = choose(state, '3')
    const after = state.players[3]
    expect([after.hand.length, after.discards.length, named(after.hand.slice(-2))]).toEqual([before.hand.length, 2, 'cups-9@0 swords-4@0'])
    expect([state.players[ME].hand.length, state.turn, missing(state)]).toEqual([7, ME, null])
  })
  it('has nobody to choose from with two players', () => {
    const state = choose(useTarot(hold(myTurn(2), ME, '9c 2p', ['fiery-wheel']), 'fiery-wheel'), 'cups-9')
    expect([state.pending, named(state.players[ASH].hand.slice(-1))]).toEqual([null, 'cups-9@0'])
  })
  it('needs a Cup or a Sword', () => {
    expect(refusal(hold(myTurn(), ME, '9p 2w *', ['fiery-wheel']), { type: 'tarot', seat: ME, tarot: 'fiery-wheel' })).toMatch(/Cups or Swords/)
  })
})

it.each([
  ['9s 9w', '9c', 30], // the same rank twice
  ['Kc Kp', '9c', 29], // the same suit once
  ['Kc Kp', '*', 26],
])('Fiery Fool on %s, with %s on top of the deck, makes it %i', (text, top, total) => {
  const state = useTarot(stack(table(myTurn(), ASH, text), ME, top), 'fiery-fool', ASH)
  expect([totals(state, ASH), missing(state)]).toEqual([[total], null])
})
