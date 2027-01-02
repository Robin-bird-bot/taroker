import { describe, expect, it } from 'vitest'
import { isJoker, SUITS } from '../../../engine/cards'
import { isBlind, keyOf, nameOf, type TableCard } from '../cards'
import { handsFrom, score, stepPoints } from '../scoring'
import type { Burden, TarokerState } from '../state'
import { act, backToMe, burden, cards, choose, give, hold, marked, missing, newRound, refusal, start, table, totals, withRituals } from '../testing'
import { discardAction, playAction, taroker } from '../rules'
import { THEMES, type Theme } from '../themes'
import { goOn } from '../tasks'
import { burdenOf, chanceOf, drainOf, feast, goBlind, openEyes, spreadOf, strikeAll } from '.'
import { cure, owe, receive } from './stacks'

const HAND = 'Ks 9c 9s 4p 2w 7w Jc'
const [PROTECTION, STONEWALL, SHAPESHIFT, MONSTERS, SHADOWS, DIMENSIONS, CHOICE] = [70, 80, 78, 244, 65, 243, 67]
const held = (state: TarokerState, seat = 0) => state.players[seat].hand
const text = (list: readonly TableCard[]) => list.map((card) => (isJoker(card) ? '*' : `${card.rank}${card.suit[0]}`)).join(' ')
/** Player 0 with these cards and Burdens, at the start of their turn. `n` makes it come out differently. */
const ready = (hand: TableCard[], burdens: Burden[], n = 1, state = start(2)): TarokerState => burden({ ...give({ ...state, dealer: 0, turn: 0 }, 0, hand), seed: n * 7919 }, 0, ...burdens)
const struck = (hand: TableCard[], burdens: Burden[], n = 1, state?: TarokerState) => strikeAll(ready(hand, burdens, n, state), 0)
const RUNS = Array.from({ length: 700 }, (_, n) => n)
/** How often something is true of a card, over many tries. */
const share = (all: TableCard[][], is: (card: TableCard) => boolean) => all.flat().filter(is).length / all.flat().length

describe('the odds', () => {
  const TABLE: [Theme, keyof NonNullable<TableCard['marks']>, number[]][] = [
    ['fiery', 'fire', [18, 42, 65, 65]],
    ['plagued', 'infected', [8, 19, 29, 29]],
    ['hexed', 'cursed', [20, 48, 60, 60]],
  ]
  it.each(TABLE)('%s strikes each card as often as the table says, at 1, 3, 5 and 7 stacks', (id, sign, percent) => {
    for (const [i, stacks] of [1, 3, 5, 7].entries()) {
      expect(chanceOf(id, stacks) * 100).toBeCloseTo(percent[i], 8)
      const hands = RUNS.map((n) => held(struck(cards(HAND), [{ id, stacks }], n)))
      expect(Math.abs(share(hands, ({ marks }) => marks?.[sign] !== undefined) * 100 - percent[i])).toBeLessThan(3)
    }
  })
  it('Blind strikes while cards are drawn, as often as the table says', () => {
    for (const [stacks, percent] of [[1, 8], [2, 12], [3, 16], [4, 20], [5, 24], [7, 24]]) {
      // One card at a time, so that the limit does not get in the way.
      const hands = Array.from({ length: 2000 }, (_, n) => held(goBlind(ready(cards('9c'), [{ id: 'celestial', stacks }], n + 1), 0, () => true, true)))
      expect(Math.abs(share(hands, isBlind) * 100 - percent)).toBeLessThan(3)
    }
  })
  it('Blind never takes more than one card with 1 or 2 stacks, and never more than two with more', () => {
    for (const [stacks, most] of [[1, 1], [2, 1], [3, 2], [5, 2], [7, 2]]) {
      const counts = RUNS.map((n) => held(goBlind(ready(cards(HAND), [{ id: 'celestial', stacks }], n), 0, () => true, true)).filter(isBlind).length)
      expect(Math.max(...counts)).toBe(most)
    }
    // A card that is blind already counts too, and whichever could not be taken stays as it was.
    const blind = cards(HAND).map((card, i) => (i < 2 ? { ...card, marks: { blind: 500 + i } } : card))
    for (const n of RUNS.slice(0, 60)) expect(held(goBlind(ready(blind, [{ id: 'celestial', stacks: 5 }], n), 0, () => true, true))).toEqual(blind)
  })
  it('spreads and drains by the table too', () => {
    expect([1, 2, 3, 4, 5, 7].map((stacks) => spreadOf({ id: 'plagued', stacks }))).toEqual([0.25, 0.3, 0.35, 0.4, 0.45, 0.45])
    expect([1, 3, 5, 7].map((stacks) => drainOf({ id: 'corrupted', stacks }))).toEqual([1, 3, 5, 5])
    expect(spreadOf(undefined)).toBe(0.25)
  })
  it('gives the same result for the same seed', () => {
    const all = THEMES.map((id): Burden => ({ id, stacks: 3, ...(id === 'corrupted' && { suit: 'cups' }) }))
    expect(struck(cards(HAND), all, 5)).toEqual(struck(cards(HAND), all, 5))
  })
})

