import { describe, expect, it } from 'vitest'
import { TAROTS as DATA } from '../../../data'
import { isJoker } from '../../../engine/cards'
import { cardId } from '../../../engine/cards'
import { keyOf } from '../cards'
import { HANDS, type HandId } from '../hands'
import { discardAction, playAction, taroker, type TarokerAction } from '../rules'
import { TAROT_IDS, withPlayer, type TarokerState, type TarotId } from '../state'
import { TAROTS } from '.'
import { act, cards, hold, missing, refusal, stack, start, table, totals } from '../testing'

/** One of each kind of hand. */
const SAMPLE: Record<HandId, string> = {
  'royal-flush': '10p Jp Qp Kp Ap',
  'straight-flush': '5c 6c 7c 8c 9c',
  'four-of-a-kind': 'Qp Qc Qs Qw',
  'full-house': 'Ap Ac As 5p 5c',
  flush: 'Kc Jc 8c 5c 2c',
  straight: '5c 6p 7c 8c 9w',
  'three-of-a-kind': '7p 7c 7s',
  'two-pair': 'Kp Kc 3s 3w',
  pair: '4p 4c',
  'high-card': 'As',
}
const KINDS = HANDS.map(({ id }) => id)
const ME = 0
const RIVAL = 1
/** A game where it is player 0's turn. */
const mine = (seats = 3): TarokerState => ({ ...start(seats), turn: ME, dealer: ME })
type Extra = Omit<Extract<TarokerAction, { type: 'tarot' }>, 'type' | 'seat' | 'tarot'>
const use = (tarot: TarotId, extra: Extra = {}): TarokerAction => ({ type: 'tarot', seat: ME, tarot, ...extra })
const on = (seat: number, hand = 0) => ({ on: { seat, hand } })
const names = (list: Parameters<typeof keyOf>[0][]) => list.map(keyOf).join(' ')

/** What a hand scores with these Tarots on it, played one after another. */
const withTarots = (text: string, ...tarots: TarotId[]) => {
  let state = hold(table(mine(), RIVAL, text), ME, 'Kc Qs 2p', tarots)
  const before = totals(state, RIVAL)[0]
  for (const tarot of tarots) state = act(state, use(tarot, { ...on(RIVAL), ...(tarot === 'devil' && { cards: ['cups-K', 'swords-Q'] }) }))
  expect(missing(state)).toBeNull()
  return { before, after: totals(state, RIVAL)[0], state }
}

it('has an entry for each of the 22 cards', () => {
  expect(TAROT_IDS).toEqual(DATA.taroker.map(({ id }) => id))
  expect(Object.keys(TAROTS).slice(0, 22)).toEqual(TAROT_IDS)
})

