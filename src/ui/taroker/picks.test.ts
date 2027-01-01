import { describe, expect, it } from 'vitest'
import { chooseMove } from '../../games/taroker/bots'
import type { ConstellationId } from '../../games/taroker/constellations'
import { changeInHand } from '../../games/taroker/scoring'
import { playAction, taroker, type TarokerAction } from '../../games/taroker/rules'
import { TAROT_IDS, withPlayer, type TarokerState, type TarotId } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import { act, cards, hold, start, table } from '../../games/taroker/testing'
import { NOTHING, pickNext, planFor, type Selection } from './picks'
import { tableData } from './tableData'

/** Your turn, holding these. */
const yours = (text: string, tarots: TarotId[] = [], sky?: ConstellationId): TarokerState => ({ ...hold(start(3, 5, sky), 0, text, tarots), turn: 0 })
const view = (state: TarokerState) => taroker.viewFor(state, 0)
const picking = (picked: string[], more: Partial<Selection> = {}): Selection => ({ ...NOTHING, picked, ...more })
const dataOf = (state: TarokerState, picked: string[] = [], more: Partial<Selection> = {}) => tableData(view(state), picking(picked, more), [], false)

const cardsOf = ({ choice }: ReturnType<typeof dataOf>) => (choice?.of === 'cards' ? choice.cards : [])

describe('what can be picked together', () => {
  const state = yours('Kc Qs 9c 9w 2p', ['star', 'chariot', 'fool', 'judgement', 'devil', 'hanged-man'])
  const after = (picked: string[], id: string) => pickNext(view(state), picking(picked), id)
  it('cards go with cards, and with Tarots that can join a hand', () => {
    expect(after(['cups-9'], 'wands-9')).toEqual(['cups-9', 'wands-9'])
    expect(after(['cups-9', 'wands-9'], 'star')).toEqual(['cups-9', 'wands-9', 'star'])
    expect(after(['cups-9', 'star'], 'chariot')).toEqual(['cups-9', 'star', 'chariot'])
    expect(after(['cups-9', 'star'], 'cups-9')).toEqual(['star'])
  })
  it.each(['fool', 'judgement', 'hanged-man'])('%s stands alone', (id) => {
    expect(after(['cups-9', 'star'], id)).toEqual([id])
    expect(after([id], 'cups-9')).toEqual(['cups-9'])
    expect(after([id], 'star')).toEqual(['star'])
  })
  it('The Devil goes with the face cards he burns', () => {
    expect(after(['cups-9', 'cups-K', 'star'], 'devil')).toEqual(['cups-K', 'devil'])
    expect(after(['cups-K', 'devil'], 'swords-Q')).toEqual(['cups-K', 'devil', 'swords-Q'])
    expect(after(['cups-K', 'devil'], 'cups-9')).toEqual(['cups-K', 'cups-9'])
  })
  it('no Tarot can be picked under Crux', () => {
    const crux = yours('9c', ['star'], 'crux')
    expect(pickNext(view(crux), NOTHING, 'star')).toBe(null)
    expect(dataOf(crux).aimable).toEqual([])
    expect(dataOf(crux).hand.map(({ isMuted }) => !!isMuted)).toEqual([false, true])
  })
  it('under Crux Ascended each Tarot says how often it can still be used, and the log says when one stays away', () => {
    const before = withPlayer(yours('9c 2c', ['star', 'moon', 'fool'], 'crux-ascended'), 0, ({ sky }) => ({ sky: { ...sky, returned: { star: 3, moon: 1 } } }))
    expect(dataOf(before).hand.map(({ uses }) => uses)).toEqual([undefined, undefined, 1, 3, undefined])
    expect(dataOf(before).hand[2].name).toBe('The Star, one use left this round')
    const after = act(before, playAction(0, cards('9c'), undefined, ['star']))
    expect(dataOf(after).hand.some(({ name }) => name.startsWith('The Star'))).toBe(false)
    const said = (seat: number) => tableData(taroker.viewFor(after, seat), NOTHING, [], false).log.map(({ text }) => text)
    expect(said(0)).toContain('can use The Star again after the round')
    expect(said(1)).toContain('can use 1 Tarot again after the round')
  })
})

