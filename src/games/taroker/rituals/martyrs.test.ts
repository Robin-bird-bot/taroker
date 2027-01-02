import { describe, expect, it } from 'vitest'
import type { TarokerState } from '../state'
import { handsNow } from '../bots/judge'
import { constellation, CONSTELLATION_IDS } from '../constellations'
import { viewFor } from '../view'
import { keyOf } from '../cards'
import { newSkies } from '../skies'
import { act, hold, holdRituals, lay, throughAltar, withThemes } from '../testing'
import { createGame, playAction, taroker, type TarokerAction } from '../rules'
import { STANDARD } from '../settings'

/* Tome of Martyrs is one more hand, or one more discard, on top of whatever else there is: for every number of hands in the settings
   and under every Constellation, whenever a King is thrown. */

const ME = 0
const all = Array.from({ length: 6 }, (_, i) => i + 1)

/** My first turn of a round with the Tome in play. */
function begin(hands: number, discards: number, sky: (typeof CONSTELLATION_IDS)[number]): TarokerState {
  const game = withThemes(createGame(['You', 'Ash'], 7, { ...STANDARD, hands, discards }, [sky]))
  const state = holdRituals({ ...game, round: 3, skies: newSkies(Array(40).fill(sky)), dealer: 0, turn: 0 }, ME, [84])
  // Under some Constellations nobody is asked what to play.
  return state.phase === 'rituals' ? throughAltar(lay(state, ME, 84)) : state
}
/** What anybody does who only wants to get on: answer what is asked, and play as few cards as the Constellation allows, or discard one first. */
function next(state: TarokerState, seat: number, wantsDiscards: boolean): TarokerState {
  const { pending, players } = state
  if (pending) return act(state, { type: 'choose', seat, picks: pending.type === 'pick' ? pending.options.slice(0, pending.min) : [] })
  const { hand, discardsLeft } = players[seat]
  const toss: TarokerAction = { type: 'discard', seat, cards: hand.slice(0, 1).map(keyOf) }
  const view = viewFor(state, seat)
  const plays = handsNow(view).toSorted((a, b) => a.cards.length - b.cards.length).slice(0, 1).map(({ cards, hand }) => playAction(seat, cards.map(({ card }) => card), hand))
  const blind = view.blind.slice(0, 1).map(({ key }): TarokerAction => ({ type: 'play', seat, cards: [key] }))
  const all: TarokerAction[] = [...(wantsDiscards && seat === ME && discardsLeft > 0 ? [toss] : []), ...plays, ...blind, toss, { type: 'done', seat }]
  for (const action of all) {
    const result = taroker.applyAction(state, action)
    if (result.ok) return result.state
  }
  throw new Error(`Stuck under ${state.constellation}`)
}
/** Without one that was only lent, because nothing in the hand could be played. */
const discardsOf = ({ players, turn, soFar }: TarokerState) => players[ME].discardsLeft - (turn === ME && soFar.helped ? 1 : 0)
type Moment = 'first' | 'lastHand' | 'noDiscards'
/** Plays the round and throws these Kings at that moment. Says what became of the hands and the discards they gave. */
function play(start: TarokerState, kings: string[], moment: Moment): string | null {
  let state = start
  let isThrown = false
  for (let step = 0; step < 400 && state.phase !== 'roundEnd' && state.phase !== 'gameOver'; step++) {
    const [seat] = taroker.waitingFor(state)
    if (seat === undefined) break
    const me = state.players[ME]
    const isNow = moment === 'first' || (moment === 'lastHand' ? me.handsLeft === 1 : me.discardsLeft === 0)
    if (!isThrown && state.turn === ME && !state.pending && state.soFar.hands === 0 && isNow) {
      isThrown = true
      // Flushes of every suit, so that something can be played under every Constellation, before and after.
      state = hold(state, ME, 'Kp Kw Kc Ks 2p 4p 6p 8p 10p')
      const had = state.players[ME]
      for (const king of kings) state = act(state, { type: 'power', seat: ME, ritual: 84, cards: [king] })
      const now = state.players[ME]
      const hands = kings.filter((king) => /pentagrams|wands/.test(king)).length
      if (now.handsLeft - had.handsLeft !== hands || now.discardsLeft - had.discardsLeft !== kings.length - hands) return 'did not come'
      continue
    }
    const was = state.players[ME]
    const before = discardsOf(state)
    const isMine = seat === ME
    state = next(state, seat, moment === 'noDiscards')
    const now = state.players[ME]
    // From here on they only go by being used, one at a time. Having run out of cards is the one exception.
    const isOut = now.handsLeft === 0 && now.draw.length === 0
    if (!isOut && isThrown && (was.handsLeft - now.handsLeft > (isMine ? 1 : 0) || before - discardsOf(state) > (isMine ? 1 : 0))) return `were lost in step ${step}`
  }
  return isThrown || moment === 'noDiscards' ? null : 'could not be used'
}

describe('Tome of Martyrs gives one more, and it stays until it is used', () => {
  // There are no Rituals under an Eclipse, and a race has rules of its own: see the tests for the Constellations.
  const skies = CONSTELLATION_IDS.filter((sky) => sky !== 'eclipse' && constellation(sky).race === undefined)
  it.each(all)('with %i hands in the settings, under every Constellation', (hands) => {
    const wrong: string[] = []
    for (const sky of skies) for (const discards of [0, 2]) {
      const start = begin(hands, discards, sky)
      for (const moment of ['first', 'lastHand', 'noDiscards'] as const) {
        for (const kings of [['pentagrams-K'], ['wands-K', 'pentagrams-K'], ['cups-K', 'swords-K']]) {
          const problem = play(start, kings, moment)
          if (problem) wrong.push(`${sky}, ${hands} hands, ${discards} discards, ${moment}, ${kings.join(' and ')}: ${problem}`)
        }
      }
    }
    expect(wrong).toEqual([])
  })
})