describe('on a hand', () => {
  it.each([
    ['empress', 'Qp Qc 9s 9w', 42, 44],
    ['empress', 'Ap Ac As 5p 5c', 51, 47], // number cards are 2 to 10, so the Aces lose nothing
    ['empress', '2p 2c', 4, 0],
    ['emperor', 'Kp Kc 3s 3w', 32, 32],
    ['emperor', '10p 10c', 20, 14],
    ['emperor', '2p 2c', 4, 0], // only the 2 they had is taken
    ['hierophant', 'Ks Kp', 26, 29],
    ['lovers', 'Kp Kc', 26, 29],
    ['chariot', 'Kc Jc 8c 5c 2c', 48, 63], // Canis Major is out here: 39 + 5 + 4
    ['star', 'Kw 3w', null, null],
    ['star', '9w 9s 4w 4c', 26, 32],
    ['strength', '9w 9s 4w 4c', 26, 34],
    ['hermit', 'Kc', 13, 26],
    ['moon', 'Kp Kc 3s 3w', 32, 24],
    ['moon', '5c 6c 7c 8c 9c', 54, 52],
    ['judgement', 'Kp Kc', 26, 20],
    ['judgement', '2p', 2, 0],
    ['devil', 'Kp Kw', 26, 16], // two face cards burn with it
    ['devil', '4p 4c', 8, 0],
    ['world', 'Kp', 13, 13],
  ] as [TarotId, string, number | null, number | null][])('%s on %s: from %s to %s', (tarot, text, before, after) => {
    if (before === null) return expect(refusal(mine(), playAction(ME, cards(text)))).not.toBeNull()
    expect(withTarots(text, tarot)).toMatchObject({ before, after })
  })

  const TARGETED = TAROT_IDS.filter((id) => ['on', 'on-or-with'].includes(TAROTS[id].play))
  it.each(TARGETED)('%s goes on every kind of hand it may, yours or a rival’s, and no other', (tarot) => {
    for (const kind of KINDS) {
      for (const seat of [ME, RIVAL]) {
        const state = table(hold(mine(), ME, 'Js', [tarot]), seat, SAMPLE[kind])
        const move = use(tarot, { ...on(seat), ...(tarot === 'devil' && { cards: ['swords-J'] }) })
        if (TAROTS[tarot].highCardOnly && kind !== 'high-card') expect(refusal(state, move)).toMatch(/High Card/)
        else {
          const after = act(state, move)
          expect(after.players[seat].played[0].tarots).toMatchObject([{ tarot, by: ME }])
          expect(after.players[ME].tarots).toEqual([])
          expect([after.turn, after.players[ME].handsLeft]).toEqual([ME, state.players[ME].handsLeft]) // it does not use the turn
          expect(missing(after)).toBeNull()
        }
      }
    }
  })
  it('any number can lie on one hand', () => {
    expect(withTarots('9w 9s 4w 4c', 'star', 'hierophant', 'empress', 'judgement').after).toBe(26 + 6 + 3 - 8 - 6)
  })
  it('takes from cards that gained first, in the order they were played', () => {
    expect(withTarots('2w', 'star', 'emperor').after).toBe(2)
    expect(withTarots('2w', 'emperor', 'star').after).toBe(3)
  })
  it('is refused with nowhere to go', () => {
    const state = hold(mine(), ME, 'Js 2p', ['star', 'moon', 'devil'])
    expect(refusal(state, use('star'))).toMatch(/Pick a hand/)
    expect(refusal(state, use('moon', on(RIVAL)))).toMatch(/Pick a hand/)
    expect(refusal(table(state, RIVAL, '9p'), use('moon', on(RIVAL, 1)))).toMatch(/Pick a hand/)
    expect(refusal(state, use('judgement'))).toMatch(/do not hold/)
  })
  it('is refused when it is not your turn', () => {
    const state = hold(table(mine(), ME, '9p'), RIVAL, 'Js', ['moon'])
    expect(refusal(state, { type: 'tarot', seat: RIVAL, tarot: 'moon', on: { seat: ME, hand: 0 } })).toMatch(/not your turn/)
  })
  it('skips Jokers when it names a rank or suit, but not when it means every card', () => {
    expect(withTarots('Qp *', 'empress')).toMatchObject({ before: 24, after: 27 })
    expect(withTarots('Ks Js 8s 5s *', 'hierophant').after - withTarots('Ks Js 8s 5s *').before).toBe(12)
    expect(withTarots('Qp *', 'strength').after).toBe(28)
    expect(withTarots('Qp *', 'moon').after).toBe(22) // one suit
    expect(withTarots('*', 'hermit').after).toBe(20)
  })
})

describe('with the hand being played', () => {
  const joins = TAROT_IDS.filter((id) => TAROTS[id].play === 'on-or-with')
  it('is allowed for exactly these', () => {
    expect(joins).toEqual(['empress', 'emperor', 'hierophant', 'lovers', 'chariot', 'strength', 'hermit', 'star', 'world'])
  })
  it.each(TAROT_IDS)('%s goes with every kind of hand it may, and no other', (tarot) => {
    for (const kind of KINDS) {
      const state = hold(mine(), ME, SAMPLE[kind], [tarot])
      const move = playAction(ME, cards(SAMPLE[kind]), undefined, [tarot])
      if (!joins.includes(tarot)) expect(refusal(state, move)).toMatch(/not played with a hand/)
      else if (TAROTS[tarot].highCardOnly && kind !== 'high-card') expect(refusal(state, move)).toMatch(/High Card/)
      else {
        const after = act(state, move)
        expect(after.players[ME].played[0].tarots).toMatchObject([{ tarot, by: ME }])
        // It scores the same as putting it on afterwards.
        expect(totals(after, ME)[0]).toBe(withTarots(SAMPLE[kind], tarot).after)
        expect(missing(after)).toBeNull()
      }
    }
  })
  it('can be several at once', () => {
    const state = hold(mine(), ME, '9w 9s 4w 4c', ['star', 'chariot'])
    expect(totals(act(state, playAction(ME, cards('9w 9s 4w 4c'), undefined, ['star', 'chariot'])), ME)).toEqual([26 + 6 + 3])
  })
  it('cannot be one you do not hold, or the same one twice', () => {
    const state = hold(mine(), ME, 'Kw', ['star'])
    expect(refusal(state, playAction(ME, cards('Kw'), undefined, ['lovers']))).toMatch(/do not hold/)
    expect(refusal(state, playAction(ME, cards('Kw'), undefined, ['star', 'star']))).toMatch(/do not hold/)
  })
})

