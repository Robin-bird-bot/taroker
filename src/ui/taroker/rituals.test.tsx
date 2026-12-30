import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { playAction, taroker, type TarokerAction } from '../../games/taroker/rules'
import { keyOf } from '../../games/taroker/cards'
import { withPlayer, type TarokerState } from '../../games/taroker/state'
import { act, altarWith, backToMe, cards, choose, hold, playNow, playRituals, refusal, stack, table, throughAltar, withRituals } from '../../games/taroker/testing'
import { playingCardName } from '../cards/catalogue'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { Choice } from './layouts/Choice'
import { TarokerTable } from './layouts/TarokerTable'
import { NOTHING, powerTargets, type Selection } from './picks'
import { tableData, type TableActions, type TableData } from './tableData'

const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]
const nothing = () => {}
const actions: TableActions = {
  take: nothing, pick: nothing, choose: nothing, play: nothing, timeUp: nothing, discard: nothing, arrange: nothing, next: nothing, leave: nothing, openPanel: nothing, openHand: nothing,
  aim: nothing, hold: nothing, answer: nothing, comesTo: () => null, turnDown: nothing, power: nothing, chooseThemes: nothing, place: nothing, takeBack: nothing, throwAway: nothing, turnOver: nothing, begin: nothing,
}
const picking = (picked: string[], more: Partial<Selection> = {}): Selection => ({ ...NOTHING, picked, ...more })
const dataOf = (state: TarokerState, picked: string[] = [], more: Partial<Selection> = {}, seat = 0) => tableData(taroker.viewFor(state, seat), picking(picked, more), [], false)
const draw = (data: TableData, shape: Shape = 'computer') => renderToStaticMarkup(<TarokerTable data={data} actions={actions} covered={false} screen={SCREENS[shape]} />)
const answer = (state: TarokerState, picks: string[]) => refusal(state, { type: 'choose', seat: 0, picks })

const atRoundEnd = () => {
  const state = withRituals([243])
  const last = { ...state, players: state.players.map((player, seat) => ({ ...player, handsLeft: seat === 0 ? 1 : 0 })) }
  return act(hold(last, 0, 'Kp Kc Qs 2w'), playAction(0, cards('2w')))
}
const besidePotions = () => playRituals(withPlayer(altarWith([81]), 1, () => ({ active: [{ id: 87 }, { id: 88 }] })), 81)
/** Every Ritual that asks something, at the moment it asks, and an answer it takes. */
const ASKS: Record<string, { state: () => TarokerState; asks: object; picks: string[] }> = {
  'Tome of Traitors': { state: () => withRituals([79]), asks: { of: 'cards', pick: 'raise', least: 4, most: 4 }, picks: ['A', 'K', '4', '2'] },
  'Tome of Portals': { state: () => withRituals([235]), asks: { of: 'cards', pick: 'take', least: 1, most: 1 }, picks: ['7'] },
  'Tome of Morphing': { state: besidePotions, asks: { of: 'rituals' }, picks: ['88'] },
  'Tome of Dimensions': { state: atRoundEnd, asks: { of: 'cards', pick: 'raise', least: 0, from: 'fan' }, picks: [] },
  'Sigil of Antisuit': { state: () => withRituals([57]), asks: { of: 'cards', pick: 'take' }, picks: ['cups'] },
  'Sigil of Antirank': { state: () => withRituals([58]), asks: { of: 'cards', pick: 'raise', least: 3, most: 3 }, picks: ['9', '4', '2'] },
  'Sigil of Shifting': { state: () => withRituals([217]), asks: { of: 'cards', pick: 'into', most: 2 }, picks: ['cups', 'swords'] },
  'Relic of Time': { state: () => withRituals([62]), asks: { of: 'cards', pick: 'swap', from: 'deck' }, picks: [] },
  'Relic of Stars': { state: () => withRituals([69]), asks: { of: 'skies' }, picks: [] },
  'Relic of Foresight': { state: () => backToMe(withRituals([61])), asks: { of: 'cards', pick: 'cross', least: 0, from: 'fan' }, picks: [] },
}

