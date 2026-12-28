import { describe, expect, it } from 'vitest'
import type { ConstellationId } from '../constellations'
import { discardAction, taroker } from '../rules'
import type { RitualId, TarokerState } from '../state'
import { act, backToMe, cards, hold, missing, playNow, stack, totals, withRituals } from '../testing'

const ME = 0
/** What a hand scores with these in play, as the first hand of the round. */
const scored = (rituals: RitualId[], text: string, sky?: ConstellationId) => totals(playNow(withRituals(rituals, { sky }), text), ME)[0]
const gains = (state: TarokerState) => state.players[ME].gains.map(({ points }) => points)

describe('a Potion adds to the hands its text names', () => {
  it.each([
    [85, 'Heartiness', 'Qp Qc 9p 9w', 6],
    [86, 'Crystalbrew', '9w 9s', 3],
    [87, 'Spade Ale', 'Ks', 3],
    [88, 'Club Soda', 'Kc Jc 8c 5c 2c', 15],
    [89, 'Royal Reserve', 'Qp Qc 9s 9w', 6],
    [89, 'Royal Reserve', 'Ap Ac', 0],
    [89, 'Royal Reserve', 'Qp *', 3], // a Joker has no rank of its own
    [90, 'Counta-Cola', '10p 10c 2s 2w', 12],
    [90, 'Counta-Cola', 'Ap Ac', 0],
    [91, 'Pairs', 'Qp Qc', 3],
    [91, 'Pairs', 'Kp Kc 3s 3w', 3],
    [91, 'Pairs', '7p 7c 7s', 0],
    [92, 'Straights', '5c 6p 7c 8c 9w', 3],
    [92, 'Straights', '5c 6c 7c 8c 9c', 3],
    [92, 'Straights', '10p Jp Qp Kp Ap', 3],
    [92, 'Straights', 'Kc Jc 8c 5c 2c', 0],
    [93, 'Chains', 'As', 3],
    [93, 'Chains', '7p 7c 7s', 3],
    [93, 'Chains', 'Kp Kc 3s 3w', 0],
    [95, 'Flushes', 'Kc Jc 8c 5c 2c', 4],
    [95, 'Flushes', '5c 6c 7c 8c 9c', 4],
    [95, 'Flushes', '10p Jp Qp Kp Ap', 4],
    [95, 'Flushes', '5c 6p 7c 8c 9w', 0],
    [96, 'Growth', 'Qp Qc Qs Qw', 4],
    [96, 'Growth', 'Ap Ac As 5p 5c', 4],
    [96, 'Growth', '7p 7c 7s', 0],
    [207, 'Funk', 'Ap Ac *', 12],
    [208, 'Crystal', 'Qp Qc 9s 9w', 2],
    [209, 'Light', 'Qp Qc 9s 9w', 2],
  ] as [RitualId, string, string, number][])('%i %s on %s: %i', (potion, _, text, more) => {
    expect(scored([potion], text) - scored([], text)).toBe(more)
  })
  it('213 Poison pays for each card the Constellation takes from', () => {
    // Aries makes 2 to 5 worth less. 3 + 3 + 4 becomes 0 + 0 + 4, and 1 for each of the two cards.
    const plain = scored([], '3p 3c', 'aries')
    expect(plain).toBeLessThan(scored([], '3p 3c'))
    const { players } = taroker.viewFor(playNow(withRituals([213], { sky: 'aries' }), '3p 3c'), ME)
    const lost = players[ME].played[0].steps.flatMap((step) => (step.type === 'effect' && step.by.kind === 'constellation' ? step.cards : [])).filter((change) => change < 0)
    expect(players[ME].played[0].total - plain).toBe(lost.length)
    expect(scored([213], '3p 3c')).toBe(scored([], '3p 3c'))
  })
  it('works on hands that were already on the table, and stacks when there are two', () => {
    expect(scored([85, 208], 'Qp Qc') - scored([], 'Qp Qc')).toBe(4)
  })
})

