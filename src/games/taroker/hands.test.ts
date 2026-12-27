import { describe, expect, it } from 'vitest'
import { everyPlayingCard, isJoker, RANKS, SUITS, type PlayingCard, type Rank, type Suit } from '../../engine/cards'
import { randomBelow, shuffle } from '../../engine/random'
import { handsFrom, HANDS, legalHands, rankPoints, scoreHand, sortCards } from './hands'

const SUIT: Record<string, Suit> = { p: 'pentagrams', c: 'cups', s: 'swords', w: 'wands' }
/** "Qs 9c *" is the Queen of Swords, the 9 of Cups and a Joker. */
const cards = (text: string): PlayingCard[] => {
  let jokers = 0
  return text.split(' ').map((word) =>
    word === '*' ? { joker: ++jokers as 1 | 2 } : { rank: word.slice(0, -1) as Rank, suit: SUIT[word.slice(-1)] },
  )
}
const summary = (text: string) => {
  const score = scoreHand(cards(text))
  return score && [score.name, score.total]
}
const became = (text: string) => scoreHand(cards(text))!.cards.flatMap((card) => (card.as ? [card.as] : []))

describe('hands without Jokers', () => {
  it.each([
    ['10p Jp Qp Kp Ap', 'Royal Flush', 82],
    ['5c 6c 7c 8c 9c', 'Straight Flush', 50],
    ['Ac 2c 3c 4c 5c', 'Straight Flush', 40],
    ['9p 9c 9s 9w', 'Four of a Kind', 46],
    ['Ap Ac As 5p 5c', 'Full House', 51],
    ['Kc Jc 8c 5c 2c', 'Flush', 44],
    ['5c 6p 7c 8c 9c', 'Straight', 35],
    ['7p 7c 7s', 'Three of a Kind', 21],
    ['Kp Kc 3s 3w', 'Two Pair', 32],
    ['4p 4c', 'Pair', 8],
    ['As', 'High Card', 11],
  ])('%s is a %s worth %i', (text, name, total) => expect(summary(text)).toEqual([name, total]))

  it('explain their score card by card', () => {
    const score = scoreHand(cards('5p Ap 5c As Ac'))!
    expect(score.cards.map((card) => card.points)).toEqual([11, 11, 11, 5, 5])
    expect([score.cardTotal, score.bonus, score.total]).toEqual([43, 8, 51])
  })
})

describe('straights', () => {
  it('let an Ace go before a 2 or after a King, worth 11 both times', () => {
    expect(summary('Ap 2c 3s 4w 5p')).toEqual(['Straight', 25])
    expect(summary('10p Jc Qs Kw Ap')).toEqual(['Straight', 57])
  })
  it('do not wrap around', () => {
    expect(summary('Qp Kc As 2w 3p')).toBeNull()
    expect(summary('Kp Ac 2s 3w 4p')).toBeNull()
    expect(summary('Jp Qc Ks Aw *')).toEqual(['Straight', 57]) // the Joker is a 10, not a 2
    expect(summary('Kp Ac 2s 3w *')).toBeNull()
  })
})

describe('exact card counts', () => {
  it.each([
    ['a pair with a spare card', 'Qp Qc 4s'],
    ['two pair with a spare card', 'Qp Qc 4s 4p 9w'],
    ['three of a kind with a spare card', 'Qp Qc Qs 4p'],
    ['four of a kind with a spare card', 'Qp Qc Qs Qw 4p'],
    ['four of a kind plus a Joker', 'Qp Qc Qs Qw *'],
    ['two different cards', 'Qp 4c'],
    ['four cards of one suit', 'Qp 4p 7p 9p'],
    ['four in a row', '4p 5c 6s 7w'],
    ['six cards', '4p 5p 6p 7p 8p 9p'],
  ])('%s is not a hand', (_, text) => expect(summary(text)).toBeNull())

  it('nothing at all is not a hand', () => expect(scoreHand([])).toBeNull())
})