describe('Strength', () => {
  it.each(TAROT_IDS.filter((id) => ['on', 'on-or-with'].includes(TAROTS[id].play) && id !== 'strength'))('undoes %s and gives each card +2', (tarot) => {
    const { before, after, state } = withTarots('Kp', tarot, 'strength')
    expect(after).toBe(before + 2)
    expect(state.players[RIVAL].played[0].tarots.map((lying) => lying.tarot)).toEqual(['strength'])
    expect(state.players[ME].usedTarots).toEqual([tarot])
    if (tarot === 'devil') expect(names(state.players[ME].discards)).toBe('cups-K swords-Q') // the burned cards too
  })
  it('replaces another Strength', () => {
    let state = hold(table(mine(), RIVAL, '9p 9c', ['strength']), ME, 'Js', ['strength'])
    expect(totals(state, RIVAL)).toEqual([22])
    state = act(state, use('strength', on(RIVAL)))
    expect(totals(state, RIVAL)).toEqual([22])
    expect(state.players[RIVAL].usedTarots).toEqual(['strength'])
  })
  it('keeps what The World gives from another hand', () => {
    let state = table(table(mine(), ME, 'Kp', ['world']), ME, 'Kc Ks')
    state = hold(state, ME, 'Js', ['judgement', 'strength'])
    state = act(state, use('judgement', on(ME, 1)))
    expect(totals(state, ME)).toEqual([13, 30])
    state = act(state, use('strength', on(ME, 1)))
    expect(totals(state, ME)).toEqual([13, 26 + 10 + 4])
  })
  it('on the hand holding The World ends it for the others', () => {
    let state = hold(table(table(mine(), ME, 'Kp', ['world']), ME, 'Kc Ks'), ME, 'Js', ['strength'])
    expect(totals(state, ME)).toEqual([13, 36])
    state = act(state, use('strength', on(ME, 0)))
    expect(totals(state, ME)).toEqual([15, 26])
  })
})

describe('Hermit', () => {
  it('doubles after everything else, whatever the order', () => {
    expect(withTarots('Kw', 'star', 'hermit').after).toBe(32)
    expect(withTarots('Kw', 'hermit', 'star').after).toBe(32)
    expect(withTarots('Kw', 'hermit', 'judgement').after).toBe(20) // 26, then the hand loses 6
  })
  it('doubles what a Constellation made of the card, but not a bonus for the hand', () => {
    const under = (sky: 'cassiopeia' | 'monoceros', text: string) => totals(table({ ...mine(), constellation: sky }, ME, text, ['hermit']), ME)
    expect(under('cassiopeia', 'Qc')).toEqual([40])
    expect(under('monoceros', 'Qc')).toEqual([44])
  })
  it('is listed last among the cards', () => {
    const state = table(mine(), ME, 'Kw', ['hermit', 'star'])
    const { steps } = taroker.viewFor(state, ME).players[ME].played[0]
    expect(steps.map((step) => (step.type === 'effect' ? [step.by.id, step.cards] : step.type))).toEqual(['card', ['star', [3]], ['hermit', [16]]])
  })
})

