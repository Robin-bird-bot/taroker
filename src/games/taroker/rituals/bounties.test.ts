import { describe, expect, it } from 'vitest'
import { discardAction, playAction, powersNow, taroker } from '../rules'
import { tarotOf, withPlayer, type RitualId, type TarokerState, type TarotId } from '../state'
import { act, backToMe, cards, hold, missing, playNow, refusal, table, withRituals } from '../testing'

const ME = 0
const RIVAL = 1
const mine = (state: TarokerState) => state.players[ME]
const tarotsOf = (state: TarokerState, seat = ME) => state.players[seat].tarots.length
/** How many Tarots you have drawn once `seat` has played this. */
const paid = (ritual: RitualId, text: string, seat = ME) => {
  const state = { ...withPlayer(withRituals([ritual]), ME, () => ({ tarots: [] })), turn: seat }
  return tarotsOf(playNow(state, text))
}

describe('a Bounty for hands', () => {
  it.each([
    [97, 'Kings', 'Kp Kc', 1, 1],
    [97, 'Kings', 'Kp Kc Ks Kw', 1, 1], // more than one King, but once a turn
    [97, 'Kings', 'Kp', 0, 0],
    [98, 'Jokers', 'Qp * *', 2, 2],
    [98, 'Jokers', 'Qp Qc', 0, 0],
    [99, 'Straights', '5c 6p 7c 8c 9w', 1, 1],
    [99, 'Straights', '5c 6c 7c 8c 9c', 1, 1],
    [99, 'Straights', 'Kc Jc 8c 5c 2c', 0, 0],
    [100, 'Flushes', 'Kc Jc 8c 5c 2c', 1, 1],
    [100, 'Flushes', '10p Jp Qp Kp Ap', 1, 1],
    [100, 'Flushes', '5c 6p 7c 8c 9w', 0, 0],
    [101, 'Highcard', 'Ap', 1, 0],
    [101, 'Highcard', 'Ap Ac', 0, 0],
  ] as [RitualId, string, string, number, number][])('%i %s: %s pays you %i, and %i when a rival plays it', (ritual, _, text, own, theirs) => {
    expect([paid(ritual, text), paid(ritual, text, RIVAL)]).toEqual([own, theirs])
  })
  it('97 Kings counts both hands of a turn with Swiftness', () => {
    let state = act(withRituals([97, 63], { hand: 'Kp 9c Kc 2s', tarots: [] }), playAction(ME, cards('Kp')))
    expect(tarotsOf(state)).toBe(0)
    state = act(state, playAction(ME, cards('Kc')))
    expect(tarotsOf(state)).toBe(1)
  })
  it('pays for face-down hands right away', () => {
    const state = playNow(withRituals([98, 65]), 'Qp *', undefined, [], true)
    expect(tarotsOf(state)).toBe(1)
  })
})

describe('103 Bounty of Tarots', () => {
  it('pays once in a turn in which anyone plays more than one', () => {
    const played = (seat: number, ...tarots: TarotId[]) => {
      const state = { ...withRituals([103]), turn: seat }
      const next = act(hold(withPlayer(state, ME, () => ({ tarots: [] })), seat, 'Kp Kc', tarots), playAction(seat, cards('Kp Kc'), undefined, tarots))
      return tarotsOf(next)
    }
    expect([played(ME, 'star'), played(ME, 'star', 'lovers'), played(ME, 'star', 'lovers', 'chariot'), played(RIVAL, 'star', 'lovers')]).toEqual([0, 1, 1, 1])
  })
  it('starts counting again in the next turn', () => {
    let state = act(hold(withRituals([103]), ME, 'Kp Kc', ['star']), playAction(ME, cards('Kp Kc'), undefined, ['star']))
    state = act(hold(withPlayer(state, ME, () => ({ tarots: [] })), 1, 'Kp Kc', ['star']), playAction(1, cards('Kp Kc'), undefined, ['star']))
    expect(tarotsOf(state)).toBe(0)
  })
})

