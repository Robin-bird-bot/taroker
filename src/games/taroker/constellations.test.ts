import { describe, expect, it } from 'vitest'
import data from '../../data/constellations.json'
import { CONSTELLATION_IDS, type ConstellationId } from './constellations'
import { discardAction, playAction, taroker } from './rules'
import { handsFrom, scoreHand } from './scoring'
import { act, cards, hold, refusal, start, table, totals } from './testing'

const worth = (sky: ConstellationId, text: string) => scoreHand(cards(text), sky)!.total

it('has an effect for each of the 25 cards, and no others', () => {
  expect([...CONSTELLATION_IDS].sort()).toEqual(data.map(({ id }) => id).sort())
})

describe('what each does to a score', () => {
  it.each([
    // Below 0 stops at 0, so the 2 only loses 2 and the 8 nothing.
    ['ursa-major', '7p 7c', 10],
    ['ursa-major', '2p 2c', 0],
    ['ursa-major', '8p 8c', 16],
    ['ursa-minor', 'Kp Kc 3s 3w', 22],
    ['ursa-minor', 'Ap', 11],
    ['orion', 'Jp Jc Js', 51],
    ['orion', 'Ap Ac', 34],
    ['orion', 'Kp', 13],
    ['canis-major', 'Kc Jc 8c 5c 2c', 48],
    ['canis-major', '5c 6c 7c 8c 9c', 54],
    ['canis-major', '10p Jp Qp Kp Ap', 86],
    ['canis-major', '9p 9c', 18],
    ['cassiopeia', 'Qp Qc', 40],
    ['cassiopeia', 'Kp', 13],
    ['andromeda', 'Kp Kc', 0],
    ['andromeda', 'Kp Kc 3s 3w', 32], // a number card in the hand keeps the face cards' value
    ['andromeda', 'Kp Kc Ks Ap Ac', 30], // an Ace is not a number card: 0 + 22 + 8
    ['andromeda', '10p Jc Qs Kw Ap', 57],
    ['pegasus', 'Ap Ac As 5p 5c', 63],
    ['hydrus', '5c 6p 7c 8c 9c', 45],
    ['hydrus', '5c 6c 7c 8c 9c', 60],
    ['hydrus', '10p Jp Qp Kp Ap', 92],
    ['hydrus', 'Kc Jc 8c 5c 2c', 44],
    ['monoceros', 'Kp', 33],
    ['monoceros', 'Kp Kc', 26],
    ['aries', 'Kp Kc', 22],
    ['aries', '3p', 0],
    ['pisces', '4p 4c', 18],
    ['pisces', 'Kp Kc 3s 3w', 42],
    ['pisces', '4p 4c 4s', 12],
    ['aquarius', '2p 2c', 14],
    ['aquarius', '4p 4c 4s', 27],
    ['aquarius', '5p 5c', 10],
    ['capricornus', 'Kc Kp', 30],
    ['sagittarius', 'Ks Kp', 30],
    ['scorpius', 'Kw Kp', 30],
    ['virgo', 'Kc Kp', 30],
    ['libra', 'Kw Kp', 22],
    ['leo', 'Kc Kp', 46],
    ['cancer', 'Kc Kp', 22],
    ['gemini', 'Ks Kp', 22],
  ] as [ConstellationId, string, number][])('%s: %s scores %i', (sky, text, total) => expect(worth(sky, text)).toBe(total))

  it.each(['centaurus', 'lyra', 'bootes', 'crux', 'taurus'] as ConstellationId[])('%s leaves a hand that is not the last alone', (sky) => {
    expect(worth(sky, 'Kp Kc 3s 3w')).toBe(32)
  })
  it('lists what it did as one step with its name', () => {
    const { steps } = scoreHand(cards('Kp Kc 3s 3w'), 'capricornus')!
    expect(steps.at(-1)).toEqual({ type: 'effect', by: { kind: 'constellation', id: 'capricornus' }, cards: [0, 4, 0, 0], hand: 0 })
  })
  it('only says what was really taken', () => {
    expect(scoreHand(cards('3p 3c'), 'aries')!.steps.at(-1)).toMatchObject({ cards: [-3, 0] })
  })
  it('is not listed when it changed nothing', () => expect(scoreHand(cards('Kp Kc'), 'libra')!.steps).toHaveLength(2))
})