describe('Burned', () => {
  const burned: Burden = { id: 'fiery', stacks: 1 }
  it('burns up what was left on fire, and it is worth nothing from then on', () => {
    const state = struck(marked('9c 9s 4p', { '9c': { fire: true } }), [])
    expect(held(state)[0].marks).toEqual({ burnt: true })
    expect(handsFrom(held(state).slice(0, 2))[0].total).toBe(9)
  })
  it('gives +2 to a card that is played while it burns, and it stays like that', () => {
    const fire = marked('9c 9s', { '9c': { fire: true } })
    let state = act(ready([...fire, ...cards('4p')], [burned]), playAction(0, fire))
    expect(totals(state, 0)).toEqual([20])
    state = strikeAll(state, 0)
    expect(totals(state, 0)).toEqual([20])
  })
  it('never sets fire to what has burned up', () => {
    const ash = marked('9c 9s', { '9c': { burnt: true }, '9s': { burnt: true } })
    expect(RUNS.slice(0, 50).flatMap((n) => held(struck(ash, [{ id: 'fiery', stacks: 5 }], n))).every(({ marks }) => marks?.burnt && !marks.fire)).toBe(true)
  })
  it('leaves nothing for a Tarot to build on: burnt stays 0', () => {
    const [hand] = handsFrom(marked('9c 9s', { '9c': { burnt: true } }))
    const made = score(hand, { tarots: [{ tarot: 'strength' }] })
    expect([made.total, made.steps.reduce((sum, step) => sum + stepPoints(step), 0)]).toEqual([11, 11])
  })
})

describe('Infected', () => {
  it('takes one more every turn, in the hand and on the table, and scores there go down', () => {
    let state = table(start(2), 0, '9c 9s')
    state = { ...state, players: state.players.map((player, seat) => (seat === 0 ? { ...player, played: [{ ...player.played[0], cards: player.played[0].cards.map((each) => ({ ...each, card: { ...each.card, marks: { infected: 2 } } })) }] } : player)) }
    expect(totals(state, 0)).toEqual([14])
    const next = strikeAll(give(state, 0, marked('4p', { '4p': { infected: 1 } })), 0)
    expect(held(next)[0].marks).toEqual({ infected: 2 })
    expect(totals(next, 0)).toEqual([12])
  })
  it('spreads to the cards beside it, and only to those', () => {
    const hands = RUNS.map((n) => held(struck(marked('Ks 9c 4p 2w 7w', { '4p': { infected: 1 } }), [], n)))
    expect(hands.every((hand) => hand[2].marks?.infected === 2 && !hand[0].marks && !hand[4].marks)).toBe(true)
    // Without the Burden itself, as with one stack.
    expect(Math.abs(share(hands.map((hand) => [hand[1], hand[3]]), ({ marks }) => marks !== undefined) - 0.25)).toBeLessThan(0.04)
  })
  it('gives a card between two sick ones two chances to catch it', () => {
    const hands = RUNS.map((n) => held(struck(marked('4p 9c 2w', { '4p': { infected: 1 }, '2w': { infected: 1 } }), [], n)))
    expect(Math.abs(share(hands.map((hand) => [hand[1]]), ({ marks }) => marks !== undefined) - 0.4375)).toBeLessThan(0.05)
  })
  it('never takes a card below 0', () => {
    const [hand] = handsFrom(marked('4p 4w', { '4p': { infected: 9 } }))
    expect(hand.total).toBe(4)
    expect(hand.steps.reduce((sum, step) => sum + stepPoints(step), 0)).toBe(4)
  })
})