describe('The World', () => {
  it('gives +5 to matching cards played before and after it', () => {
    let state = table(mine(), ME, 'Kc Ks')
    state = table(state, ME, 'Kp', ['world'])
    expect(totals(state, ME)).toEqual([36, 13])
    state = act(hold(state, ME, 'Kw 3w 3p Qp'), playAction(ME, cards('Kw')))
    expect(totals(state, ME)).toEqual([36, 13, 18])
  })
  it('only for the owner of that hand', () => {
    let state = table(table(mine(), ME, 'Kc Ks'), RIVAL, 'Kp')
    state = table(state, RIVAL, 'Kc Kw')
    state = act(hold(state, ME, 'Js', ['world']), use('world', on(RIVAL, 0)))
    expect([totals(state, ME), totals(state, RIVAL)]).toEqual([[26], [13, 36]])
    expect(state.log.at(-1)).toMatchObject({ on: { seat: RIVAL, hand: 'high-card', change: 10 } })
  })
  it('does not reach Jokers, and has no rank to reach from on one', () => {
    let state = table(table(mine(), ME, 'Kp', ['world']), ME, 'Kc *')
    expect(totals(state, ME)).toEqual([13, 31])
    state = table(table(mine(), ME, '*', ['world']), ME, 'Kc Ks')
    expect(totals(state, ME)).toEqual([10, 26])
  })
})

describe('The Devil', () => {
  const ready = (hand: string) => hold(table(mine(), RIVAL, 'Kp Kw 9s 9c'), ME, hand, ['devil'])
  it('burns the face cards with it. They score nothing and are not part of the hand', () => {
    const state = act(ready('Jp Jc 4s 5s 6s'), use('devil', { ...on(RIVAL), cards: ['pentagrams-J', 'cups-J'] }))
    const [hand] = taroker.viewFor(state, ME).players[RIVAL].played
    expect(hand).toMatchObject({ hand: 'two-pair', total: 44 - 10 })
    expect([hand.cards.length, names(hand.tarots[0].cards), names(state.players[ME].hand)]).toEqual([4, 'pentagrams-J cups-J', 'swords-4 swords-5 swords-6'])
    // The hand is filled up again at the end of the turn, and the burned cards come home after the round.
    expect(act(state, discardAction(ME, cards('4s'))).players[ME].hand).toHaveLength(7)
  })
  it('needs one or more face cards, and only face cards', () => {
    for (const picked of [[], ['swords-4'], ['pentagrams-J', 'swords-4'], ['pentagrams-J', 'pentagrams-J'], ['cups-Q']]) {
      expect(refusal(ready('Jp Ac * 4s'), use('devil', { ...on(RIVAL), cards: picked }))).toMatch(/face cards/)
    }
    expect(refusal(ready('Jp *'), use('devil', { ...on(RIVAL), cards: ['joker-1'] }))).toMatch(/face cards/)
  })
})