describe('what Play does', () => {
  const state = table(table(yours('Kc Qs 9c 9w', ['star', 'hermit', 'judgement', 'devil', 'hanged-man', 'wheel-of-fortune']), 1, 'Kp Kw'), 2, '7c')
  it('plays a Tarot that stands alone by itself', () => {
    expect(planFor(view(state), picking(['wheel-of-fortune']))).toMatchObject({ alone: 'wheel-of-fortune', problem: null })
    expect(dataOf(state, ['wheel-of-fortune'])).toMatchObject({ canPlay: true, canDiscard: false, prompt: { text: 'Wheel of Fortune', isDim: false }, aiming: null })
  })
  it('is off for one that has to be aimed, which shows where it can go', () => {
    expect(dataOf(state, ['judgement'])).toMatchObject({ canPlay: false, aiming: { from: 'judgement', targets: ['1-0', '2-0'] } })
    expect(dataOf(state, ['hermit']).aiming?.targets).toEqual(['2-0'])
    expect(dataOf(state, ['hanged-man']).aiming?.targets).toEqual(['seat-1', 'seat-2'])
  })
  it('sends the others along with the hand', () => {
    expect(planFor(view(state), picking(['cups-9', 'star', 'wands-9']))).toMatchObject({ along: ['star'], aimed: null, problem: null })
    expect(dataOf(state, ['cups-9', 'star', 'wands-9'])).toMatchObject({ canPlay: true, canDiscard: false, prompt: { note: 'with The Star' }, choices: [{ id: 'pair' }] })
    expect(dataOf(state, ['cups-9', 'star', 'wands-9']).aiming).toBe(null)
  })
  it('says why something cannot be done', () => {
    expect(dataOf(state, ['devil']).prompt.note).toBe('Pick face cards to burn with it')
    expect(dataOf(state, ['cups-9', 'wands-9', 'hermit'])).toMatchObject({ canPlay: false, prompt: { note: 'Only with a High Card' } })
    expect(dataOf(yours('9c', ['judgement']), ['judgement'])).toMatchObject({ aiming: { targets: [] }, prompt: { note: 'Nothing to put it on yet' } })
  })
  it('a Tarot dragged out can go on a hand, whatever else is picked', () => {
    expect(dataOf(state, ['cups-9', 'wands-9'], { held: 'star' }).aiming).toEqual({ by: 'tarot', from: 'star', targets: ['1-0', '2-0'] })
  })
  it('discarding nothing is the only way on with no cards left', () => {
    expect(dataOf(yours(''))).toMatchObject({ canPlay: false, canDiscard: true, prompt: { text: 'Your turn', note: 'No cards left. Discard to pass' } })
  })
})

it('offers exactly what the rules allow, for every Tarot', () => {
  const state = table(table(yours('Kc Qs 9c', [...TAROT_IDS]), 1, 'Kp Kw'), 2, '7c')
  for (const tarot of TAROT_IDS) {
    const burns = TAROTS[tarot].burnsFaces ? ['cups-K'] : []
    const plan = planFor(view(state), picking([tarot, ...burns]))
    const works = (more: Partial<Extract<TarokerAction, { type: 'tarot' }>>) => taroker.applyAction(state, { type: 'tarot', seat: 0, tarot, ...more }).ok
    if (plan.alone) expect([tarot, plan.problem === null]).toEqual([tarot, works({})])
    const hands = [[1, 0], [2, 0]].filter(([seat, hand]) => works({ on: { seat, hand }, ...(burns.length > 0 && { cards: burns }) })).map(([seat, hand]) => ({ seat, hand }))
    const players = [0, 1, 2].filter((at) => works({ at }))
    if (!plan.alone) expect(plan.aimed).toEqual({ tarot, hands, players })
  }
})

describe('what a Tarot asks', () => {
  it('shows you the cards, and nobody else', () => {
    const asked = act(yours('Kc 2p', ['magician', 'death']), { type: 'tarot', seat: 0, tarot: 'magician' })
    const data = dataOf(asked)
    expect(data.choice).toMatchObject({ worker: { name: 'The Magician' }, pick: 'take' })
    expect(cardsOf(data)).toHaveLength(4)
    expect(data).toMatchObject({ canPlay: false, canDiscard: false, aimable: [], spoken: expect.stringContaining('Your choice') })
    expect(tableData(taroker.viewFor(asked, 1), NOTHING, [], false).choice).toBe(null)
  })
  it('one card stands for each rank', () => {
    const asked = act(yours('Kc Ks 2p *', ['justice']), { type: 'tarot', seat: 0, tarot: 'justice' })
    expect(cardsOf(dataOf(asked)).map(({ name }) => name)).toEqual(['Kings', '2s'])
  })
  it('High Priestess shows three in a row, and any can be crossed out', () => {
    const asked = act(yours('Kc', ['high-priestess']), { type: 'tarot', seat: 0, tarot: 'high-priestess' })
    expect(dataOf(asked).choice).toMatchObject({ pick: 'cross', perRow: 3 })
  })
})

describe('what a Constellation does to a card in your hand', () => {
  it.each<[ConstellationId, string, number]>([
    ['aries', '3p', -3],
    ['ursa-major', '7p', -2],
    ['ursa-major', '2p', -2],
    ['andromeda', 'Kp', 0],
    ['orion', '*', 0],
  ])('%s and %s', (sky, card, change) => {
    expect(changeInHand(cards(card)[0], sky)).toBe(change)
  })
})

it('says who did what with a Tarot, in the log and on the table', () => {
  let state = table(yours('Kc 9c', ['judgement', 'hanged-man', 'death']), 1, 'Kp Kw')
  const at = state.log.length
  state = act(state, { type: 'tarot', seat: 0, tarot: 'judgement', on: { seat: 1, hand: 0 } })
  expect(dataOf(state).message).toBe("You played Judgement on Ash's Pair")
  expect(dataOf(state).newest).toBe('1-0')
  expect(dataOf(state).players[0].hands[0]).toMatchObject({ mood: 0, extras: [{ name: 'Judgement' }] })
  state = act(state, { type: 'tarot', seat: 0, tarot: 'hanged-man', at: 1 })
  expect(dataOf(state).message).toBe('You played The Hanged Man on Ash')
  expect(dataOf(state).log.slice(at).map(({ text }) => text)).toHaveLength(2)
  // Nothing in a whole game's log names a card that was hidden.
  while (state.phase === 'playing') state = act(state, chooseMove(taroker.viewFor(state, taroker.waitingFor(state)[0])))
  for (const line of dataOf(state).log) expect(line.text).not.toMatch(/ of (Cups|Swords|Wands|Pentagrams)/)
})
