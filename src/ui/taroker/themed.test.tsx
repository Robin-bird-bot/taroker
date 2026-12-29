import { existsSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { playAction, taroker } from '../../games/taroker/rules'
import { withPlayer, type TarokerState, type TarotId } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import { act, cards, choose, hold, myTurn, refusal, stack, table, useTarot } from '../../games/taroker/testing'
import { stacksOf, THEMED_IDS, themeOf } from '../../games/taroker/themes'
import { Card } from '../cards/Card'
import { screenFor, SHAPES, type Shape } from '../table/screen'
import { comesTo } from './choices'
import { rivalPlays } from './dev/tries'
import { Choice } from './layouts/Choice'
import { NOTHING } from './picks'
import { logLines, message } from './said'
import { tableData } from './tableData'
import { burdenName, tarotCard, tarotName } from './words'

const [ME, ASH, VESPER] = [0, 1, 2]
const SCREENS = { computer: screenFor(1440, 900), sideways: screenFor(667, 331), upright: screenFor(375, 640) }
const viewOf = (state: TarokerState, seat = ME) => taroker.viewFor(state, seat)
const dataOf = (state: TarokerState, seat = ME, picked: string[] = []) => tableData(viewOf(state, seat), { ...NOTHING, picked }, [], false)

/** Your turn, with hands on the table everywhere, cards to draw and to take back, and this Tarot in your hand. */
function ready(id: TarotId): TarokerState {
  const mine = id === 'fiery-lovers' ? table(myTurn(), ME, 'Aw Ac') : myTurn()
  let state = table(table(table(table(mine, ME, 'Ks Kc'), ME, '9s 8s 7w 6c 5p'), ASH, id === 'corrupted-fool' ? 'Qs *' : 'Qs Qw'), VESPER, 'Js Jc')
  state = stack(hold(state, ME, 'Kp 9c Qp 3s 3c Jw 10s 10c', [id]), ME, '8p 6w 2s Kw 9w 4s 4w 5s')
  const next = withPlayer(state, ME, ({ draw }) => ({ discards: draw.slice(-4), draw: draw.slice(0, -4), handsLeft: 3 }))
  return { ...next, soFar: { ...next.soFar, discards: 4 } }
}
function played(id: TarotId): TarokerState {
  let state = ready(id)
  // This one asks after the last turn of the round.
  if (id === 'hexed-hierophant') state = [ME, ASH, VESPER].reduce((next, seat) => withPlayer(next, seat, () => ({ handsLeft: seat === ME ? 1 : 0 })), state)
  state = TAROTS[id].play === 'alone' ? useTarot(state, id) : useTarot(state, id, TAROTS[id].mine ? ME : ASH, id === 'hexed-hierophant' ? 1 : 0)
  // These two ask when a hand has been played.
  return ['hexed-hierophant', 'plagued-hermit'].includes(id) ? act(state, playAction(ME, cards('3s 3c'))) : state
}
const LAST = ['stop', 'drawn', 'old']
/** Answers whatever it asks, and gives each question it came to. */
function answered(id: TarotId): { asked: TarokerState[]; done: TarokerState } {
  const asked: TarokerState[] = []
  let state = played(id)
  while (state.pending && asked.length < 9) {
    asked.push(state)
    const { pending } = state
    if (pending.type !== 'pick') throw new Error(`${id} asks for something else`)
    const last = pending.options.filter((option) => LAST.includes(option))
    // The Tower wants cards that go with a King.
    state = choose(state, ...(id === 'corrupted-tower' ? ['pentagrams-K'] : last.length > 0 ? last : pending.options.slice(0, Math.max(pending.min, 1))))
  }
  return { asked, done: state }
}

describe('every themed Tarot', () => {
  it.each(THEMED_IDS)('%s: its card has its picture, its text and the Burden it leaves', (id) => {
    const card = tarotCard(id)
    const { short, themed } = card
    const { burden, stacks } = themed!
    expect([card.themed!.theme, burden, stacks]).toEqual([themeOf(id), burdenName(themeOf(id)!), stacksOf(id)])
    expect(existsSync(`public/art/themed/${id}.png`)).toBe(true)
    const html = renderToStaticMarkup(<Card item={{ kind: 'tarot', id, tarot: card } as never} game="taroker" />)
    expect(html).toContain(`${burden} x${stacks}`)
    expect(short.length).toBeGreaterThan(10)
  })
  it.each(THEMED_IDS)('%s: says what it did, to everyone', (id) => {
    const { done } = answered(id)
    for (const seat of [ME, ASH, VESPER]) {
      const view = viewOf(done, seat)
      const lines = logLines(view).map((line) => JSON.stringify(line))
      expect(lines.some((line) => line.includes(tarotName(id)))).toBe(true)
      expect([...lines, message(view)].join()).not.toMatch(/undefined|NaN|\[object|null null/)
    }
  })
  it.each(THEMED_IDS)('%s: can be tried in the Test panel, played by somebody else', (id) => {
    const tried = rivalPlays(table(myTurn(), ME, 'Ks Kc'), id)
    expect(tried.log.at(-1)).toBeTruthy()
    expect(tried.log.some((entry) => entry.type === 'tarot' && entry.tarot === id)).toBe(true)
  })
})

const ASKING = THEMED_IDS.filter((id) => answered(id).asked.length > 0)
describe('what a themed Tarot asks', () => {
  it('is asked by the ones that need something from you', () => {
    expect(THEMED_IDS.filter((id) => !ASKING.includes(id)).map(tarotName).join(', ')).toMatchInlineSnapshot(`"Fiery Justice, Fiery Emperor, Fiery Chariot, Fiery Fool, Celestial Hermit, Celestial Empress, Celestial Fool, Corrupted Justice, Corrupted Hanged Man, Corrupted Strength, Corrupted Temperance, Corrupted Fool, Plagued Justice, Plagued World, Plagued Chariot, Plagued Death, Hexed Justice, Hexed Star, Hexed Fool"`)
  })
  it.each(ASKING)('%s: laid out on every screen, and only for you', (id) => {
    const ids = new Set<string>()
    const { asked } = answered(id)
    for (const state of asked) {
      const { pending } = state
      if (pending?.type !== 'pick') throw new Error('no question')
      const { choice, aiming } = dataOf(state)
      const worker = choice?.worker ?? aiming?.worker
      expect(worker).toMatchObject({ name: tarotName(id) })
      expect(worker!.wants.length).toBeGreaterThan(5)
      // Others see that they have to wait, and nothing of what there is to choose from.
      expect(dataOf(state, ASH)).toMatchObject({ choice: null })
      expect(viewOf(state, ASH).pending).toMatchObject({ options: [], cards: [], memo: [] })
      if (!choice) {
        expect(aiming!.targets).toHaveLength(pending.options.length)
        continue
      }
      ids.add(choice.id)
      for (const shape of Object.keys(SHAPES) as Shape[]) {
        const html = renderToStaticMarkup(<Choice choice={choice} screen={SCREENS[shape]} ready onAnswer={() => {}} comesTo={() => null} />)
        for (const option of pending.options) expect(html).toMatch(new RegExp(`data-(choice|offer|ritual)="${option}"`))
      }
    }
    // Each question is a new one, so nothing stays picked from the last.
    expect(ids.size).toBe(asked.filter((state) => dataOf(state).choice).length)
  })
  it('Corrupted Tower says what the cards would make, and which are no good', () => {
    const state = played('corrupted-tower')
    const told = (...picks: string[]) => comesTo(viewOf(state), picks)
    expect([told(), told('pentagrams-K')?.isNo, told('pentagrams-K', 'cups-9')?.isNo]).toEqual([null, false, true])
    expect(told('pentagrams-K')?.text).toContain('Pair')
    // The rules say the same.
    expect(refusal(state, { type: 'choose', seat: ME, picks: ['pentagrams-K', 'cups-9'] })).not.toBe(null)
    expect(refusal(state, { type: 'choose', seat: ME, picks: ['pentagrams-K'] })).toBe(null)
  })
})

it('a Tarot that swaps back has a button of its own', () => {
  // It took the place of a Queen of Ash's, who holds another.
  const { done } = answered('plagued-fool')
  const theirs = { ...hold(done, ASH, 'Qc 4c'), turn: ASH }
  expect(dataOf(theirs, ASH, ['cups-Q']).powers).toMatchObject([{ id: 'plagued-fool', theme: 'plagued' }])
  expect(dataOf(theirs, ASH, ['cups-4']).powers).toEqual([])
  expect(dataOf(theirs, ASH).powers).toEqual([])
})
