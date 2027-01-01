import { describe, expect, it } from 'vitest'
import { RITUAL_IDS } from '../rituals'
import { taroker, type TarokerAction } from '../rules'
import { withPlayer, type RitualId, type TarokerState, type TarotId } from '../state'
import { act, altarWith, hold, holdRituals, playRituals, stack, table, withRituals } from '../testing'
import { chooseMove } from '.'

const ME = 0
const move = (state: TarokerState, seat = ME) => chooseMove(taroker.viewFor(state, seat))
/** What a bot does until it begins. */
function atAltar(state: TarokerState): { placed: (RitualId | [RitualId, RitualId])[]; thrown: RitualId[] } {
  const placed: (RitualId | [RitualId, RitualId])[] = []
  const thrown: RitualId[] = []
  for (;;) {
    const action = move(state)
    if (action.type === 'begin') return { placed, thrown }
    if (action.type === 'place') placed.push(action.partner === undefined ? action.ritual : [action.ritual, action.partner])
    if (action.type === 'throwAway') thrown.push(action.ritual)
    state = act(state, action)
  }
}

describe('bots at the altar', () => {
  it('take the Potion that suits the hand they hold', () => {
    const potions = [85, 86, 87, 88]
    const best = (hand: string) => atAltar(altarWith(potions, { hand })).placed[0]
    expect(best('2p 5p 9p Jp Kp 3s 7c')).toBe(85)
    expect(best('2w 5w 9w Jw Kw 3s 7c')).toBe(86)
    expect(best('2s 5s 9s Js Ks 3w 7c')).toBe(87)
    expect(best('2c 5c 9c Jc Kc 3s 7w')).toBe(88)
  })
  it('play Relic of Protection when the Constellation takes something from their cards', () => {
    const place = (sky: 'ursa-major' | 'leo') => atAltar(altarWith([70, 86, 85, 61], { hand: '2s 3s 4s 5c 6c 7c 2c', sky })).placed.includes(70)
    expect([place('ursa-major'), place('leo')]).toEqual([true, false])
  })
  it('fill all three places, and throw away what is poor', () => {
    const { placed, thrown } = atAltar(altarWith([68, 244, 79, 105, 219], { hand: '4s 7s 2c 9s Qc 3w 5p' }))
    expect(placed.sort()).toEqual([244, 68, 79])
    expect(thrown.sort()).toEqual([105, 219])
  })
  it('play a Sigil with something attached, wrap a Relic, and find one in a pile', () => {
    expect(atAltar(altarWith([48, 244])).placed).toEqual([[48, 244]])
    expect(atAltar(altarWith([68, 71])).placed).toEqual([[71, 68]])
    expect(atAltar(altarWith([73])).placed).toEqual([[73, 79]])
  })
  it('throw out an old Sigil for something much better', () => {
    const old = withPlayer(altarWith([79]), ME, () => ({ active: [{ id: 56 }, { id: 220 }, { id: 58, ranks: ['2', '3', '4'] }] }))
    expect(atAltar(old)).toEqual({ thrown: [56], placed: [79] })
  })
  it('answer everything a Ritual can ask, with every one of the 80', () => {
    for (const id of RITUAL_IDS) {
      let state = altarWith([id, 85, 75, 68], { hand: '4s 7s 2c 9s Qc 3w Kp', tarots: ['star'] })
      state = holdRituals(state, 1, [96])
      for (let step = 0; state.phase !== 'roundEnd'; step++) {
        const [seat] = taroker.waitingFor(state)
        state = act(state, move(state, seat))
        expect(step).toBeLessThan(300)
      }
    }
  }, 90_000)
})

describe('bots and what Rituals ask', () => {
  const picks = (state: TarokerState) => {
    const action = move(state)
    return action.type === 'choose' ? action.picks! : []
  }
  it('take low cards out of their deck, but not a pair they hold', () => {
    expect(picks(withRituals([79], { hand: '3s 3c 9s Qc Kw 7p Ac' })).sort()).toEqual(['2', '4', '5', '6'])
    expect(picks(withRituals([58], { hand: '9s Qc Kw 7p Ac' })).sort()).toEqual(['2', '3', '4'])
  })
  it('take out the suit they hold least of', () => {
    expect(picks(withRituals([57], { hand: '9s Qs Ks 7p Ac 2c 3c' }))).toEqual(['wands'])
  })
  it('throw away what does not help with Relic of Foresight, and nothing from a good hand', () => {
    expect(picks(withRituals([61], { hand: 'Kc Ks 2w 5p 9s 7w 3c' })).sort()).toEqual(['cups-3', 'pentagrams-5', 'swords-9', 'wands-2', 'wands-7'])
    expect(picks(withRituals([61], { hand: 'Kc Ks Kw 5p 5s 7w 3c' }))).toEqual([])
  })
  it('put a Joker on top with Relic of Time', () => {
    const state = stack(altarWith([62], { hand: '9s Qc Kw 7p Ac' }), ME, '2c 3p * 4w')
    expect(picks(playRituals(state, 62))[0]).toBe('joker-1')
  })
  it('copy a Tarot from whoever holds the most', () => {
    const state = hold(hold(altarWith([83], { hand: '9s Qc' }), 1, '2c', ['sun']), 2, '3c', ['sun', 'hermit'])
    const asked = playRituals(state, 83)
    expect(picks(asked)).toEqual(['2'])
    expect(picks(act(asked, move(asked)))).toEqual(['hermit'])
  })
  it('keep pairs and high cards with Tome of Dimensions', () => {
    let state = withRituals([243], { hand: 'Kc Ks 2w 5p 9s 7w 3c 3p', tarots: [] })
    state = withPlayer(state, ME, () => ({ handsLeft: 1, discardsLeft: 0 }))
    for (const seat of [1, 2]) state = withPlayer(state, seat, () => ({ handsLeft: 0, discardsLeft: 0 }))
    state = act(state, { type: 'play', seat: ME, cards: ['wands-7'] })
    state = hold(state, ME, 'Kc 2w 5p 9s 3c 3p')
    expect(state.pending).toMatchObject({ ritual: 243 })
    const { options } = state.pending as { options: string[] }
    expect(options.length).toBeGreaterThan(0)
    expect(picks(state).length).toBeGreaterThan(0)
  })
})

