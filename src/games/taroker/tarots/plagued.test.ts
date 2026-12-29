import { describe, expect, it } from 'vitest'
import { act, backToMe, burden, cards, choose, hold, missing, myTurn, named, newRound, refusal, table, totals, useTarot } from '../testing'
import { playAction } from '../rules'
import { withPlayer, type TarokerState } from '../state'

const [ME, ASH, VESPER] = [0, 1, 2]
const mine = (state: TarokerState) => state.players[ME]
/** These cards from the top of the deck lie on player 0's discard pile, from an earlier turn. */
const thrown = (state: TarokerState, text: string) => {
  const list = cards(text)
  const names = named(list).split(' ')
  const next = withPlayer(state, ME, ({ draw, hand }) => ({ discards: list, draw: draw.filter((card) => !names.includes(named([card]))), hand: hand.filter((card) => !names.includes(named([card]))) }))
  return { ...next, soFar: { ...next.soFar, discards: list.length } }
}

it('Plagued Justice: Cups and Pentagrams gain 2, and you draw a card for every hand in play', () => {
  const before = table(table(table(myTurn(), ASH, 'Kc Kp'), VESPER, '9s'), ME, '4s')
  const state = useTarot(before, 'plagued-justice', ASH)
  expect([totals(state, ASH), mine(state).hand.length - mine(before).hand.length]).toEqual([[30], 3])
})

describe('Plagued Hermit', () => {
  const played = () => useTarot(table(myTurn(), ASH, 'Kc Kp'), 'plagued-hermit', ASH)
  it('takes 2 from every card, and gives one card more whenever you draw', () => {
    const state = act(hold(played(), ME, '9c 9s 2p'), playAction(ME, cards('9c 9s')))
    expect([totals(state, ASH), state.pending, mine(state).hand.length]).toEqual([[22], null, 8])
  })
  it('or your last discard, if you have one from before', () => {
    let state = act(hold(thrown(played(), '3c 4c'), ME, '9c 9s 2p'), playAction(ME, cards('9c 9s')))
    expect(state.pending).toMatchObject({ tarot: 'plagued-hermit', of: 'offer', options: ['discard', 'draw'] })
    state = choose(state, 'discard')
    expect([named(mine(state).hand.slice(-1)), named(mine(state).discards), mine(state).hand.length, state.turn]).toEqual(['cups-4', 'cups-3', 8, ASH])
  })
})

it('Plagued Priestess: the hand loses the value of the cards you put there', () => {
  const state = choose(useTarot(hold(table(myTurn(), ASH, 'Kc Kp'), ME, '9c * 5s', ['plagued-priestess']), 'plagued-priestess', ASH), 'cups-9', 'joker-1')
  expect([totals(state, ASH), named(mine(state).hand), missing(state)]).toEqual([[7], 'swords-5', null])
})

describe('Plagued World', () => {
  it('gives up a hand so that you can play it again, draws 3 cards, and used Plagued Tarots go back in your deck', () => {
    const before = table(myTurn(), ME, 'Kc Kp', ['star'])
    const state = useTarot(before, 'plagued-world', ME)
    expect([mine(state).played, named(mine(state).discards), mine(state).handsLeft - mine(before).handsLeft]).toEqual([[], 'cups-K pentagrams-K', 1])
    expect(mine(state).hand.length - mine(before).hand.length).toBe(3)
    // The World itself is back in the deck too. The Star is not Plagued.
    expect([mine(state).tarotDeck.includes('plagued-world'), mine(state).usedTarots]).toEqual([true, ['star']])
    expect(missing(state)).toBeNull()
  })
  it('needs two cards', () => {
    expect(refusal(hold(table(myTurn(), ME, 'Kc'), ME, '2p', ['plagued-world']), { type: 'tarot', seat: ME, tarot: 'plagued-world', on: { seat: ME, hand: 0 } })).toMatch(/two cards/)
  })
})

