import { describe, expect, it } from 'vitest'
import { act, cards, choose, hold, missing, myTurn, named, refusal, stack, table, totals, useTarot } from '../testing'
import { playAction, taroker } from '../rules'
import { withPlayer, type TarokerState } from '../state'

const [ME, ASH, VESPER] = [0, 1, 2]
const mine = (state: TarokerState) => state.players[ME]
/** Only player 0 has a hand left to play. */
const lastTurn = (state: TarokerState) => [ME, ASH, VESPER].reduce((next, seat) => withPlayer(next, seat, () => ({ handsLeft: seat === ME ? 1 : 0 })), state)

it('Hexed Justice: Swords and Pentagrams gain 2, and rivals lose a card for each Cup and Wand', () => {
  const state = useTarot(table(myTurn(), ME, 'Kc Kw Ks'), 'hexed-justice', ME)
  expect(totals(state, ME)).toEqual([41])
  expect(state.players.slice(1).reduce((sum, { discards }) => sum + discards.length, 0)).toBe(2)
  expect([mine(state).discards, missing(state)]).toEqual([[], null])
})

it('Hexed Moon: the card you pick gains 8, and others of its suit lose 5', () => {
  // A flush of 39, 5 and 4. The Jack loses 5, the 8 too, the 5 all it has, and so does the 2.
  expect(totals(choose(useTarot(table(myTurn(), ASH, 'Kc Jc 8c 5c 2c'), 'hexed-moon', ASH), 'cups-K'), ASH)).toEqual([39])
  expect(totals(choose(useTarot(table(myTurn(), ASH, 'Kc Kp'), 'hexed-moon', ASH), 'cups-K'), ASH)).toEqual([34])
})

it('Hexed Hierophant: after the last turn you swap its Swords and Pentagrams, and the type stays', () => {
  let state = useTarot(table(myTurn(), ME, '3s 3p 3c'), 'hexed-hierophant', ME)
  state = act(hold(lastTurn(state), ME, '2w Kw Qc 4c 5c 6w 7w 9w'), playAction(ME, cards('2w')))
  expect([state.phase, state.pending]).toMatchObject(['playing', { tarot: 'hexed-hierophant', options: ['swords-3', 'pentagrams-3'], min: 0, max: 2 }])
  state = choose(choose(state, 'swords-3', 'pentagrams-3'), 'wands-K', 'cups-Q')
  expect([totals(state, ME), mine(state).played[0].hand, state.phase, missing(state)]).toEqual([[28, 2], 'three-of-a-kind', 'roundEnd', null])
})

describe('Hexed Magician', () => {
  it('discards your whole hand, and then draws until you have guessed the suit right twice', () => {
    let state = useTarot(stack(hold(myTurn(), ME, '2c 3c Kp', ['hexed-magician']), ME, '9c 8s 7w 6w 5w'), 'hexed-magician')
    expect([named(mine(state).discards), mine(state).hand, mine(state).discardsLeft]).toEqual(['cups-2 cups-3 pentagrams-K', [], 2])
    state = choose(state, 'swords')
    expect(state.log.at(-1)).toMatchObject({ type: 'chose', suit: 'swords', isRight: false })
    state = choose(state, 'swords')
    expect(state.pending).toMatchObject({ step: 'second' })
    state = choose(choose(state, 'cups'), 'wands')
    expect([state.pending, named(mine(state).hand), state.turn]).toEqual([null, 'cups-9 swords-8 wands-7 wands-6', ME])
    // The others hear what was guessed, but not which card came.
    expect(JSON.stringify(taroker.viewFor(state, ASH).log.at(-1))).not.toContain('"rank"')
  })
  it('asks nothing when Tome of Escape has drawn the last cards', () => {
    const ready = withPlayer(hold(myTurn(), ME, 'Ac 3c Kp', ['hexed-magician']), ME, () => ({ active: [{ id: 238 }] }))
    const few = (text: string) => withPlayer(stack(ready, ME, text), ME, ({ draw }) => ({ draw: draw.slice(0, text.split(' ').length) }))
    const state = useTarot(few('9c 8s'), 'hexed-magician')
    expect([state.pending, state.turn, named(mine(state).hand), mine(state).draw]).toEqual([null, ME, 'cups-9 swords-8', []])
    expect(useTarot(few('9c 8s 7w'), 'hexed-magician').pending).toMatchObject({ of: 'suits' })
  })
  it('needs a card to discard', () => {
    expect(refusal(hold(myTurn(), ME, '', ['hexed-magician']), { type: 'tarot', seat: ME, tarot: 'hexed-magician' })).toMatch(/no cards/)
  })
})