describe('what a Ritual asks', () => {
  it.each(Object.entries(ASKS))('%s: laid out on every screen, and the rules take the answer', (_, { state: ready, asks, picks }) => {
    const state = ready()
    const { choice } = dataOf(state)
    expect(choice).toMatchObject(asks)
    expect(dataOf(state, [], {}, 1).choice).toBe(null)
    const options = state.pending!.type === 'pick' ? state.pending!.options : []
    for (const shape of EVERY_SHAPE) {
      const html = renderToStaticMarkup(<Choice choice={choice!} screen={SCREENS[shape]} ready onAnswer={nothing} comesTo={() => null} />)
      for (const option of options) expect(html).toContain(`data-choice="${option}"`)
    }
    const all = choice!.of === 'cards' && choice!.pick === 'swap' ? choice!.cards.map(({ id }) => id).reverse() : null
    const first = choice!.of === 'skies' ? [`${choice!.skies[0].id}`] : null
    expect(answer(state, all ?? first ?? picks)).toBe(null)
  })
  it('Tome of Secrets points at a player, and then shows only you their Tarots', () => {
    const asked = withRituals([83])
    const data = dataOf(asked)
    expect(data).toMatchObject({ choice: null, aiming: { by: 'ritual', from: 'ritual-0-83', targets: ['seat-1', 'seat-2'] } })
    expect(draw(data).match(/class="seat-target"/g)).toHaveLength(2)
    const seen = act(asked, { type: 'choose', seat: 0, picks: ['1'] })
    expect(dataOf(seen).choice).toMatchObject({ of: 'cards', pick: 'take', from: 'seat', seat: 1 })
    expect(dataOf(seen, [], {}, 2).choice).toBe(null)
    const { choice } = dataOf(seen)
    expect(answer(seen, [choice!.of === 'cards' ? choice!.cards[0].id : ''])).toBe(null)
  })
  it('every question is a new one, so nothing stays picked from the last', () => {
    const asked = playRituals(altarWith([79, 57]), 79, 57)
    const next = act(asked, { type: 'choose', seat: 0, picks: ['A', 'K', '4', '2'] })
    expect(dataOf(next).choice?.id).not.toBe(dataOf(asked).choice?.id)
  })
})