describe('Sanguine', () => {
  const thirst = (stacks: number): Burden => ({ id: 'corrupted', stacks, suit: 'cups' })
  it('takes from cards of other suits beside it, by the order of the hand, and gives nothing', () => {
    //                       The King loses 3 to the 9 and the 2 loses 3 to the 7. The two Cups do nothing to each other.
    const state = struck(cards('Ks 9c 7c 2w 4p'), [thirst(3)])
    expect(held(state).map(({ marks }) => marks)).toEqual([{ bled: 3 }, undefined, undefined, { bled: 3 }, undefined])
  })
  it('takes from a Joker beside it too', () => expect(held(struck(cards('9c *'), [thirst(2)])).map(({ marks }) => marks)).toEqual([undefined, { bled: 2 }]))
  it.each([[1, 1], [3, 3], [5, 5], [7, 5]])('with %i stacks a card between two of them loses twice %i', (stacks, loss) => {
    expect(held(struck(cards('9c Ks 7c'), [thirst(stacks)]))[1].marks).toEqual({ bled: 2 * loss })
  })
  it('adds up every turn', () => {
    const once = struck(cards('9c Ks'), [thirst(1)])
    expect(held(strikeAll(once, 0))[1].marks).toEqual({ bled: 2 })
  })
  it('makes no card worth more, in the hand or on the table', () => {
    expect(totals(burden(table(start(2), 0, '9c 9s'), 0, thirst(2)), 0)).toEqual([totals(table(start(2), 0, '9c 9s'), 0)[0]])
  })

  /** Plays this hand with the Burden, and lets the other one play too, so that it is the first player's turn again. */
  const played = (text: string, stacks: number, more = '') => {
    const state = act({ ...hold(burden(start(2), 0, thirst(stacks)), 0, `${text} ${more}`), turn: 0 }, playAction(0, cards(text)))
    return state
  }
  const lying = ({ players }: TarokerState) => players[0].played.at(-1)!.cards.map(({ card }) => card.marks)
  const around = (state: TarokerState) => act(state, { type: 'play', seat: 1, cards: [state.players[1].hand[0]].map(keyOf) })
  it('bites once in a played hand, at the start of the next turn of its player, and is docile then', () => {
    const now = played('Ks Kc Kw', 3)
    const before = totals(now, 0)[0]
    expect(lying(now).map((marks) => marks?.bled ?? 0)).toEqual([0, 0, 0])
    const next = around(now)
    expect(next.turn).toBe(0)
    const at = next.players[0].played[0].cards.findIndex(({ card }) => 'suit' in card && card.suit === 'cups')
    expect(lying(next)[at]).toEqual({ thirst: 2 })
    // In the middle it takes from both, at the end from one.
    const taken = at === 1 ? 6 : 3
    expect(before - totals(next, 0)[0]).toBe(taken)
    // Never again.
    expect(feast(next, 0)).toBe(next)
  })
  it('bites in the hands of the last turn when the round is over, before the points are counted', () => {
    const state = played('Ks Kc', 5)
    const last = { ...state, players: state.players.map((player) => ({ ...player, handsLeft: 0 })), turn: 1, todo: [{ do: 'nextTurn' as const, seat: 1 }] }
    const over = goOn(last)
    expect(over.phase).not.toBe('playing')
    expect(totals(state, 0)[0] - totals(over, 0)[0]).toBe(5)
  })
  it('does nothing any more in a played hand once it is cured, and a hand played without it has nothing', () => {
    const state = played('Ks Kc', 4)
    const free = cure(state, 0, 49)
    expect(lying(free)).toContainEqual({ thirst: 2 })
    expect(totals(feast(free, 0), 0)).toEqual(totals(state, 0))
    const plain = act({ ...hold(start(2), 0, 'Ks Kc'), turn: 0 }, playAction(0, cards('Ks Kc')))
    expect(lying(plain)).toEqual([undefined, undefined])
  })
  it('takes nothing from a card on the table that a Relic protects', () => {
    const state = played('Ks Kc', 4)
    const safe = { ...state, players: state.players.map((player, seat) => (seat ? player : { ...player, active: [{ id: 70 as const }] })) }
    expect(totals(feast(safe, 0), 0)).toEqual(totals(safe, 0))
  })
  it('keeps the suit it began with, and picks a new one after it has ended', () => {
    const suits = RUNS.slice(0, 40).map((n) => {
      const first = receive({ ...start(2), seed: n * 7919 }, 0, 'corrupted', 1)
      const { suit } = first.players[0].burdens[0]
      expect(receive(first, 0, 'corrupted', 2).players[0].burdens).toEqual([{ id: 'corrupted', stacks: 3, suit }])
      return suit
    })
    expect(new Set(suits)).toEqual(new Set(SUITS))
  })
})