describe('104 Bounty of Vengeance', () => {
  it('pays when a rival puts a Tarot on one of your hands, not when you do', () => {
    const state = table(withPlayer(withRituals([104]), ME, () => ({ tarots: [] })), ME, '10p 10c')
    const hit = (seat: number, on: number) => tarotsOf(act(hold({ ...state, turn: seat }, seat, 'Kp', ['star']), { type: 'tarot', seat, tarot: 'star', on: { seat: on, hand: 0 } }))
    expect(hit(RIVAL, ME)).toBe(1)
    expect(hit(ME, ME)).toBe(0)
    expect(tarotsOf(act(hold(table(state, 2, '9p 9c'), 1, 'Kp', ['star']), playAction(ME, mine(state).hand.slice(0, 1))))).toBe(0)
  })
})

describe('105 Bounty of Royalty', () => {
  const state = withRituals([105], { hand: 'Kp Qc Js 2c 3c', tarots: [] })
  it('gives a Tarot for any two face cards, without using the turn', () => {
    expect(powersNow(taroker.viewFor(state, ME))[0].uses).toHaveLength(3)
    const next = act(state, { type: 'power', seat: ME, ritual: 105, cards: ['pentagrams-K', 'cups-Q'] })
    expect([tarotsOf(next), mine(next).hand.length, mine(next).discards.length, next.turn]).toEqual([1, 3, 2, ME])
    expect(powersNow(taroker.viewFor(next, ME))).toEqual([])
    expect(missing(next)).toBeNull()
  })
  it('takes nothing else', () => {
    expect(refusal(state, { type: 'power', seat: ME, ritual: 105, cards: ['pentagrams-K', 'cups-2'] })).toMatch(/cannot be done/)
    expect(refusal(state, { type: 'power', seat: ME, ritual: 105, cards: ['pentagrams-K'] })).toMatch(/cannot be done/)
    expect(powersNow(taroker.viewFor(state, RIVAL))).toEqual([])
  })
})

describe('106 Bounty of Commons', () => {
  const thrown = (text: string) => {
    const state = withRituals([106], { hand: 'Ap Kp Qp 9c 9s 2c 10w', tarots: [] })
    return tarotsOf(act(state, discardAction(ME, cards(text))))
  }
  it('pays for number cards worth 20 together in one discard turn', () => {
    expect([thrown('9c 9s 2c'), thrown('9c 9s'), thrown('9c 9s 2c 10w'), thrown('Ap Kp Qp 9c')]).toEqual([1, 0, 1, 0])
  })
})

describe('107 Bounty of Defeat', () => {
  it('gives three Tarots to whoever has the least points, tied or not, at the end of the round', () => {
    const end = (hand: string, theirs: string[]) => {
      let state = withRituals([107])
      state = { ...state, players: state.players.map((player, seat) => ({ ...player, handsLeft: seat === ME ? 1 : 0 })) }
      theirs.forEach((text, i) => {
        state = withPlayer(table(state, i + 1, text), i + 1, () => ({ handsLeft: 0 }))
      })
      state = withPlayer(state, ME, () => ({ tarots: [] }))
      const before = state.players.map(({ tarots }) => tarots.length)
      const over = playNow(state, hand)
      expect([over.phase, missing(over)]).toEqual(['roundEnd', null])
      return over.players.map(({ tarots }, seat) => tarots.length - before[seat])
    }
    expect(end('Kp Kc', ['Qp Qc', '2p 2c'])).toEqual([0, 0, 3])
    expect(end('2p', ['Qp Qc', '2p'])).toEqual([3, 0, 3])
  })
})

describe('drawing a Tarot', () => {
  it('shuffles the used ones back in when the deck is empty, and stops at all 22', () => {
    const state = withPlayer(withRituals([101]), ME, ({ tarotDeck, tarots }) => ({ tarotDeck: [], usedTarots: [...tarotDeck, ...tarots.map(tarotOf)], tarots: [] }))
    const next = playNow(withPlayer(state, ME, () => ({})), 'Ap')
    expect(tarotsOf(next)).toBe(1)
    const all = withPlayer(state, ME, ({ usedTarots }) => ({ tarots: usedTarots, usedTarots: [] }))
    const after = act(all, playAction(ME, mine(all).hand.slice(0, 1)))
    expect(tarotsOf(after)).toBe(22)
    expect(after.log.filter((entry) => entry.type === 'ritual' && entry.did === 'gave')).toEqual([])
    expect(missing(backToMe(after))).toBeNull()
  })
})