describe('by itself', () => {
  it('The Fool adds an extra Joker, which is gone after the round', () => {
    let state = act(hold(mine(), ME, 'Kp Kc', ['fool']), use('fool'))
    const joker = state.players[ME].hand.at(-1)!
    expect(isJoker(joker) && joker.extra).toBeGreaterThan(0)
    expect(state.turn).toBe(ME)
    state = act(state, playAction(ME, state.players[ME].hand))
    expect(totals(state, ME)).toEqual([39])
    expect(missing(state)).toBeNull()
    const next = act({ ...state, phase: 'roundEnd' }, { type: 'nextRound' })
    expect(missing(next)).toBeNull()
    for (const player of next.players) expect(player.hand.length + player.draw.length).toBe(54)
  })
  it('two Fools make two Jokers that can be told apart', () => {
    let state = act(hold(mine(), ME, 'Kp', ['fool', 'temperance']), use('fool'))
    state = act({ ...state, players: state.players.map((player, i) => (i === ME ? { ...player, tarots: ['fool'], usedTarots: [] } : player)) }, use('fool'))
    expect(new Set(state.players[ME].hand.map(keyOf)).size).toBe(3)
  })
  it('The Magician shows 4, keeps 1 and discards the rest', () => {
    let state = act(stack(hold(mine(), ME, 'Kp', ['magician']), ME, '2p 3p 4p 5p 6p'), use('magician'))
    expect(taroker.viewFor(state, ME).pending).toMatchObject({ pick: 'keep-one', cards: cards('2p 3p 4p 5p') })
    expect(taroker.viewFor(state, RIVAL).pending).toMatchObject({ seat: ME, cards: [] }) // rivals do not see them
    for (const wrong of [[], ['pentagrams-2', 'pentagrams-3'], ['pentagrams-6']]) expect(refusal(state, { type: 'choose', seat: ME, cards: wrong })).toMatch(/Keep one/)
    state = act(state, { type: 'choose', seat: ME, cards: ['pentagrams-4'] })
    expect([names(state.players[ME].hand), names(state.players[ME].discards), keyOf(state.players[ME].draw[0])]).toEqual([
      'pentagrams-K pentagrams-4', 'pentagrams-2 pentagrams-3 pentagrams-5', 'pentagrams-6',
    ])
    expect([state.pending, state.turn]).toEqual([null, ME])
  })
  it('The High Priestess shows 3, discards any and puts the rest back in the same order', () => {
    let state = act(stack(hold(mine(), ME, 'Kp', ['high-priestess']), ME, '2p 3p 4p 5p'), use('high-priestess'))
    state = act(state, { type: 'choose', seat: ME, cards: ['pentagrams-3'] })
    expect([names(state.players[ME].discards), names(state.players[ME].draw.slice(0, 3))]).toEqual(['pentagrams-3', 'pentagrams-2 pentagrams-4 pentagrams-5'])
  })
  it('The High Priestess can also discard none or all', () => {
    const asked = act(stack(hold(mine(), ME, 'Kp', ['high-priestess']), ME, '2p 3p 4p 5p'), use('high-priestess'))
    expect(names(act(asked, { type: 'choose', seat: ME, cards: [] }).players[ME].draw.slice(0, 3))).toBe('pentagrams-2 pentagrams-3 pentagrams-4')
    expect(keyOf(act(asked, { type: 'choose', seat: ME, cards: cards('2p 3p 4p').map(cardId) }).players[ME].draw[0])).toBe('pentagrams-5')
  })
  it('The Hanged Man does the same to 5 of a rival’s cards', () => {
    let state = stack(hold(mine(), ME, 'Kp', ['hanged-man']), RIVAL, '2p 3p 4p 5p 6p 7p')
    expect(refusal(state, use('hanged-man'))).toMatch(/Pick a rival/)
    expect(refusal(state, use('hanged-man', { at: ME }))).toMatch(/Pick a rival/)
    state = act(state, use('hanged-man', { at: RIVAL }))
    expect(taroker.viewFor(state, ME).pending).toMatchObject({ cards: cards('2p 3p 4p 5p 6p') })
    expect(taroker.viewFor(state, RIVAL).pending).toMatchObject({ cards: [] })
    state = act(state, { type: 'choose', seat: ME, cards: ['pentagrams-3', 'pentagrams-6'] })
    expect([names(state.players[RIVAL].discards), names(state.players[RIVAL].draw.slice(0, 4))]).toEqual([
      'pentagrams-3 pentagrams-6', 'pentagrams-2 pentagrams-4 pentagrams-5 pentagrams-7',
    ])
    expect(state.log.at(-1)).toMatchObject({ type: 'chose', cards: 2, at: RIVAL })
  })
  it('The Wheel of Fortune uses the turn, costs no hand, and brings 3 extra cards next turn', () => {
    let state = act(hold(mine(2), ME, 'Kp Kc 2s 3s 4s 6w 7w', ['wheel-of-fortune']), use('wheel-of-fortune'))
    expect(state.turn).toBe(RIVAL)
    expect(state.players[ME]).toMatchObject({ handsLeft: 3, discardsLeft: 2 })
    expect(state.players[ME].hand).toHaveLength(7)
    state = act(state, discardAction(RIVAL, state.players[RIVAL].hand.slice(0, 1)))
    expect([state.turn, state.phase]).toEqual([ME, 'playing'])
    expect(state.players[ME].hand).toHaveLength(10)
    state = act(state, discardAction(ME, state.players[ME].hand.slice(0, 1))) // 9 left, so nothing is drawn
    expect(state.players[ME].hand).toHaveLength(9)
  })
  it('The Wheel of Fortune does not end the round when everyone else is done', () => {
    let state = withPlayer(hold(mine(2), ME, 'Kp Kc', ['wheel-of-fortune']), RIVAL, () => ({ handsLeft: 0 }))
    state = act(state, use('wheel-of-fortune'))
    expect([state.phase, state.turn, state.players[ME].hand.length]).toEqual(['playing', ME, 10])
  })
  it('Justice takes every card of a rank you hold from everyone’s hands, and they go home after the round', () => {
    let state = hold(hold(hold(mine(), ME, 'Kp 4c *', ['justice']), 1, 'Kc Kp 2s'), 2, '3s 5s')
    state = table(state, 1, 'Ks')
    state = act(state, use('justice'))
    expect(taroker.viewFor(state, ME).pending).toMatchObject({ type: 'rank', ranks: ['4', 'K'] })
    expect(refusal(state, { type: 'choose', seat: ME, rank: '3' })).toMatch(/from your hand/)
    state = act(state, { type: 'choose', seat: ME, rank: 'K' })
    expect(names(state.players[ME].hand)).toBe('pentagrams-K cups-4 joker-1 cups-K@1 pentagrams-K@1')
    expect([names(state.players[1].hand), state.players[1].played.length]).toEqual(['swords-2', 1]) // cards on the table stay
    expect(state.log.at(-1)).toMatchObject({ rank: 'K', cards: 2 })
    // Three Kings, two of them the same card.
    const kings = state.players[ME].hand.filter((card) => !isJoker(card) && card.rank === 'K')
    state = act(state, playAction(ME, kings))
    expect(totals(state, ME)).toEqual([39])
    expect(missing(state)).toBeNull()
    const next = act({ ...state, phase: 'roundEnd' }, { type: 'nextRound' })
    expect(missing(next)).toBeNull()
    expect(next.players.map((player) => player.hand.length + player.draw.length)).toEqual([54, 54, 54])
    expect(next.players.flatMap((player) => [...player.hand, ...player.draw]).some((card) => card.from !== undefined)).toBe(false)
  })
  it('Justice can be answered with nobody holding that rank', () => {
    const state = act(hold(hold(hold(mine(), ME, 'Kp', ['justice']), 1, '2c'), 2, '3s'), use('justice'))
    expect(act(state, { type: 'choose', seat: ME, rank: 'K' }).players[ME].hand).toHaveLength(1)
  })
  it('The Sun makes everyone discard a rank from their hands, you too', () => {
    let state = hold(hold(hold(mine(), ME, 'Kp Ks 4c', ['sun']), 1, 'Kc 2s'), 2, '3s Kw')
    state = act(table(state, 2, 'Kc'), use('sun'))
    state = act(state, { type: 'choose', seat: ME, rank: 'K' })
    expect(state.players.map(({ hand }) => names(hand))).toEqual(['cups-4', 'swords-2', 'swords-3'])
    expect(state.players.map(({ discards }) => names(discards))).toEqual(['pentagrams-K swords-K', 'cups-K', 'wands-K'])
    expect(totals(state, 2)).toEqual([13])
  })
  it('Justice and The Sun need a card with a rank', () => {
    for (const tarot of ['justice', 'sun'] as const) expect(refusal(hold(mine(), ME, '* *', [tarot]), use(tarot))).toMatch(/no card with a rank/)
  })
  it('Death gives one more discard turn', () => {
    expect(act(hold(mine(), ME, 'Kp', ['death']), use('death')).players[ME].discardsLeft).toBe(3)
  })
  it('Temperance draws 2 more Tarots', () => {
    const { tarots, usedTarots } = act(hold(mine(), ME, 'Kp', ['temperance', 'star']), use('temperance')).players[ME]
    expect([tarots.length, tarots[0], usedTarots]).toEqual([3, 'star', ['temperance']])
  })
  it('The Tower draws 2 extra cards', () => {
    const state = act(stack(hold(mine(), ME, 'Kp', ['tower']), ME, '2p 3p 4p'), use('tower'))
    expect(names(state.players[ME].hand)).toBe('pentagrams-K pentagrams-2 pentagrams-3')
  })
})