describe('a Potion that looks at the whole round', () => {
  it('94 Reflection pays 10 every time a kind of hand comes again', () => {
    let state = backToMe(playNow(withRituals([94]), 'Qp Qc'))
    state = backToMe(playNow(state, '9p 9c'))
    state = playNow(state, 'Kp')
    const plain = playNow(backToMe(playNow(backToMe(playNow(withRituals([]), 'Qp Qc')), '9p 9c')), 'Kp')
    expect(totals(state, ME).map((total, i) => total - totals(plain, ME)[i])).toEqual([0, 10, 0])
  })
  it('210 Fire pays 4 for a hand right after another hand, not after a discard', () => {
    const three = (discards: boolean, ...rituals: RitualId[]) => {
      let state = backToMe(playNow(withRituals(rituals), 'Qp Qc'))
      state = backToMe(playNow(state, '9p 9c'))
      if (discards) state = backToMe(act(state, discardAction(ME, state.players[ME].hand.slice(0, 2))))
      return totals(playNow(state, 'Kp'), ME)
    }
    const more = (discards: boolean) => three(discards, 210).map((total, i) => total - three(discards)[i])
    expect(more(false)).toEqual([0, 4, 4])
    expect(more(true)).toEqual([0, 4, 0])
  })
  it('210 Fire keeps burning through a turn skipped with Wheel of Fortune', () => {
    const last = (...rituals: RitualId[]) => {
      let state = backToMe(playNow(withRituals(rituals), 'Qp Qc'))
      state = backToMe(act(hold(state, ME, 'Kp 2c', ['wheel-of-fortune']), { type: 'tarot', seat: ME, tarot: 'wheel-of-fortune' }))
      return totals(playNow(state, 'Kp'), ME)[1]
    }
    expect(last(210) - last()).toBe(4)
  })
})

describe('a Potion that pays its player', () => {
  it('206 Magic: 2 for every Tarot, on a hand or alone', () => {
    let state = playNow(withRituals([206]), 'Qp Qc', undefined, ['star', 'lovers'])
    expect(gains(state)).toEqual([4])
    state = hold(backToMe(state), ME, 'Kp', ['chariot'])
    state = act(state, { type: 'tarot', seat: ME, tarot: 'chariot', on: { seat: ME, hand: 0 } })
    expect(gains(state)).toEqual([6])
    const view = taroker.viewFor(state, 1).players[ME]
    expect(view.score).toBe(view.played[0].total + 6)
  })
  it('211 the Phoenix: 1 for every card you discard, in a turn or for a card power', () => {
    let state = act(withRituals([211, 84], { hand: 'Kp Kc 2s 4w 7p' }), discardAction(ME, cards('2s 4w 7p')))
    expect(gains(state)).toEqual([3])
    state = act(hold(backToMe(state), ME, 'Kp 2c'), { type: 'power', seat: ME, ritual: 84, cards: ['pentagrams-K'] })
    expect(gains(state)).toEqual([4])
  })
  it('212 Ice: 2 for a turn that leaves 5 cards, before drawing back up', () => {
    const played = (hand: string, play: string) => act(withRituals([212], { hand }), { type: 'play', seat: ME, cards: cards(play).map((card) => ('rank' in card ? `${card.suit}-${card.rank}` : '')) })
    expect(gains(played('Kp Kc 2s 4w 7p 9c 3s', 'Kp Kc'))).toEqual([2])
    expect(gains(played('Kp Kc Ks 4w 7p 9c 3s', 'Kp Kc Ks'))).toEqual([])
    expect(gains(act(withRituals([212]), discardAction(ME, withRituals([212]).players[ME].hand.slice(0, 1))))).toEqual([2])
  })
  it('loses nothing when the round goes on', () => expect(missing(backToMe(playNow(stack(withRituals([206, 211, 212]), ME, 'Ap'), 'Kp')))).toBeNull())
})