describe('Jokers', () => {
  it('take the rank that scores most', () => {
    expect(summary('Qs Qc 9c 9w *')).toEqual(['Full House', 62])
    expect(became('Qs Qc 9c 9w *')).toEqual([{ rank: 'Q' }])
    expect(summary('5p 6c 7s 8w *')).toEqual(['Straight', 35])
    expect(became('5p 6c 7s 8w *')).toEqual([{ rank: '9' }])
    expect(became('2p 3c 4s 5w *')).toEqual([{ rank: 'A' }]) // an Ace is worth 11, a 6 is worth 6
  })
  it('take a suit too in a straight flush', () => {
    expect(summary('10p Jp Qp Ap *')).toEqual(['Royal Flush', 82])
    expect(became('10p Jp Qp Ap *')).toEqual([{ rank: 'K', suit: 'pentagrams' }])
    expect(summary('5c 6c * 8c 9c')).toEqual(['Straight Flush', 50])
  })
  it('score 10 when no rank is implied', () => {
    expect(summary('Kc Jc 8c 2c *')).toEqual(['Flush', 13 + 11 + 8 + 2 + 10 + 5])
    expect(became('Kc Jc 8c 2c *')).toEqual([{ suit: 'cups' }])
    expect(summary('*')).toEqual(['High Card', 10])
    expect(summary('* *')).toEqual(['Pair', 20])
    expect(became('* *')).toEqual([{}, {}])
  })
  it('score 10 each as a pair inside a full house', () => {
    expect(summary('Qp Qc Qs * *')).toEqual(['Full House', 64])
  })
  it('make the hand that scores most, even when it sounds weaker', () => {
    expect(summary('7p 7c * *')).toEqual(['Four of a Kind', 38])
    expect(summary('2p 2c * *')).toEqual(['Two Pair', 24]) // four 2s would be 18
  })
  it('fill in for any missing card', () => {
    expect(summary('Kp *')).toEqual(['Pair', 26])
    expect(summary('Kp * *')).toEqual(['Three of a Kind', 39])
    expect(summary('Kp 4c 4s *')).toEqual(['Two Pair', 34])
    expect(summary('Kp 4c * *')).toEqual(['Two Pair', 34])
    expect(summary('Kp Kc 4s * *')).toEqual(['Full House', 39 + 8 + 8])
  })
})

describe('every hand the same cards can make', () => {
  const choices = (text: string) => handsFrom(cards(text)).map((hand) => [hand.name, hand.total])

  it('is listed best first', () => {
    expect(choices('2p 2c * *')).toEqual([['Two Pair', 24], ['Four of a Kind', 18]])
    expect(choices('7p 7c * *')).toEqual([['Four of a Kind', 38], ['Two Pair', 34]])
    expect(choices('10p Jp Qp Kp *')).toEqual([['Royal Flush', 82], ['Straight Flush', 70], ['Flush', 61], ['Straight', 57]])
    expect(choices('5c 6c 7c 9c *')).toEqual([['Straight Flush', 50], ['Flush', 42], ['Straight', 35]])
  })
  it('has each kind of hand once, with the Joker at its best', () => {
    expect(choices('2p 3c 4s 5w *')).toEqual([['Straight', 25]]) // an Ace, not a 6
  })
  it('comes with its own breakdown', () => {
    const [pairs, four] = handsFrom(cards('2p 2c * *'))
    expect(pairs.cards.map((card) => card.points)).toEqual([2, 2, 10, 10])
    expect(four.cards.map((card) => card.points)).toEqual([2, 2, 2, 2])
    expect(four.bonus).toBe(10)
  })
  it('is only one without a Joker', () => {
    for (const text of ['Kp Kc 3s 3w', '5c 6c 7c 8c 9c', 'Ap Ac As 5p 5c', '9p 9c 9s 9w']) expect(choices(text)).toHaveLength(1)
    expect(choices('Qp 4c')).toEqual([])
  })
})