describe('Cursed', () => {
  it('turns cards into others, never into a Joker or into what they were', () => {
    for (const n of RUNS.slice(0, 60)) {
      const before = cards(`${HAND} *`)
      const after = held(struck(before, [{ id: 'hexed', stacks: 5 }], n))
      after.forEach((card, i) => {
        expect(nameOf(card)).toBe(nameOf(before[i]))
        if (card.marks?.cursed) expect([isJoker(card), text([card]) === text([before[i]])]).toEqual([false, false])
        else expect(card).toEqual(before[i])
      })
    }
  })
  it('costs 1 each time', () => {
    let state = ready(cards('9c'), [{ id: 'hexed', stacks: 5 }], 3)
    for (let turn = 0; turn < 12; turn++) state = strikeAll(state, 0)
    const [card] = held(state)
    expect(card.marks!.cursed).toBeGreaterThan(3)
    const [hand] = handsFrom([card])
    expect(hand.total).toBe(Math.max(0, hand.cards[0].points - card.marks!.cursed!))
  })
  it('gives the card back as it was when the round is over', () => {
    const state = struck(cards(HAND), [{ id: 'hexed', stacks: 5 }])
    expect(held(state).some(({ was }) => was)).toBe(true)
    const next = newRound(burden(state, 0))
    expect(missing(next)).toBeNull()
    expect([...held(next), ...next.players[0].draw].some(({ marks, was }) => marks || was)).toBe(false)
  })
})