describe('card powers', () => {
  const ready = (ritual: number, hand: string, rival: string) => ({ ...hold(table(withRituals([ritual]), 1, rival), 0, hand), turn: 0 })
  /** Uses a power the way the table does: the button, then what it points at. */
  const use = (state: TarokerState, ritual: number, picked: string[], ...targets: string[]): TarokerAction | null => {
    let on: string | null = null
    for (const target of targets) {
      const uses = powerTargets(taroker.viewFor(state, 0), picking(picked, { power: ritual, on }))?.uses.get(target)
      if (!uses) return null
      if (uses.length === 1 && target === targets.at(-1)) return { type: 'power', seat: 0, ritual, ...uses[0] }
      on = target
    }
    return null
  }
  it('a power shows only with the cards it needs', () => {
    const state = ready(84, 'Kc 5s', '9c')
    expect(dataOf(state).powers).toEqual([])
    expect(dataOf(state, ['swords-5']).powers).toEqual([])
    expect(dataOf(state, ['cups-K']).powers).toMatchObject([{ ritual: { id: 84 }, isOn: false }])
    expect(draw(dataOf(state, ['cups-K']))).toContain('class="power"')
  })
  it('Thieves points at a Joker in a rival’s hand', () => {
    const state = ready(55, '9s 5s', '9c *')
    const data = dataOf(state, ['swords-9'], { power: 55 })
    expect(data.aiming).toMatchObject({ by: 'ritual', from: 'swords-9', targets: ['1-0-c1'] })
    expect(draw(data).match(/class="spot /g)).toHaveLength(1)
    expect(refusal(state, use(state, 55, ['swords-9'], '1-0-c1')!)).toBe(null)
  })
  it('Attraction needs no card, and then one of your own hands to go to', () => {
    const base = withPlayer(withRituals([242]), 0, ({ active }) => ({ active: active.map((each) => ({ ...each, ranks: ['9'] })) }))
    const state = { ...table(table(table(base, 0, '9s'), 0, '9p'), 1, '9c'), turn: 0 }
    expect(dataOf(state).powers).toMatchObject([{ ritual: { id: 242 } }])
    expect(dataOf(state, [], { power: 242 }).aiming).toMatchObject({ from: 'ritual-0-242', targets: ['1-0-c0'] })
    expect(dataOf(state, [], { power: 242, on: '1-0-c0' }).aiming).toMatchObject({ from: '1-0-c0', targets: ['0-0', '0-1'] })
  })
})

describe('hands with Rituals', () => {
  const shadows = () => withRituals([65], { hand: 'Kc Ks 2p' })
  it('Relic of Shadows: a hand can be turned down, and nobody else sees what it is', () => {
    const before = { ...shadows(), turn: 0 }
    expect(dataOf(before).faceDown).toBe(null)
    expect(dataOf(before, ['cups-K', 'swords-K']).faceDown).toBe(false)
    expect(dataOf(before, ['cups-K', 'swords-K'], { faceDown: true }).faceDown).toBe(true)
    const played = playNow(before, 'Kc Ks', undefined, [], true)
    const theirs = dataOf(played, [], {}, 1)
    const hand = theirs.players.find(({ seat }) => seat === 0)!.hands[0]
    expect(hand).toMatchObject({ faceDown: 'theirs' })
    expect(hand.cards.map(({ item }) => item.kind)).toEqual(['back', 'back'])
    for (const shape of EVERY_SHAPE) {
      const html = draw(theirs, shape)
      expect(html).toContain('<b class="">?</b>')
      if (!played.players[1].hand.some((card) => playingCardName(card as never) === 'King of Cups')) expect(html).not.toContain('King of Cups')
    }
    expect(dataOf(played).players.at(-1)!.hands[0]).toMatchObject({ faceDown: 'yours' })
  })
  it('two of the same Tarot on one hand, from Tome of Secrets, are told apart', () => {
    const { extras } = dataOf(table(withRituals([85]), 0, 'Kc Ks', ['hermit', 'hermit'])).players.at(-1)!.hands[0]
    expect(new Set(extras.map(({ id }) => id)).size).toBe(2)
  })
  it('without it there is no such button', () => {
    expect(dataOf({ ...withRituals([85], { hand: 'Kc Ks' }), turn: 0 }, ['cups-K']).faceDown).toBe(null)
  })
  it('Relic of Swiftness: the second hand can be played or let go', () => {
    const state = act(withRituals([63], { hand: 'Kc Ks 2p' }), playAction(0, cards('2p')))
    const data = dataOf(state)
    expect(data).toMatchObject({ hasSecondHand: true, canDiscard: true, prompt: { text: 'Your turn', note: 'Second hand' } })
    expect(draw(data)).toMatch(/>Done</)
  })
  it.each([0, 1, 2, 5, 8])('a hand of %i cards on the table and in the fan', (count) => {
    const nine = 'Kc Ks Kw Kp Qc Qs Qw Qp'.split(' ')
    const state = { ...hold(stack(withRituals([85]), 0, '2p'), 0, nine.slice(0, count).join(' ')), turn: 0 }
    for (const shape of EVERY_SHAPE) expect(draw(dataOf(state), shape).match(/class="fan-card/g) ?? []).toHaveLength(count)
    const lying = table(state, 1, '9c')
    lying.players[1].played[0] = { ...lying.players[1].played[0], cards: Array.from({ length: count }, (_, i) => ({ ...lying.players[1].played[0].cards[0], card: { rank: 'K', suit: 'cups', extra: i } as never })), size: count }
    for (const shape of EVERY_SHAPE) expect(draw(dataOf(lying), shape)).toContain(count === 0 ? 'no-cards' : 'hand-cards')
  })
})

it('the next cards to be drawn lie after your own, and cannot be picked', () => {
  const state = withRituals([54])
  const { hand } = dataOf(state)
  const { hand: own, nextCards } = taroker.viewFor(state, 0)
  expect(hand.map(({ isComing }) => isComing === true).slice(0, own.length + 3)).toEqual([...own.map(() => false), true, true, false])
  expect(hand.filter(({ isComing }) => isComing).map(({ id }) => id)).toEqual(nextCards.map(keyOf))
  expect(draw(dataOf(state)).match(/class="fan-card[^"]*coming/g)).toHaveLength(2)
})

it('Rituals in play lie beside their player on every screen, with what belongs to them', () => {
  const state = throughAltar(choose(withRituals([85, 79], { seats: 4 }), 'A', 'K', '4', '2'))
  for (const shape of EVERY_SHAPE) {
    const html = draw(dataOf(state), shape)
    expect(html.match(/class="ritual-square"/g)).toHaveLength(2)
    expect(html.match(/class="empty-place"/g)).toHaveLength(1)
    expect(html).toContain('A 2 4 K')
  }
  expect(dataOf(state, [], {}, 1).players.find(({ seat }) => seat === 0)!.rituals.map(({ ritual }) => ritual.id)).toEqual([85, 79])
})