describe('bots and card powers', () => {
  const power = (action: TarokerAction) => (action.type === 'power' ? action : null)
  it('discard a King for another play with Tome of Martyrs', () => {
    expect(power(move(withRituals([84], { hand: 'Kw 9s 9c 9p 4c 4s 2w' })))).toMatchObject({ ritual: 84, cards: ['wands-K'] })
    expect(power(move(withRituals([84], { hand: 'Ks 9s 9c 9p 4c 4s 2w' })))).toBeNull()
  })
  it('take a Joker with Sigil of Thieves', () => {
    const state = table(withRituals([55], { hand: 'Kw 7s 2c 3p' }), 1, 'Kc Ks *')
    expect(power(move(state))).toMatchObject({ ritual: 55, cards: ['wands-K'], on: { seat: 1, hand: 0, card: 2 } })
  })
  it('pull cards with Tome of Attraction from whoever is ahead', () => {
    let state = withRituals([242], { hand: '7s 2c 3p' })
    state = withPlayer(state, ME, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks: ['K'] })) }))
    state = table(table(table(table(state, ME, 'Ks Kc'), 1, 'Kp'), 2, 'Kw'), 2, 'Ac Ap As')
    expect(power(move(state))).toMatchObject({ ritual: 242, on: { seat: 2, hand: 0 }, to: 0 })
  })
  it('put a better card in a hand with Tome of Transport, and never a worse one', () => {
    const rank = (state: TarokerState, ranks: ['K'] | ['2']) => withPlayer(state, ME, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks })) }))
    const state = table(withRituals([241], { hand: 'Kw 2w 7s' }), ME, '3s 3c')
    expect(power(move(rank(hold(state, ME, 'Kw 7s'), ['K'])))).toMatchObject({ ritual: 241, cards: ['wands-K'] })
    expect(power(move(rank(hold(state, ME, '2w 7s'), ['2'])))).toBeNull()
  })
  it('give up a King to rid the leader of a strong Tarot, and not for a weak one', () => {
    const state = (hand: string, tarots: TarotId[]) => table(withRituals([56], { hand: 'Kw 9s 9c 9p 4c 4s 2w' }), 1, hand, tarots)
    expect(power(move(state('Ap As Aw Ks Kc', ['star'])))).toBeNull()
    expect(power(move(state('*', ['hermit'])))).toBeNull()
    expect(power(move(state('Ks Qs Js 9s 3s', ['hierophant'])))).toMatchObject({ ritual: 56, cards: ['wands-K'], on: { seat: 1, hand: 0, tarot: 0 } })
  })
  it('sell two face cards they do not need for a Tarot', () => {
    expect(power(move(withRituals([105], { hand: 'Kw Qs 9s 9c 9p 4c 4s' })))).toMatchObject({ ritual: 105 })
    expect(power(move(withRituals([105], { hand: 'Kw Qs Ks Qc Kp 4c 4s' })))).toBeNull()
  })
  it('play the second hand of a turn with Relic of Swiftness', () => {
    const state = act(withRituals([63], { hand: 'Kw Ks Kc 9s 9p 4c 4s' }), { type: 'play', seat: ME, cards: ['wands-K', 'swords-K', 'cups-K', 'swords-9', 'pentagrams-9'] })
    expect(state.turn).toBe(ME)
    expect(move(state)).toMatchObject({ type: 'play', cards: expect.arrayContaining(['cups-4', 'swords-4']) })
  })
  it('play a hand face down with Relic of Shadows when no Tarot goes with it', () => {
    expect(move(withRituals([65], { hand: 'Kw Ks Kc 9s 9p 4c 4s', tarots: [] }))).toMatchObject({ type: 'play', faceDown: true })
  })
})