describe('Blind', () => {
  const blind: Burden = { id: 'celestial', stacks: 5 }
  /** A hand in which these are blind. */
  const dark = (words: string, ...which: number[]) => cards(words).map((card, i) => (which.includes(i) ? { ...card, marks: { blind: 500 + i } } : card))
  it('is settled at the end of the turn before, also for the cards that are drawn', () => {
    let lifted = 0
    for (const n of RUNS.slice(0, 40)) {
      let state = ready(cards(HAND), [blind], n)
      state = act(state, discardAction(0, held(state).slice(0, 4)))
      expect([held(state).length, missing(state)]).toEqual([7, null])
      if (held(state).slice(3).some(isBlind)) lifted++
    }
    expect(lifted).toBeGreaterThan(20)
  })
  it('is over with the turn, and does not come back after their last one', () => {
    const state = ready(dark(HAND, 0, 1), [], 1)
    const next = act(state, playAction(0, [held(state)[3]]))
    expect(held(next).some(isBlind)).toBe(false)
    const last = { ...ready(dark(HAND, 0, 1), [blind], 2) }
    const end = act({ ...last, players: last.players.map((player) => ({ ...player, handsLeft: 1 })) }, playAction(0, [held(last)[3]]))
    expect(held(end).some(isBlind)).toBe(false)
  })
  it('lets cards they held trade places, so nobody can tell which is which', () => {
    const orders = new Set(RUNS.flatMap((n) => {
      const hand = held(goBlind(ready(cards('Ks 9c'), [blind], n), 0, () => true, true))
      return hand.every(isBlind) ? [text(hand)] : []
    }))
    expect(orders.size).toBe(2)
  })
  it('shows its player nothing of the card: not in the hand, not in what it is called', () => {
    const state = ready(dark(HAND, 1, 2), [blind])
    const view = taroker.viewFor(state, 0)
    expect(text(view.hand)).toBe('Ks 4p 2w 7w Jc')
    expect(view.blind).toEqual([{ key: 'blind-501', at: 1 }, { key: 'blind-502', at: 2 }])
    expect(view.players[0].cardsInHand).toBe(7)
    // What is under it makes no difference to anything they are sent.
    const other = { ...state, players: state.players.map((player, seat) => (seat === 0 ? { ...player, hand: player.hand.map((card, i) => (i === 1 ? { ...cards('Ap')[0], marks: card.marks } : card)) } : player)) }
    expect(taroker.viewFor(other, 0)).toEqual(view)
  })
  it('makes the hand when they are played, and says so only then', () => {
    const state = ready(dark(HAND, 1, 2), [])
    const next = act(state, { type: 'play', seat: 0, cards: ['blind-501', 'blind-502'] })
    expect(next.players[0].played[0].hand).toBe('pair')
    expect(next.players[0].played[0].cards.every(({ card }) => !card.marks)).toBe(true)
  })
  it('plays the best hand among them when they make none, and discards the rest', () => {
    const state = ready(dark(HAND, 0, 1), [])
    const next = act(state, { type: 'play', seat: 0, cards: ['blind-500', 'blind-501', 'swords-9', 'cups-J'] })
    const [hand] = next.players[0].played
    expect([hand.hand, text(hand.cards.map(({ card }) => card)), text(next.players[0].discards)]).toEqual(['pair', '9c 9s', 'Ks Jc'])
    expect(next.log.at(-1)).toMatchObject({ type: 'play', spare: 2 })
    // Only their player is told which of them were what.
    expect([0, 1].map((seat) => taroker.viewFor(next, seat).log.at(-1))).toMatchObject([{ unseen: { 'swords-K': 'blind-500', 'cups-9': 'blind-501' } }, { spare: 2 }])
    expect(taroker.viewFor(next, 1).log.at(-1)).not.toHaveProperty('unseen')
    expect(missing(next)).toBeNull()
  })
  it('gives nothing away by refusing something', () => {
    const state = ready(dark('Ks 9c 9s 4p 2w 7w Jc', 1, 2), [])
    const pair = { type: 'play' as const, seat: 0, cards: ['blind-501', 'blind-502'] }
    const other = ready(dark('Ks 9c 8s 4p 2w 7w Jc', 1, 2), [])
    const withHermit = [state, other].map((each) => ({ ...each, players: each.players.map((player, seat) => (seat === 0 ? { ...player, tarots: ['hermit' as const] } : player)) }))
    expect(withHermit.map((each) => refusal(each, { ...pair, tarots: ['hermit'] }))).toEqual(Array(2).fill('Nobody can say yet what hand that will be.'))
    expect([state, other].map((each) => refusal(each, { ...pair, as: 'flush' }))).toEqual([null, null])
    expect(refusal(state, { type: 'play', seat: 0, cards: ['blind-501', 'blind-502', 'swords-K', 'pentagrams-4', 'wands-2', 'wands-7'] })).toBe('A hand has 5 cards at most.')
  })
  it('leaves blind cards out when a Tarot asks for a rank, and does not say that they are there', () => {
    let state = ready(dark('Ks 9c 4p', 1), [])
    state = { ...state, players: state.players.map((player, seat) => (seat === 0 ? { ...player, tarots: ['justice' as const] } : player)) }
    state = act(state, { type: 'tarot', seat: 0, tarot: 'justice' })
    expect(taroker.viewFor(state, 0).pending).toMatchObject({ ranks: ['4', 'K'] })
    expect(refusal(state, { type: 'choose', seat: 0, rank: '9' })).toBe('Pick a rank from your hand.')
  })
})