describe('Plagued Devil', () => {
  it.each([
    ['7c', 'swords-5 swords-4'], // 2 above 5: the newest two
    ['Kc', 'swords-5 swords-4 swords-3 swords-2'], // 8 above 5, but there are only four
  ])('trades %s for %s', (card, came) => {
    const key = named(cards(card))
    const state = choose(useTarot(hold(thrown(myTurn(), '2s 3s 4s 5s'), ME, `${card} 3p`, ['plagued-devil']), 'plagued-devil'), key)
    expect([named(mine(state).hand), named(mine(state).discards.slice(-1)), missing(state)]).toEqual([`pentagrams-3 ${came}`, key, null])
  })
  it('needs a card above 5 and something to take back', () => {
    const use = { type: 'tarot', seat: ME, tarot: 'plagued-devil' } as const
    expect(refusal(hold(myTurn(), ME, 'Kc', ['plagued-devil']), use)).toMatch(/discard pile/)
    expect(refusal(hold(thrown(myTurn(), '2s'), ME, '5c *', ['plagued-devil']), use)).toMatch(/above 5/)
  })
})

describe('Plagued Chariot', () => {
  it('gives 5, infects an owner without Burdens, and stays with them', () => {
    let state = useTarot(table(myTurn(), ASH, 'Kc Kp'), 'plagued-chariot', ASH)
    expect([totals(state, ASH), state.players[ASH].burdens]).toEqual([[31], [{ id: 'plagued', stacks: 1 }]])
    state = newRound(state)
    expect([state.players[ASH].tarots.includes('plagued-chariot'), mine(state).tarotDeck.includes('plagued-chariot'), missing(state)]).toEqual([true, false, null])
  })
  it('only gives 5 to someone who has a Burden already', () => {
    const state = useTarot(burden(table(myTurn(), ASH, 'Kc Kp'), ASH, { id: 'fiery', stacks: 1 }), 'plagued-chariot', ASH)
    expect([totals(state, ASH), state.players[ASH].burdens.length, newRound(state).players[ASH].tarots.includes('plagued-chariot')]).toEqual([[31], 1, false])
  })
  it('gets another name when its new owner has one of their own', () => {
    let state = useTarot(table(myTurn(), ASH, 'Kc Kp'), 'plagued-chariot', ASH)
    state = newRound(withPlayer(state, ASH, ({ tarotDeck }) => ({ tarotDeck: [...tarotDeck, 'plagued-chariot'] })))
    const { tarots, tarotDeck } = state.players[ASH]
    expect([...tarots, ...tarotDeck].filter((held) => held.startsWith('plagued-chariot')).sort()).toEqual(['plagued-chariot', 'plagued-chariot#2'])
  })
})

it('Plagued Death: you give up a hand, and its ranks leave every played hand', () => {
  const before = table(table(table(myTurn(), ME, '9c 9p'), ASH, '9s 9w'), VESPER, '9c 9s 9p 4c 4s')
  const state = useTarot(before, 'plagued-death', ME)
  expect([totals(state, ME), totals(state, ASH), totals(state, VESPER)]).toEqual([[], [0], [16]]) // 8 for the 4s, and 8 because it stays a Full House
  expect([mine(state).handsLeft - mine(before).handsLeft, named(state.players[ASH].discards), missing(state)]).toEqual([1, 'swords-9 wands-9', null])
})

describe('Plagued Fool', () => {
  const placed = () => choose(useTarot(table(myTurn(), ASH, 'Kc Kp'), 'plagued-fool', ASH), 'cups-K')
  it('takes the place of a card and its points', () => {
    expect([totals(placed(), ASH), named(placed().players[ASH].discards), missing(placed())]).toEqual([[13], 'cups-K', null])
  })
  it('goes back to whoever played it once its owner puts the same rank there', () => {
    let state = hold({ ...placed(), turn: ASH }, ASH, 'Kw 2p')
    const use = { type: 'power', seat: ASH, tarot: 'plagued-fool', on: { seat: ASH, hand: 0, card: 0 } } as const
    expect(refusal(state, { ...use, cards: ['pentagrams-2'] })).toMatch(/cannot/)
    state = act(state, { ...use, cards: ['wands-K'] })
    expect([totals(state, ASH), mine(state).tarots, state.players[ASH].played[0].tarots, missing(state)]).toEqual([[26], ['plagued-fool'], [], null])
  })
  it('leaves an empty place when Strength throws it off', () => {
    const state = useTarot(placed(), 'strength', ASH)
    expect([totals(state, ASH), named(state.players[ASH].played[0].cards.map(({ card }) => card))]).toEqual([[15], 'pentagrams-K'])
    expect(missing(backToMe(state))).toBeNull()
  })
})
