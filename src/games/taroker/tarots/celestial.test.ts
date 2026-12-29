import { describe, expect, it } from 'vitest'
import { act, backToMe, cards, choose, hold, missing, myTurn, named, refusal, stack, table, totals, useTarot } from '../testing'
import { drawCards } from '../drawing'
import { playAction, taroker } from '../rules'
import { scoreHand } from '../scoring'
import type { TarokerState } from '../state'
import { changeSky } from '../underSky'

const [ME, ASH] = [0, 1]
const mine = (state: TarokerState) => state.players[ME]

it('Celestial Justice: Swords and Wands gain 2, and you look at a card for each card there', () => {
  let state = useTarot(stack(table(myTurn(), ASH, 'Ks Kw'), ME, '2c 3c 4c'), 'celestial-justice', ASH)
  expect(state.pending).toMatchObject({ of: 'deck', options: ['cups-2', 'cups-3'], min: 0, max: 2 })
  state = choose(state, 'cups-2')
  expect([totals(state, ASH), named(mine(state).draw.slice(0, 2)), named(mine(state).discards), missing(state)]).toEqual([[30], 'cups-3 cups-4', 'cups-2', null])
})

it('Celestial Magician: you discard three of your next six cards', () => {
  let state = useTarot(stack(myTurn(), ME, '2c 3c 4c 5c 6c 7c'), 'celestial-magician')
  expect(refusal(state, { type: 'choose', seat: ME, picks: ['cups-2', 'cups-3'] })).toBe('Pick 3.')
  // Nobody else is told which cards they are.
  expect(taroker.viewFor(state, ASH).pending).toMatchObject({ options: [], cards: [] })
  state = choose(state, 'cups-3', 'cups-5', 'cups-7')
  expect([named(mine(state).draw.slice(0, 3)), named(mine(state).discards)]).toEqual(['cups-2 cups-4 cups-6', 'cups-3 cups-5 cups-7'])
})

describe('Celestial Hermit', () => {
  const begun = () => useTarot(stack(hold(myTurn(), ME, 'Kc 3c', ['celestial-hermit']), ME, '9c 9s 8c 8s 2p 4w 6w Jp Qw As'), 'celestial-hermit')
  it('sets your hand aside, and you play every kind of hand once with ten new cards, all for one turn', () => {
    let state = begun()
    expect([mine(state).hand.length, named(mine(state).aside), mine(state).handsLeft]).toEqual([10, 'cups-K cups-3', 2])
    state = act(state, playAction(ME, cards('9c 9s')))
    expect(refusal(state, playAction(ME, cards('8c 8s')))).toBe('Play another kind of hand.')
    state = act(state, playAction(ME, cards('As')))
    expect(refusal(state, playAction(ME, cards('Qw')))).toBe('Play another kind of hand.')
    expect([state.turn, mine(state).handsLeft, mine(state).hand.length]).toEqual([ME, 2, 7])
    state = act(state, { type: 'done', seat: ME })
    expect([state.turn, totals(state, ME), mine(state).discards.length, mine(state).aside]).toEqual([ASH, [18, 11], 7, []])
    expect([named(mine(state).hand.slice(0, 2)), mine(state).hand.length, missing(state)]).toEqual(['cups-K cups-3', 7, null])
  })
  it('can only begin a turn, and has no room for a discard', () => {
    expect(refusal(begun(), { type: 'discard', seat: ME, cards: [named(mine(begun()).hand.slice(0, 1))] })).toMatch(/done/)
    const state = act(useTarot(hold(myTurn(), ME, 'Kc Ks 9c 9w', ['fiery-chariot', 'celestial-hermit']), 'fiery-chariot'), playAction(ME, cards('Kc Ks')))
    expect(refusal(state, { type: 'tarot', seat: ME, tarot: 'celestial-hermit' })).toMatch(/start of your turn/)
  })
})