describe('when there is nothing left', () => {
  const bare = (tarots: TarotId[], text = 'Kp') => withPlayer(hold(mine(), ME, text, tarots), ME, ({ draw }) => ({ draw: [], discards: draw }))
  it('an empty draw pile stops the Tarots that need one', () => {
    for (const tarot of ['magician', 'high-priestess', 'tower'] as const) expect(refusal(bare([tarot]), use(tarot))).toMatch(/draw pile is empty/)
    const rival = withPlayer(hold(mine(), ME, 'Kp', ['hanged-man']), RIVAL, () => ({ draw: [] }))
    expect(refusal(rival, use('hanged-man', { at: RIVAL }))).toMatch(/draw pile is empty/)
  })
  it('a nearly empty draw pile shows what there is', () => {
    const state = act(withPlayer(hold(mine(), ME, 'Kp', ['magician']), ME, () => ({ draw: cards('2p 3p') })), use('magician'))
    expect(taroker.viewFor(state, ME).pending).toMatchObject({ cards: cards('2p 3p') })
  })
  it('an empty hand can still take a turn: a discard, or a hand when those are gone', () => {
    let state = bare([], '')
    state = act(withPlayer(state, ME, () => ({ discardsLeft: 1 })), discardAction(ME, []))
    expect(state.players[ME]).toMatchObject({ discardsLeft: 0, handsLeft: 3 })
    state = act({ ...state, turn: ME }, discardAction(ME, []))
    expect(state.players[ME]).toMatchObject({ discardsLeft: 0, handsLeft: 2 })
    expect(refusal(mine(), discardAction(ME, []))).toMatch(/at least one/)
  })
  it('the Tarot deck can run out', () => {
    const state = withPlayer(hold(mine(), ME, 'Kp', ['temperance']), ME, () => ({ tarotDeck: [] }))
    expect(refusal(state, use('temperance'))).toMatch(/Tarot deck is empty/)
  })
})