describe('coming and going', () => {
  it('takes one stack after a round, and then the new ones arrive whole', () => {
    let state = burden(start(2), 0, { id: 'fiery', stacks: 1 }, { id: 'plagued', stacks: 3 })
    state = owe(owe(owe(state, 0, 'plagued', 2), 0, 'hexed', 1), 0, 'plagued', 1)
    state = owe(state, 1, 'fiery', 2)
    const next = newRound(state)
    expect(next.players.map(({ burdens }) => burdens)).toEqual([[{ id: 'plagued', stacks: 5 }, { id: 'hexed', stacks: 1 }], [{ id: 'fiery', stacks: 2 }]])
    expect(next.players.every(({ owed }) => owed.length === 0)).toBe(true)
    expect(next.log.flatMap((entry) => (entry.type === 'burden' ? [`${entry.seat} ${entry.burden} ${entry.did} ${entry.stacks ?? ''}`] : []))).toEqual([
      '0 fiery ended 1', '0 plagued faded ', '0 plagued got 3', '0 hexed got 1', '1 fiery got 2',
    ])
  })
  it('counts down 3, 2, 1 and is gone', () => {
    let state = burden(start(2), 0, { id: 'corrupted', stacks: 3, suit: 'wands' })
    const seen = [1, 2, 3].map(() => (state = newRound(state)).players[0].burdens)
    expect(seen).toEqual([[{ id: 'corrupted', stacks: 2, suit: 'wands' }], [{ id: 'corrupted', stacks: 1, suit: 'wands' }], []])
  })
  it('lets a player see again when Blind ends', () => {
    const state = burden(give(start(2), 0, marked('Ks 9c', { Ks: { blind: 9 } })), 0, { id: 'celestial', stacks: 1 })
    const next = cure(state, 0, 40)
    expect([held(next).some(isBlind), next.players[0].burdens]).toEqual([false, []])
  })
})

describe('the order of a hand', () => {
  it('can be changed at any time, also when it is not your turn', () => {
    const state = hold({ ...start(2), turn: 1 }, 0, HAND)
    const order = [...held(state)].reverse().map(keyOf)
    const next = act(state, { type: 'arrange', seat: 0, order })
    expect(held(next).map(keyOf)).toEqual(order)
    expect({ ...next, players: [] }).toEqual({ ...state, players: [] })
  })
  it('has to name every card once', () => {
    const state = hold(start(2), 0, 'Ks 9c')
    for (const order of [['swords-K'], ['swords-K', 'swords-K'], ['swords-K', 'cups-8'], ['swords-K', 'cups-9', 'cups-9']]) {
      expect(refusal(state, { type: 'arrange', seat: 0, order })).toBe('Those are not the cards in your hand.')
    }
  })
})