describe('Jokers count as the card they stand for', () => {
  it.each([
    ['cassiopeia', 'Qp *', 40],
    ['leo', 'Kc *', 46],
    ['sagittarius', 'Ks Js 8s 5s *', 10 + 13 + 11 + 8 + 5 + 5 + 20], // it is a Sword in a Swords flush
    ['sagittarius', 'Ks *', 30], // beside a King it is a King, but of no suit
    ['ursa-minor', '*', 10], // alone it has no rank
    ['andromeda', 'Kp Kc 9s *', 26 + 18], // the 9 and its Joker are number cards
    ['monoceros', '*', 30],
  ] as [ConstellationId, string, number][])('%s: %s scores %i', (sky, text, total) => expect(worth(sky, text)).toBe(total))

  it('and become whatever scores most under it', () => {
    // Two Pair or Four of a Kind: Pisces makes the pairs worth more, without it they already are.
    expect(handsFrom(cards('Kc Kp * *'), 'pisces')[0]).toMatchObject({ hand: 'four-of-a-kind', total: 62 })
    // 9 10 J Q *: a King would lose 5 under Ursa Minor, so the Joker is an 8, also worth 8.
    expect(handsFrom(cards('9c 10p Js Qw *'), 'ursa-minor')[0]).toMatchObject({ total: 40 })
    // Cassiopeia: with 10 J K A only a Queen fits, and she is worth 20.
    expect(handsFrom(cards('10c Jp Ks Aw *'), 'cassiopeia')[0]).toMatchObject({ total: 65 })
  })
})

describe('what each does to a round', () => {
  it('Centaurus gives a fourth play turn', () => {
    const state = start(2, 5, 'centaurus')
    expect(state.players.map(({ handsLeft }) => handsLeft)).toEqual([4, 4])
    expect(taroker.viewFor(state, 0).handsPerRound).toBe(4)
  })
  it('Lyra makes everyone hold 9 cards, at the start and after every turn', () => {
    let state = start(3, 5, 'lyra')
    expect(state.players.map(({ hand }) => hand.length)).toEqual([9, 9, 9])
    const { turn } = state
    state = act(state, discardAction(turn, state.players[turn].hand.slice(0, 5)))
    expect(state.players[turn].hand).toHaveLength(9)
  })
  it('Boötes gives everyone one more Tarot at the start', () => {
    expect(start(3, 5, 'bootes').players.map(({ tarots }) => tarots.length)).toEqual([4, 4, 4])
    expect(start(3, 5).players.map(({ tarots }) => tarots.length)).toEqual([3, 3, 3])
  })
  it('Crux stops every Tarot, for everyone, all round', () => {
    let state = start(2, 5, 'crux')
    for (let i = 0; i < 2; i++) {
      const seat = state.turn
      state = table(hold(state, seat, 'Ks 4c 5p', ['fool', 'star', 'moon', 'hanged-man']), seat, '9c 9w')
      const on = { seat, hand: 0 }
      for (const move of [{ tarot: 'fool' }, { tarot: 'star', on }, { tarot: 'moon', on }, { tarot: 'hanged-man', at: 1 - seat }] as const) {
        expect(refusal(state, { type: 'tarot', seat, ...move })).toMatch(/No Tarots/)
      }
      expect(refusal(state, playAction(seat, cards('Ks'), undefined, ['star']))).toMatch(/No Tarots/)
      state = act(state, playAction(seat, cards('Ks')))
    }
  })
  it('Taurus gives +2 a card to the last hand, whichever number that is', () => {
    let state = start(2, 5, 'taurus')
    state = table(table(state, 0, 'Kp Kc'), 0, '9p 9c')
    expect(totals(state, 0)).toEqual([26, 18])
    state = table(state, 0, '4p 4c 4s')
    expect(totals(state, 0)).toEqual([26, 18, 18])
  })
  it('Taurus counts in a tiebreak, where the only hand is also the last', () => {
    const state = { ...start(2, 5, 'taurus') }
    const one = { ...state, players: state.players.map((player) => ({ ...player, handsLeft: 1 })) }
    expect(totals(table(one, 0, 'Kp Kc'), 0)).toEqual([30])
  })
})

describe('the deck', () => {
  const finish = (state: ReturnType<typeof start>, best: number) => {
    const ranks = ['5', '7', '8'].map((rank, seat) => (seat === best ? 'K' : rank))
    while (state.phase === 'playing') {
      const seat = state.turn
      const text = `${ranks[seat]}${'pcs'[state.players[seat].played.length]}`
      state = act(hold(state, seat, text), playAction(seat, cards(text)))
    }
    return state
  }
  it('reveals a new one each round, and the winner keeps it', () => {
    let state = start(3)
    state = { ...state, constellationDeck: ['leo', 'taurus'] }
    state = finish(state, 1)
    expect(state.players.map(({ constellations }) => constellations)).toEqual([[], ['canis-major'], []])
    state = act(state, { type: 'nextRound' })
    expect(state.constellation).toBe('leo')
    expect(state.log.at(-1)).toEqual({ type: 'round', round: 4, constellation: 'leo' })
  })
  it('is shuffled again when it runs out, without the ones that were won', () => {
    let state = finish({ ...start(3), constellationDeck: [] }, 1)
    state = act(state, { type: 'nextRound' })
    expect(state.constellationDeck).toHaveLength(23)
    expect([state.constellation, ...state.constellationDeck]).not.toContain('canis-major')
  })
  it('goes through all 25 before one comes back', () => {
    const state = start(2)
    const fresh = taroker.applyAction({ ...state, phase: 'roundEnd', constellationDeck: [] }, { type: 'nextRound' })
    expect(fresh.ok && new Set([fresh.state.constellation, ...fresh.state.constellationDeck]).size).toBe(25)
  })
})