describe('choices', () => {
  const asked = act(hold(mine(), ME, 'Kp 4c', ['justice', 'fool']), use('justice'))
  it('stop everything else until they are answered', () => {
    expect(taroker.waitingFor(asked)).toEqual([ME])
    for (const move of [use('fool'), playAction(ME, cards('Kp')), discardAction(ME, cards('Kp'))]) expect(refusal(asked, move)).toMatch(/choice first/)
    expect(refusal(asked, { type: 'choose', seat: RIVAL, rank: 'K' })).toMatch(/not your turn/)
    expect(refusal(asked, { type: 'nextRound' })).toMatch(/not finished/)
    expect(refusal(mine(), { type: 'choose', seat: ME, rank: 'K' })).toMatch(/nothing to choose/)
  })
  it('come back the same after the game is saved and loaded', () => {
    const loaded = JSON.parse(JSON.stringify(asked)) as TarokerState
    expect(taroker.viewFor(loaded, ME)).toEqual(taroker.viewFor(asked, ME))
    expect(act(loaded, { type: 'choose', seat: ME, rank: 'K' })).toEqual(act(asked, { type: 'choose', seat: ME, rank: 'K' }))
  })
})

describe('the Tarot deck', () => {
  it('deals 3 to start, and 1 more after each round from the 44 less the ones still held', () => {
    let state = start(2)
    for (const player of state.players) expect([player.tarots.length, player.tarotDeck.length]).toEqual([3, 41])
    const used = state.players[state.turn].tarots[0]
    state = withPlayer(state, state.turn, ({ tarots }) => ({ tarots: tarots.slice(1), usedTarots: [used] }))
    const next = act({ ...state, phase: 'roundEnd' }, { type: 'nextRound' })
    expect(next.players.map(({ tarots }) => tarots.length).sort()).toEqual([3, 4])
    expect(missing(next)).toBeNull()
  })
  it('is hidden from rivals, who only see how many you hold', () => {
    const state = hold(mine(), ME, 'Kp', ['star', 'moon'])
    const view = taroker.viewFor(state, RIVAL)
    expect(view.players[ME].tarotsInHand).toBe(2)
    expect(JSON.stringify(view.players[ME])).not.toMatch(/star|moon/)
  })
})
