import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { keyOf, type TableCard } from '../../games/taroker/cards'
import { discardAction, playAction, taroker, type TarokerAction } from '../../games/taroker/rules'
import { withPlayer, type TarokerState } from '../../games/taroker/state'
import { burden, cards, give, hold, start } from '../../games/taroker/testing'
import { THEMES } from '../../games/taroker/themes'
import { burdenLines, lookOf } from './burdens'
import { handInOrder, orderFor } from './handOrder'
import { BurdenLines, OnCard } from './layouts/Burdens'
import { NOTHING, pickedCards, pickNext, planFor, possibleHands, type Selection } from './picks'
import { sameCards, sceneOf, viewOf } from './sight'
import { tableData } from './tableData'

const HAND = 'Ks 9c 9s 4p 2w'
const ready = (hand: string): TarokerState => ({ ...hold(start(), 0, hand), turn: 0 })
/** Your turn, with some of your cards gone dark. */
function dark(at: number[], hand = HAND): TarokerState {
  const held = cards(hand).map((card, i): TableCard => (at.includes(i) ? { ...card, marks: { blind: 500 + i } } : card))
  return give(burden(ready(hand), 0, { id: 'celestial', stacks: 1 }), 0, held)
}
const seen = (state: TarokerState) => taroker.viewFor(state, 0)
const act = (state: TarokerState, action: TarokerAction) => {
  const result = taroker.applyAction(state, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const picking = (state: TarokerState, picked: string[]): Selection => {
  const view = seen(state)
  return { ...NOTHING, picked: picked.reduce<string[]>((so, id) => pickNext(view, { ...NOTHING, picked: so }, id)!, []) }
}
const table = (state: TarokerState, picked: string[] = [], order: string[] = []) => tableData(sceneOf(seen(state)), picking(state, picked), order, false)

describe('cards you cannot see', () => {
  it('lie in their places as backs that say nothing', () => {
    const { hand } = table(dark([1, 3]))
    expect(hand.map(({ id, item }) => [id, item.kind])).toEqual([['swords-K', 'playing'], ['blind-501', 'back'], ['swords-9', 'playing'], ['blind-503', 'back'], ['wands-2', 'playing']])
    expect(hand[1]).toMatchObject({ name: 'A card you cannot see', chip: 0, look: { layers: ['blind'], chip: '' } })
  })
  it('are the same whatever is under them', () => {
    const [state, other] = [dark([1, 3]), dark([1, 3], 'Ks Ap 9s Jw 2w')]
    const hidden = (each: TarokerState) => JSON.stringify(table(each, ['blind-501', 'swords-9']))
    expect(hidden(state)).toBe(hidden(other))
  })
  it('can be picked, and nobody says what hand they make', () => {
    const state = dark([1, 2])
    expect(table(state, ['blind-501', 'blind-502'])).toMatchObject({ choices: [], prompt: { text: '?' }, canPlay: true, canDiscard: true })
    expect(table(state, ['blind-501', 'swords-K', 'pentagrams-4'])).toMatchObject({ choices: [], prompt: { text: '?' }, canPlay: true })
    // Without them everything is as always.
    expect(table(state, ['swords-K', 'pentagrams-4'])).toMatchObject({ prompt: { text: 'Not a hand' }, canPlay: false })
  })
  it('are only refused for being too many', () => {
    const state = dark([0], 'Ks 9c 9s 4p 2w 7w Jc')
    const all = table(state).hand.map(({ id }) => id)
    expect([table(state, all.slice(0, 5)).canPlay, table(state, all.slice(0, 6)).canPlay]).toEqual([true, false])
  })
  it('are played and thrown away by the name they go by', () => {
    const state = dark([1, 2])
    const picked = pickedCards(seen(state), picking(state, ['blind-501', 'blind-502']))
    const played = act(state, playAction(0, picked, undefined, [], false))
    expect(played.players[0].played[0]).toMatchObject({ hand: 'pair' })
    expect(act(state, discardAction(0, picked)).players[0].discards.map(keyOf)).toEqual(['cups-9', 'swords-9'])
  })
  it('take The Hermit only one at a time', () => {
    const state = withPlayer(dark([1, 2]), 0, () => ({ tarots: ['hermit'] }))
    const problem = (...picked: string[]) => planFor(seen(state), { ...NOTHING, picked: [...picked, 'hermit'] }).problem
    expect([problem('blind-501'), problem('blind-501', 'blind-502')]).toEqual([null, 'Only with a High Card'])
  })
  it('give nothing to the rules but their names', () => {
    const view = seen(dark([1, 3]))
    expect(viewOf(sceneOf(view))).toEqual(view)
    expect(possibleHands(view, { ...NOTHING, picked: ['blind-501'] })).toMatchObject({ all: [], isUnseen: true })
  })
  it('are the same cards in the same places when they turn up again', () => {
    const before = sceneOf(seen(dark([1, 3]))).hand
    const pairs = (after: TableCard[]) => sameCards(before, after).map((pair) => pair.before && keyOf(pair.before))
    const drawn = cards('Qc 7p')
    expect(pairs([...cards(HAND), ...drawn])).toEqual(['swords-K', 'blind-501', 'swords-9', 'blind-503', 'wands-2', null, null])
    // Others go dark instead, under new names.
    expect(pairs(sceneOf(seen(dark([0, 1]))).hand)).toEqual(['swords-K', 'blind-501', 'swords-9', 'blind-503', 'wands-2'])
  })
})

describe('the order of your hand', () => {
  const held = (...ids: string[]) => ids.map((id) => ({ id, special: id.startsWith('t-') }))
  const row = (order: string[], ...ids: string[]) => handInOrder(order, held(...ids)).map(({ id }) => id)
  it('is yours, with Tarots wherever you put them', () => {
    expect(row(['c', 't-1', 'a', 'b'], 'a', 'b', 'c', 't-1')).toEqual(['c', 't-1', 'a', 'b'])
  })
  it('new cards come after the last card, new Tarots at the end', () => {
    expect(row(['c', 't-1', 'a', 't-2'], 'c', 'a', 'x', 'y', 't-1', 't-2', 't-3')).toEqual(['c', 't-1', 'a', 'x', 'y', 't-2', 't-3'])
    expect(row([], 'a', 'b', 't-1')).toEqual(['a', 'b', 't-1'])
  })
  it('a card that goes by another name stays where it is', () => {
    expect(row(['c', 'a', 'b'], 'c', 'blind-1', 'b')).toEqual(['c', 'blind-1', 'b'])
    expect(row(['a', 'b'], 'blind-1', 'a', 'b')).toEqual(['blind-1', 'a', 'b'])
  })
  it('always names every card for the game', () => {
    const state = dark([1])
    expect(orderFor(taroker.viewFor(state, 0), ['wands-2', 'gone', 'swords-K'])).toEqual(['wands-2', 'swords-K', 'blind-501', 'swords-9', 'pentagrams-4'])
    expect(act(state, { type: 'arrange', seat: 0, order: orderFor(taroker.viewFor(state, 0), ['wands-2', 'gone', 'swords-K']) }).players[0].hand.map(keyOf)).toEqual(['wands-2', 'swords-K', 'blind-501', 'swords-9', 'pentagrams-4'])
  })
})

describe('what Burdens did to a card', () => {
  const nobody = { burdens: [], active: [] }
  const look = (text: string, marks: TableCard['marks'], owner: Parameters<typeof lookOf>[1] = nobody) => lookOf({ ...cards(text)[0], marks }, owner, true)
  it('shows a layer for each and one number for all', () => {
    expect(look('9c', { fire: true })).toMatchObject({ layers: ['fiery'], chip: '+2', isGain: true })
    expect(look('9c', { infected: 3, cursed: 1, fire: true })).toMatchObject({ layers: ['hexed', 'infected2', 'fiery'], chip: '-2', isGain: false })
    expect(look('9c', { burnt: true, infected: 1 })).toMatchObject({ layers: ['infected1', 'burnt'], chip: '0' })
    expect([1, 2, 3, 4, 5, 9].map((infected) => look('9c', { infected })!.layers[0])).toEqual(['infected1', 'infected1', 'infected2', 'infected2', 'infected3', 'infected3'])
    expect(lookOf(cards('9c')[0], nobody, true)).toBeUndefined()
  })
  it('Sanguine cards are those of the suit, for as long as the Burden lasts', () => {
    const owner = { burdens: [{ id: 'corrupted' as const, stacks: 3, suit: 'cups' as const }], active: [] }
    expect(lookOf(cards('9c')[0], owner, true)).toMatchObject({ layers: ['corrupted'], chip: '', why: [{ text: 'Every turn, cards next to it lose 3, unless they are Cups.' }] })
    expect(look('9s', { bled: 3 }, owner)).toMatchObject({ layers: [], chip: '-3' })
  })
  it('a played hand shows which cards were Sanguine when they were played, and when they have fed', () => {
    const owner = { burdens: [{ id: 'corrupted' as const, stacks: 2, suit: 'cups' as const }], active: [] }
    const lying = (marks?: TableCard['marks']) => lookOf({ ...cards('9c')[0], ...(marks && { marks }) }, owner, false)
    expect(lying()).toBeUndefined()
    expect(lying({ thirst: 1 })).toMatchObject({ layers: ['corrupted'], why: [{ text: 'Next turn, cards next to it lose 2 once, unless they are Cups.' }] })
    expect(lying({ thirst: 2 })).toMatchObject({ layers: ['corrupted'], isDocile: true, why: [{ text: 'It has fed, and does nothing more.' }] })
    expect(renderToStaticMarkup(<OnCard look={lying({ thirst: 2 })} />)).toContain('is-docile')
  })
  it('Relic of Protection stops the losses, and the window says so', () => {
    const safe = { burdens: [], active: [{ id: 70 }] }
    expect(look('9c', { infected: 3, fire: true }, safe)).toMatchObject({ chip: '+2', why: [{ amount: '+2' }, { amount: '', text: 'A Ritual keeps this card from losing any points.' }] })
  })
  it('says the odds this player really has', () => {
    const says = (stacks: number) => burdenLines({ burdens: THEMES.map((id) => ({ id, stacks, ...(id === 'corrupted' && { suit: 'wands' as const }) })) }).map(({ amount, text }) => [amount, ...(text.match(/\d+%|take \d/g) ?? [])])
    expect(says(1)).toEqual([['', '18%'], ['', '10%'], ['', 'take 1'], ['', '8%', '25%'], ['', '20%']])
    expect(says(3)).toEqual([['x3', '42%'], ['x3', '24%'], ['x3', 'take 3'], ['x3', '19%', '35%'], ['x3', '48%']])
    expect(says(7)).toEqual([['x7', '65%'], ['x7', '36%'], ['x7', 'take 5'], ['x7', '29%', '45%'], ['x7', '60%']])
  })
  it('is drawn', () => {
    const html = renderToStaticMarkup(<><OnCard look={look('9c', { fire: true, cursed: 1 })} /><BurdenLines why={look('9c', { fire: true, cursed: 1 })!.why} /></>)
    expect(html).toMatch(/burden-hexed.*burden-fiery.*\+1/)
    expect(html).toContain('Changed into another card.')
  })
})
