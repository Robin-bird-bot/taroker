import type { Seed } from '../../../engine/random'
import type { Seat } from '../../../engine/turns'
import { handSizeOf, handsPerTurn } from '../drawing'
import { taroker, type TarokerAction } from '../rules'
import { tarotOf, type HeldTarot, type TarokerState } from '../state'
import { fullScore, tableHands, tarotRefusal, type TarokerView } from '../view'
import { outlook, playOut, type Outlook } from './ahead'
import { costOfTarot, MEASURED } from './burdens'
import { guess } from './guess'
import { handsNow, highest, rivalsOf, rulesOf } from './judge'
import type { Mind } from './levels'
import { quickAnswer } from './picking'
import { mixed } from './quick'
import type { Worths } from './terms'
import { ALONE } from './themed'

/*
 * Whether a Tarot that is played by itself is worth it now. It is played on a few complete guesses of the table, by the
 * rules, and the rest of the round is imagined with and without it.
 */

/** A little round for each of a few piles of cards to come. Always the same ones, so that two positions compare fairly. */
function expect(state: TarokerState, seat: Seat, worths: Worths, piles: number, seed: Seed): number[] {
  const player = state.players[seat]
  const size = handSizeOf(player, state)
  const view: Outlook = outlook(player.hand.filter((card) => card.marks?.blind === undefined), player.draw, worths, size, handsPerTurn(player), 0)
  const now = fullScore(player, tableHands(player, state))
  const cards = view.hand.map((_, i) => i)
  const extra = state.turn === seat ? 0 : player.extraDraws
  return Array.from({ length: piles }, () => {
    let pile: number[]
    ;[pile, seed] = mixed(view.first, view.end, size * 4, seed)
    const start = extra > 0 ? [...cards, ...pile.slice(0, extra)] : cards
    return now + playOut(view, pile, start, extra, player.handsLeft, player.discardsLeft)
  })
}
const PILES = 5
/** After so many guesses it stops with those that do not look worth it. */
const FIRST = 3
/** And never more than about so many guesses in one move. */
const ENOUGH = 18

export interface Tried {
  held: HeldTarot
  /** How much better it is to play it, as `good` measures. */
  gain: number
  at?: Seat
}

/**
 * Tries every Tarot that is played by itself. `good` says how good it is to have so many points more at the end, with
 * so many more or fewer for the others, and `enough` what a Tarot has to bring.
 */
export function tryAlone(view: TarokerView, mind: Mind, worths: Worths, rivalWorths: (seat: Seat) => Worths, good: (points: number, shifts?: readonly number[]) => number, seed: Seed, enough: number): Tried[] {
  const { you } = view
  const rivals = rivalsOf(view).filter((seat) => view.players[seat].handsLeft > 0)
  // With many at the table, only those with the most points are worth aiming at.
  const aims = highest(rivals, (seat) => view.players[seat].score).slice(0, 2)
  const wanted = view.tarots.flatMap((held): { held: HeldTarot; at?: Seat }[] => {
    const { play } = rulesOf(held)
    if (play === 'player') return aims.filter((at) => !tarotRefusal(view, held, { at })).map((at) => ({ held, at }))
    return play === 'alone' && !tarotRefusal(view, held) ? [{ held }] : []
  })
  // Two of the same need only one try.
  const list = wanted.filter(({ held, at }, i) => wanted.findIndex((each) => tarotOf(each.held) === tarotOf(held) && each.at === at) === i)
  if (list.length === 0) return []
  // With many to try there is less time for each.
  const tries = Math.max(FIRST, Math.min(mind.tries, Math.round(ENOUGH / list.length)))
  const begun = view.players[you].score
  const none = view.players.map(() => 0)
  const mine = (state: TarokerState, i: number) => expect(state, you, worths, PILES, seed + i * 31)
  const theirs = (state: TarokerState, seat: Seat, i: number) => mean(expect(state, seat, rivalWorths(seat), 2, seed + i * 37 + seat))
  /** The same table without the Tarot, once for each guess. */
  const starts: { state: TarokerState; totals: number[]; rivals: (number | undefined)[] }[] = []
  const startAt = (i: number) => {
    if (!starts[i]) {
      const state = guess(view, seed + i * 104729)
      starts[i] = { state, totals: mine(state, i), rivals: [] }
    }
    return starts[i]
  }
  return list.map(({ held, at }): Tried => {
    const price = costOfTarot(view, held, MEASURED) * mind.point
    const before: number[][] = []
    const after: number[][] = []
    const shifts = [...none]
    let more = 0
    let gain = 0
    for (let i = 0; i < tries; i++) {
      const start = startAt(i)
      const end = settle(start.state, { type: 'tarot', seat: you, tarot: held, ...(at !== undefined && { at }) }, worths)
      if (!end || end.soFar.double || end.soFar.chain || end.soFar.trance || end.soFar.empress) {
        // Those that change what a turn is cannot be imagined so simply.
        const points = ALONE[tarotOf(held)]?.(view, handsNow(view)[0]?.total ?? 0) ?? 0
        return { held, gain: points * mind.point - price }
      }
      for (const seat of rivals) {
        const [old, now] = [start.state.players[seat], end.players[seat]]
        if (old.hand === now.hand && old.draw === now.draw && old.played === now.played) continue
        shifts[seat] += theirs(end, seat, i) - (start.rivals[seat] ??= theirs(start.state, seat, i))
      }
      before.push(start.totals)
      after.push(mine(end, i))
      more += end.players[you].tarots.length - start.state.players[you].tarots.length + 1
      const count = i + 1
      if (count !== FIRST && count !== tries) continue
      const change = shifts.map((sum) => sum / count)
      const goodness = (all: number[][], by: readonly number[]) => mean(all.flatMap((totals) => totals.map((total) => good(total - begun, by))))
      gain = goodness(after, change) - goodness(before, none) + (more / count) * mind.thrift * mind.point - price
      if (gain < enough - 4 * mind.point) break
    }
    return { held, at, gain }
  })
}
const mean = (list: readonly number[]) => list.reduce((sum, each) => sum + each, 0) / Math.max(1, list.length)

/** Does something and answers whatever is asked. Null when the rules do not allow it. */
function settle(state: TarokerState, action: TarokerAction, worths: Worths): TarokerState | null {
  let result = taroker.applyAction(state, action)
  for (let asked = 0; result.ok && result.state.pending && asked < 8; asked++) {
    const { pending } = result.state
    result = taroker.applyAction(result.state, { type: 'choose', seat: pending.seat, ...quickAnswer(taroker.viewFor(result.state, pending.seat), worths) })
  }
  return result.ok ? result.state : null
}
