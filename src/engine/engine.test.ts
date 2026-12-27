import { describe, expect, it } from 'vitest'
import { cardId, everyPlayingCard } from './cards'
import { drawTo, takeCards } from './piles'
import { randomBelow, shuffle } from './random'
import { firstAble, leftOf } from './turns'

const deck = everyPlayingCard()

describe('random numbers', () => {
  it('give the same shuffle for the same seed, and a different one after it', () => {
    const [first, next] = shuffle(deck, 7)
    expect(shuffle(deck, 7)[0]).toEqual(first)
    expect(shuffle(deck, next)[0]).not.toEqual(first)
  })
  it('never lose or repeat a card', () => {
    expect(shuffle(deck, 99)[0].map(cardId).sort()).toEqual(deck.map(cardId).sort())
  })
  it('are spread evenly', () => {
    const counts = [0, 0, 0, 0]
    let seed = 1
    for (let i = 0; i < 40000; i++) {
      let value: number
      ;[value, seed] = randomBelow(4, seed)
      counts[value]++
    }
    for (const count of counts) expect(Math.abs(count - 10000)).toBeLessThan(400)
  })
})

describe('piles', () => {
  it('draw up to a hand size, from the top', () => {
    const { hand, pile } = drawTo(7, deck.slice(0, 5), deck.slice(5))
    expect(hand).toEqual(deck.slice(0, 7))
    expect(pile).toHaveLength(47)
  })
  it('stop when the pile runs out, and never take cards away', () => {
    expect(drawTo(7, [], deck.slice(0, 3)).hand).toHaveLength(3)
    expect(drawTo(7, deck.slice(0, 9), deck.slice(9)).hand).toHaveLength(9)
  })
  it('only give up cards that are there', () => {
    const hand = deck.slice(0, 3)
    expect(takeCards(hand, [cardId(hand[1])], cardId)).toEqual({ taken: [hand[1]], rest: [hand[0], hand[2]] })
    expect(takeCards(hand, ['wands-K'], cardId)).toBeNull()
    expect(takeCards(hand, [cardId(hand[0]), cardId(hand[0])], cardId)).toBeNull()
  })
})

describe('turns', () => {
  it('pass to the left, skipping anyone who cannot act', () => {
    expect(leftOf(3, 4)).toBe(0)
    expect(firstAble(1, 4, (seat) => seat !== 1 && seat !== 2)).toBe(3)
    expect(firstAble(3, 4, (seat) => seat === 1)).toBe(1)
    expect(firstAble(0, 4, () => false)).toBeNull()
  })
})