describe('Celestial Moon', () => {
  const shown = () => useTarot(stack(hold(myTurn(), ME, ''), ME, '2c 3p 4w 5c'), 'celestial-moon')
  it('shows the cards up to a Wand or a Sword. You discard any, and put the rest back in any order', () => {
    expect(shown().pending).toMatchObject({ min: 0, max: 3, options: ['cups-2', 'pentagrams-3', 'wands-4'] })
    let state = choose(shown(), 'pentagrams-3')
    expect([state.pending, mine(state).discardsLeft]).toMatchObject([{ isOrder: true, options: ['cups-2', 'wands-4'] }, 2])
    state = choose(state, 'wands-4', 'cups-2')
    expect([named(mine(state).draw.slice(0, 3)), named(mine(state).discards)]).toEqual(['wands-4 cups-2 cups-5', 'pentagrams-3'])
  })
  it('gives each of them 3 points for the rest of the round', () => {
    let state = choose(choose(shown()), 'cups-2', 'pentagrams-3', 'wands-4')
    state = drawCards(state, ME, 4)
    // 2, 3 and 4 with 3 more each. The 5 was not shown.
    expect(mine(state).hand.map((card) => scoreHand([card])!.total)).toEqual([5, 6, 7, 5])
    expect(scoreHand([mine(state).hand[0]])!.steps.at(-1)).toMatchObject({ by: { kind: 'tarot', id: 'celestial-moon' }, cards: [3] })
  })
  it('asks for no order when one is left', () => {
    expect(choose(shown(), 'cups-2', 'pentagrams-3').pending).toBeNull()
  })
})

describe('Celestial Star', () => {
  const traded = () => choose(useTarot(stack(hold(myTurn(), ME, '2c 3c Kc', ['celestial-star']), ME, '9p 9s 7w'), 'celestial-star'), 'cups-2', 'cups-3')
  it('shows as many new cards as you trade', () => {
    expect(taroker.viewFor(traded(), ME).pending).toMatchObject({ of: 'offer', options: ['new', 'old'], cards: cards('9p 9s') })
  })
  it('lets you keep them', () => {
    const state = choose(traded(), 'new')
    expect([named(mine(state).hand), named(mine(state).discards)]).toEqual(['cups-K pentagrams-9 swords-9', 'cups-2 cups-3'])
  })
  it('or take yours back', () => {
    const state = choose(traded(), 'old')
    expect([named(mine(state).hand), named(mine(state).discards), missing(state)]).toEqual(['cups-2 cups-3 cups-K', 'pentagrams-9 swords-9', null])
  })
})

describe('Celestial Empress', () => {
  // Canis Major is out in these games: any flush gains 4.
  it.each([
    ['2c 9c', 'flush', 20], // 11, 5 and 4
    ['Kc Jc 9c 8c 5c 2c', 'flush', 57],
    ['4c 5c 6c 7c', 'straight-flush', 56], // 22, twice 15, and 4
    ['Kc Jc 9c 2c', 'flush', 44], // no penalty for having four cards
  ])('makes %s a %s of %i', (text, hand, total) => {
    const state = act(useTarot(hold(myTurn(), ME, `${text} 3p`, ['celestial-empress']), 'celestial-empress'), playAction(ME, cards(text)))
    expect([mine(state).played[0].hand, totals(state, ME)]).toEqual([hand, [total]])
  })
  it('only lasts for this turn', () => {
    const state = backToMe(act(useTarot(hold(myTurn(), ME, '2c 9c 3p', ['celestial-empress']), 'celestial-empress'), playAction(ME, cards('3p'))))
    expect(refusal(hold(state, ME, '2c 9c'), playAction(ME, cards('2c 9c')))).toBe('That is not a hand.')
  })
})