describe('together with Rituals', () => {
  const ALL: Burden[] = [{ id: 'fiery', stacks: 5 }, { id: 'celestial', stacks: 5 }, { id: 'corrupted', stacks: 5, suit: 'cups' }, { id: 'plagued', stacks: 5 }, { id: 'hexed', stacks: 5 }]
  const bad = marked('9c 9s Ks 4p', { '9c': { burnt: true }, '9s': { infected: 4, bled: 2 }, Ks: { cursed: 3 } })
  it('Relic of Protection stops every loss, and leaves what is gained', () => {
    const state = act(ready([...bad], ALL, 1, withRituals([PROTECTION], { seats: 2 })), playAction(0, bad.slice(0, 2)))
    expect(totals(state, 0)).toEqual([18])
  })
  it('Tome of Stonewall does so for its ranks only', () => {
    const wall = choose(withRituals([STONEWALL], { seats: 2, hand: HAND }), '9', '2', '3', 'A')
    const state = act(ready([...bad], [], 1, wall), playAction(0, bad.slice(0, 2)))
    expect(totals(state, 0)).toEqual([18])
    expect(totals(act(ready([...bad], [], 1, wall), playAction(0, [bad[2]])), 0)).toEqual([10])
  })
  it('keeps Sanguine cards from taking anything from a card that is protected', () => {
    const state = struck(cards('9c Ks'), [ALL[2]], 1, withRituals([PROTECTION], { seats: 2 }))
    expect(held(state)[1].marks).toBeUndefined()
  })
  it('Tome of Shapeshift makes another Joker when the last one is cursed, and it stays worth nothing', () => {
    const base = withRituals([SHAPESHIFT], { seats: 2, hand: 'Ks 9c 4p *' })
    for (const n of RUNS.slice(0, 40)) {
      const state = struck(cards('Ks 9c 4p *'), [ALL[4]], n, base)
      expect(held(state).some(isJoker)).toBe(true)
      expect(missing(state)).toBeNull()
      expect(handsFrom(held(state).filter(isJoker).slice(0, 1), undefined, { works: [{ id: SHAPESHIFT }] })[0].total).toBe(0)
    }
  })
  it('Tome of Shapeshift can change a card its player cannot see, which then stays unseen', () => {
    const base = withRituals([SHAPESHIFT], { seats: 2, hand: 'Ks 9c 4p *' })
    const state = struck(marked('Ks 9c', { Ks: { blind: 7 }, '9c': { blind: 8 } }), [{ id: 'hexed', stacks: 1 }], 1, base)
    const view = taroker.viewFor(state, 0)
    expect([view.hand, view.blind.length]).toEqual([[], 2])
    expect(JSON.stringify(view.blind)).not.toContain('joker')
  })
  it('Tome of Monsters eats a sick card like any other, and a card that is cursed into a 2, 3 or 4', () => {
    const base = withRituals([MONSTERS], { seats: 2, hand: 'Ks 9c 8p' })
    let eaten = 0
    for (const n of RUNS.slice(0, 60)) {
      const state = struck(marked('Ks 9c 8p', { '9c': { infected: 1 } }), ALL, n, base)
      expect(held(state).some((card) => !isJoker(card) && ['2', '3', '4'].includes(card.rank))).toBe(false)
      expect([held(state).length, missing(state)]).toEqual([3, null])
      eaten += state.players[0].gains.reduce((sum, { points }) => sum + points, 0) - base.players[0].gains.reduce((sum, { points }) => sum + points, 0)
    }
    expect(eaten).toBeGreaterThan(5)
  })
  it('Relic of Shadows hides a hand of blind cards from the others, and its player sees what it became', () => {
    const state = ready(marked('Ks 9c 9s 4p', { '9c': { blind: 7 }, '9s': { blind: 8 } }), [], 1, withRituals([SHADOWS], { seats: 2, hand: HAND }))
    const next = act(state, { type: 'play', seat: 0, cards: ['blind-7', 'blind-8'], faceDown: true })
    expect(taroker.viewFor(next, 0).players[0].played[0]).toMatchObject({ hand: 'pair', total: 18 })
    expect(taroker.viewFor(next, 1).players[0].played[0]).toMatchObject({ cards: [], total: 0, size: 2 })
  })
  it('Relic of Choice can throw away a drawn card that nobody has seen, by its number', () => {
    let seen = 0
    for (const n of RUNS.slice(0, 40)) {
      const state = act(ready(cards(HAND), [ALL[1]], n, withRituals([CHOICE], { seats: 2, hand: HAND })), discardAction(0, cards('Ks 9c')))
      const { pending, blind: dark, hand } = taroker.viewFor(state, 0)
      if (pending?.type !== 'pick') throw new Error('nothing was asked')
      expect(pending.options.length).toBe(3)
      expect(pending.options.every((key) => dark.some((each) => each.key === key) || hand.some((card) => keyOf(card) === key))).toBe(true)
      const hidden = pending.options.find((key) => dark.some((each) => each.key === key))
      expect(pending.cards.length).toBe(pending.options.filter((key) => !key.startsWith('blind')).length)
      if (!hidden) continue
      seen++
      expect(missing(choose(state, hidden))).toBeNull()
    }
    expect(seen).toBeGreaterThan(10)
  })
  it('Tome of Dimensions keeps a card as it really is, whatever Burdens did to it', () => {
    for (const marks of [{ fire: true as const }, { burnt: true as const }, { infected: 3 }, { fed: 2, bled: 4 }, { cursed: 2 }]) {
      let state = withRituals([DIMENSIONS], { seats: 2, hand: 'Ks 9c' })
      const card = marks.cursed ? { suit: 'wands' as const, rank: '3' as const, was: 'swords-K', marks } : { ...cards('Ks')[0], marks }
      state = give(state, 0, [card, ...cards('9c')])
      state = backToMe({ ...state, players: state.players.map((player, seat) => ({ ...player, handsLeft: seat === 0 ? 1 : 0 })) })
      state = choose(act(state, playAction(0, cards('9c'))), 'swords-K')
      expect(state.phase).toBe('roundEnd')
      const next = act({ ...state, winners: [0] }, { type: 'nextRound' })
      expect(held(next)[0]).toEqual({ suit: 'swords', rank: 'K' })
      expect(missing(next)).toBeNull()
    }
  })
  it('Tome of Transport and other card powers carry along what was done to a card', () => {
    const TRANSPORT = 241
    let state = withRituals([TRANSPORT], { seats: 2, hand: '9c 8s' })
    state = { ...state, players: state.players.map((player, seat) => (seat === 0 ? { ...player, active: [{ id: TRANSPORT, ranks: ['9' as const] }] } : player)) }
    state = give(table(state, 0, '5w'), 0, marked('9c 8s', { '9c': { infected: 2 } }))
    const next = act(state, { type: 'power', seat: 0, ritual: TRANSPORT, cards: ['cups-9'], on: { seat: 0, hand: 0, card: 0 } })
    expect(totals(next, 0)).toEqual([7])
  })
})

describe('all five at once', () => {
  it('work in the order of the rules, and every step adds up', () => {
    for (const stacks of [1, 3, 5, 7]) {
      for (const n of RUNS.slice(0, 40)) {
        let state = ready(marked(HAND, { Ks: { fire: true }, '4p': { infected: 1 } }), THEMES.map((id) => ({ id, stacks, ...(id === 'corrupted' && { suit: 'cups' as const }) })), n)
        for (let turn = 0; turn < 3; turn++) state = strikeAll(openEyes(goBlind(state, 0, () => true, true), 0), 0)
        // The King was on fire before the first turn, and nothing brings it back.
        expect(held(state).find((card) => nameOf(card) === 'swords-K')!.marks!.burnt).toBe(true)
        for (const card of held(state)) {
          const [hand] = handsFrom([card], state.constellation, { burdens: state.players[0].burdens })
          expect(hand.steps.reduce((sum, step) => sum + stepPoints(step), 0)).toBe(hand.total)
          expect(hand.total).toBeGreaterThanOrEqual(0)
        }
      }
    }
    expect(burdenOf([], 'fiery')).toBeUndefined()
  })
})