it('Hexed Emperor: you put your next five Tarots in any order', () => {
  let state = useTarot(myTurn(), 'hexed-emperor')
  const next = mine(state).tarotDeck.slice(0, 5)
  expect(state.pending).toMatchObject({ of: 'tarots', isOrder: true, options: next })
  state = choose(state, ...[...next].reverse())
  expect([mine(state).tarotDeck.slice(0, 5), missing(state)]).toEqual([[...next].reverse(), null])
})

describe('Hexed Hanged Man', () => {
  const bet = (top: string) => choose(useTarot(stack(hold(table(myTurn(), ASH, 'Kc Kp'), ME, '2p', ['hexed-hanged-man']), ME, top), 'hexed-hanged-man', ASH), 'cups-K')
  it('draws two for each right guess, and lets you stop', () => {
    let state = choose(bet('9c 8s 7p 6w 5w'), 'cups')
    expect([named(mine(state).hand), state.pending]).toMatchObject(['pentagrams-2 cups-9 swords-8', { of: 'offer', options: ['again', 'stop'] }])
    state = choose(choose(state, 'again'), 'pentagrams')
    state = choose(state, 'stop')
    expect([named(mine(state).hand), totals(state, ASH), state.pending]).toEqual(['pentagrams-2 cups-9 swords-8 pentagrams-7 wands-6', [26], null])
  })
  it('takes the card at stake when the first guess is wrong', () => {
    const state = choose(bet('9c 8s'), 'swords')
    expect([totals(state, ASH), named(state.players[ASH].discards), named(mine(state).discards), state.pending]).toEqual([[13], 'cups-K', 'cups-9', null])
  })
  it('lets you lose what you drew instead', () => {
    const wrong = choose(choose(choose(bet('9c 8s 7p 6w'), 'cups'), 'again'), 'cups')
    expect(wrong.pending).toMatchObject({ options: ['bet', 'drawn'] })
    expect(taroker.viewFor(wrong, ME).pending).toMatchObject({ cards: cards('9c 8s') })
    expect(taroker.viewFor(wrong, ASH).pending).toMatchObject({ cards: [], options: [], memo: [] })
    const [bets, drawn] = [choose(wrong, 'bet'), choose(wrong, 'drawn')]
    expect([totals(bets, ASH), named(mine(bets).hand)]).toEqual([[13], 'pentagrams-2 cups-9 swords-8'])
    expect([totals(drawn, ASH), named(mine(drawn).hand), missing(drawn)]).toEqual([[26], 'pentagrams-2', null])
  })
})

describe('Hexed Star', () => {
  const ended = (rival: string) => {
    const state = useTarot(table(table(myTurn(), ME, 'Kc Kp'), ASH, rival), 'hexed-star', ME)
    return act(hold(lastTurn(state), ME, '2p 2c 2w'), playAction(ME, cards('2p 2c 2w')))
  }
  it('gives 10 after the round when no other hand is of its type', () => {
    expect([totals(ended('9s'), ME), totals(ended('9s'), ASH)]).toEqual([[36, 6], [9]])
  })
  it('takes 5 from the others that are', () => {
    expect([totals(ended('9s 9w'), ME), totals(ended('9s 9w'), ASH), totals(ended('2s 2w'), ASH)]).toEqual([[26, 6], [13], [0]])
  })
})

it('Hexed Fool: the rank the Joker becomes leaves the hands of your rivals, held and played', () => {
  let state = hold(hold(table(myTurn(), ASH, 'Kc Kp'), ASH, 'Ks 3c'), VESPER, 'Kw Kc 9c')
  state = useTarot(hold(state, ME, 'Kp 5c', ['hexed-fool']), 'hexed-fool')
  const joker = mine(state).hand[2]
  expect(joker).toMatchObject({ joker: 2, made: 'hexed-fool' })
  state = act(state, playAction(ME, [cards('Kp')[0], joker], 'pair'))
  expect([totals(state, ME), totals(state, ASH), named(state.players[ASH].hand), named(state.players[VESPER].hand)]).toEqual([[26], [0], 'cups-3', 'cups-9'])
  expect([missing(state), JSON.stringify(state.players[ME].played).includes('hexed-fool')]).toEqual([null, false])
})