describe('Celestial Judgement', () => {
  it('adds the cards you want to the hands they fit', () => {
    let state = useTarot(stack(table(table(myTurn(), ME, '9s 9w'), ME, '5c 6p 7c 8c 9p'), ME, '9c 10w 2p Js *'), 'celestial-judgement')
    // The 9 fits the pair and the 10 goes on after the straight. A Joker fits anywhere.
    expect(state.pending).toMatchObject({ options: ['cups-9', 'wands-10', 'joker-1'], min: 0 })
    expect(taroker.viewFor(state, ME).pending).toMatchObject({ cards: cards('9c 10w 2p Js *') })
    state = choose(state, 'cups-9', 'wands-10')
    expect([totals(state, ME), named(mine(state).discards)]).toEqual([[27, 45], 'pentagrams-2 swords-J joker-1'])
    expect([named(mine(state).played[1].cards.map(({ card }) => card)), missing(state)]).toEqual(['wands-10 pentagrams-9 cups-8 cups-7 pentagrams-6 cups-5', null])
  })
  it('has room for one of two cards that go in the same place, and discards the other', () => {
    let state = useTarot(stack(table(hold(myTurn(), ME, '2c 3c'), ME, '5c 6p 7c 8c 9p'), ME, '10w 10c 2p 3s Ks'), 'celestial-judgement')
    state = choose(state, 'wands-10', 'cups-10')
    expect([totals(state, ME), named(mine(state).discards), missing(state)]).toEqual([[45], 'pentagrams-2 swords-3 swords-K cups-10', null])
  })
  it('discards all five when none fits', () => {
    const state = useTarot(stack(table(myTurn(), ME, '9s 9w'), ME, '2p 3p 4p 5p 6p'), 'celestial-judgement')
    expect([state.pending, mine(state).discards.length]).toEqual([null, 5])
  })
})

describe('Celestial Fool', () => {
  const drawn = () => useTarot(stack(hold(myTurn(), ME, 'Kc Ks 2p', ['celestial-fool']), ME, '9c 5s 7w'), 'celestial-fool')
  it('gives two Jokers, and nobody is told what they really are', () => {
    const { hand } = mine(drawn())
    expect(hand.slice(3).map((card) => 'joker' in card)).toEqual([true, true])
    for (const seat of [ME, ASH]) expect(JSON.stringify(taroker.viewFor(drawn(), seat))).not.toMatch(/cups-9|swords-5|"rank":"9","suit":"cups"/)
    expect(missing(drawn())).toBeNull()
  })
  it('lets you swap a played one for the card it stands for, and keep the real one', () => {
    const [, , , joker] = mine(drawn()).hand
    let state = backToMe(act(drawn(), playAction(ME, [cards('Kc')[0], joker])))
    expect(totals(state, ME)).toEqual([26])
    state = act(state, { type: 'power', seat: ME, tarot: 'celestial-fool', cards: ['swords-K'], on: { seat: ME, hand: 0, card: 1 } })
    expect([totals(state, ME), named(mine(state).hand).split(' ').includes('cups-9'), missing(state)]).toEqual([[26], true, null])
  })
  it('hides what Pluto made of a card, and that is what comes back', () => {
    const ready = stack(hold(myTurn(), ME, 'Kc Ks 2p', ['celestial-fool']), ME, '9c 5s 7w')
    // Pluto makes 2s, 3s, 4s and 5s of everything.
    const drawn = useTarot(changeSky(ready, 'pluto'), 'celestial-fool')
    expect(missing(drawn)).toBeNull()
    const joker = mine(drawn).hand.find((card) => card.veil !== undefined)!
    const state = act(drawn, { type: 'discard', seat: ME, cards: [named([joker])] })
    expect(missing(state)).toBeNull()
    expect(mine(state).discards).toHaveLength(1)
    expect(mine(state).discards.every((card) => 'rank' in card && '2345'.includes(card.rank))).toBe(true)
  })
  it('is known once it has been discarded', () => {
    const [, , , joker] = mine(drawn()).hand
    const state = act(drawn(), { type: 'discard', seat: ME, cards: [named([joker])] })
    expect(named(mine(state).discards)).toBe('cups-9')
  })
})