/** A slow second opinion: tries all 52 cards for every Joker and applies the rules in the plainest way possible. */
function bruteForce(hand: PlayingCard[]): Record<string, number> {
  const all = everyPlayingCard().filter((card) => !isJoker(card)) as { suit: Suit; rank: Rank }[]
  const real = hand.filter((card) => !isJoker(card)) as { suit: Suit; rank: Rank }[]
  const jokers = hand.length - real.length
  const choices = jokers === 0 ? [[]] : jokers === 1 ? all.map((a) => [a]) : all.flatMap((a) => all.map((b) => [a, b]))
  const best: Record<string, number> = {}
  for (const stand of choices) {
    const full = [...real, ...stand]
    const counts = RANKS.map((rank) => full.filter((card) => card.rank === rank).length).filter(Boolean).sort().reverse().join('')
    const flush = full.length === 5 && full.every((card) => card.suit === full[0].suit)
    const places = full.map((card) => RANKS.indexOf(card.rank)).sort((a, b) => a - b).join()
    const run = places === '0,9,10,11,12' || (counts === '11111' && Math.max(...full.map((c) => RANKS.indexOf(c.rank))) - Math.min(...full.map((c) => RANKS.indexOf(c.rank))) === 4)
    const ranked = full.reduce((sum, card) => sum + rankPoints(card.rank), 0)
    const reals = real.reduce((sum, card) => sum + rankPoints(card.rank), 0)
    const loose = reals + jokers * 10
    // Two Jokers that pair up on a rank no real card has are "a pair of Jokers".
    const jokerPair = jokers === 2 && stand[0].rank === stand[1].rank && !real.some((card) => card.rank === stand[0].rank)
    const matched = jokerPair || full.length === 1 ? loose : ranked
    const royal = places === '0,9,10,11,12'
    const make = (name: string, total: number) => void (best[name] = Math.max(best[name] ?? 0, total))
    if (flush && run) make(royal ? 'royal-flush' : 'straight-flush', ranked + (royal ? 25 : 15))
    // Real cards that already make a straight flush are not offered as a plain flush.
    if (flush && !(run && jokers === 0)) make('flush', loose + 5)
    if (run && !flush) make('straight', ranked)
    if (counts === '4') make('four-of-a-kind', ranked + 10)
    if (counts === '32') make('full-house', matched + 8)
    if (counts === '3') make('three-of-a-kind', matched)
    if (counts === '22') make('two-pair', matched)
    if (counts === '2') make('pair', matched)
    if (counts === '1') make('high-card', matched)
  }
  return best
}

describe('checked against trying every card for every Joker', () => {
  it.each([[0, 3000], [1, 1500], [2, 250]])('with %i Jokers, over %i random picks', (jokers, picks) => {
    const real = everyPlayingCard().filter((card) => !isJoker(card)) as { suit: Suit; rank: Rank }[]
    const wild = everyPlayingCard().filter(isJoker).slice(0, jokers)
    let seed = 2026 + jokers
    let legal = 0
    for (let i = 0; i < picks; i++) {
      let size: number, start: number, pool: PlayingCard[]
      ;[size, seed] = randomBelow(6 - jokers, seed)
      ;[start, seed] = randomBelow(9, seed)
      // Draw from few ranks or few suits, so that real hands turn up often.
      const near = real.filter((card) => (i % 2 ? RANKS.indexOf(card.rank) - start < 3 && RANKS.indexOf(card.rank) >= start : card.suit === SUITS[i % 4] && Math.abs(RANKS.indexOf(card.rank) - start) < 5))
      ;[pool, seed] = shuffle(near, seed)
      const hand = [...pool.slice(0, size), ...wild]
      if (hand.length === 0) continue
      const found = handsFrom(hand)
      expect(Object.fromEntries(found.map(({ hand, total }) => [hand, total])), JSON.stringify(hand)).toEqual(bruteForce(hand))
      if (found.length > 0) legal++
    }
    expect(legal).toBeGreaterThan(picks / 20)
  })
})

describe('finding hands', () => {
  it('lists only legal hands, best first', () => {
    const found = legalHands(cards('Ap Qs Qc * 9c 9w 5p'))
    expect([found[0].name, found[0].total]).toEqual(['Full House', 62])
    for (const [i, hand] of found.entries()) {
      expect(scoreHand(hand.cards.map((card) => card.card))!.total).toBe(hand.total)
      expect(HANDS.find(({ id }) => id === hand.hand)!.cards).toBe(hand.cards.length)
      if (i > 0) expect(hand.total).toBeLessThanOrEqual(found[i - 1].total)
    }
  })
  it('always finds something, because any card is a High Card', () => {
    for (const card of everyPlayingCard()) expect(legalHands([card])).toHaveLength(1)
  })
})

describe('sorting', () => {
  it('by rank or by suit, high to low, Jokers first, without losing cards', () => {
    const hand = cards('5p Qs 9c * Qc 9w Ap')
    const names = (by: 'rank' | 'suit') => sortCards(hand, by).map((card) => (isJoker(card) ? '*' : card.rank + card.suit[0])).join(' ')
    expect(names('rank')).toBe('* Ap Qc Qs 9c 9w 5p')
    expect(names('suit')).toBe('* Ap 5p Qc 9c Qs 9w')
  })
})
