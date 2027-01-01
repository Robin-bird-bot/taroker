import type { Seed } from '../../../engine/random'
import { constellation } from '../constellations'
import type { TarokerView } from '../view'
import { piles, playOut, rivalOutlook } from './ahead'
import { rivalsOf } from './judge'

/* How good a score is: the chance to win the round with it, and what that means for the game. */

/** How sure it is about its guess of a rival's score, in points. Nobody knows their Tarots. */
const BLUR = 9
/** What a hand that lies face down is probably worth. */
const HIDDEN = 30

/** Scores that each rival could end the round with. */
export function rivalScores(view: TarokerView, guesses: number, seed: Seed): number[][] {
  return rivalsOf(view).map((seat) => {
    const { score, handsLeft, discardsLeft, played } = view.players[seat]
    const now = score + played.filter(({ faceDown }) => faceDown).length * HIDDEN
    if (handsLeft === 0) return [now]
    const outlook = rivalOutlook(view, seat)
    return piles(outlook, guesses, seed + seat).map((pile) => now + playOut(outlook, pile, [], 0, handsLeft, discardsLeft))
  })
}

/** What a score is worth: more is better, unless the Constellation has a target. */
const rated = (target: number | undefined) => (score: number) => (target === undefined ? score : -Math.abs(score - target) * 2)

/** The chance to win the round with a score, from 0 to 1. `shifts` is what happens to everyone else's score on top of that, by seat. */
export function roundChance(view: TarokerView, rivals: number[][]): (score: number, shifts?: readonly number[]) => number {
  const { target } = constellation(view.constellation)
  const rate = rated(target)
  const seats = rivalsOf(view)
  const isOver = seats.map((seat) => view.players[seat].handsLeft === 0)
  const isFirm = view.players[view.you].tarotsInHand === 0
  const known = new Map<number, number>()
  const at = (score: number, shifts?: readonly number[]) => {
    const mine = rate(score)
    return rivals.reduce((chance, scores, i) => {
      const blur = isOver[i] ? (isFirm ? 1 : 2.5) : BLUR
      const shift = shifts?.[seats[i]] ?? 0
      return chance * (scores.reduce((sum, other) => sum + 1 / (1 + Math.exp(-(mine - rate(other + shift)) / blur)), 0) / scores.length)
    }, 1)
  }
  return (score, shifts) => {
    if (shifts) return at(score, shifts)
    const whole = Math.round(score)
    let chance = known.get(whole)
    if (chance === undefined) known.set(whole, (chance = at(whole)))
    return chance
  }
}

/** The chance to win the game for somebody who still needs `mine` rounds, when everyone is as likely to win each of them. */
export function gameChance(mine: number, others: readonly number[]): number {
  if (mine <= 0) return others.some((each) => each <= 0) ? 0.5 : 1
  if (others.some((each) => each <= 0)) return 0
  const key = `${mine} ${[...others].sort().join()}`
  const before = KNOWN.get(key)
  if (before !== undefined) return before
  const chance = (gameChance(mine - 1, others) + others.reduce((sum, _, i) => sum + gameChance(mine, others.map((each, at) => (at === i ? each - 1 : each))), 0)) / (others.length + 1)
  KNOWN.set(key, chance)
  return chance
}
const KNOWN = new Map<string, number>()

/** What is at stake in this round, as a part of the game. */
function stakeOf(mine: number, others: readonly number[]): number {
  const lost = others.map((_, i) => gameChance(mine, others.map((each, at) => (at === i ? each - 1 : each))))
  return gameChance(mine - 1, others) - lost.reduce((sum, each) => sum + each, 0) / Math.max(1, lost.length)
}
/** How much a round after this one counts, compared with this one. 0 when this one settles the game. */
export function laterCounts(view: TarokerView): number {
  const { players, you, settings, inRound, tiebreak, round } = view
  if (tiebreak > 0 || (settings.lastRound > 0 && round >= settings.lastRound)) return 0
  const needs = players.map(({ wins }) => Math.max(1, settings.wins - wins))
  const others = needs.filter((_, seat) => seat !== you)
  const now = stakeOf(needs[you], others)
  // Whoever wins this round, what is at stake in the next one.
  const next = inRound.map((winner) => {
    const after = needs.map((each, seat) => (seat === winner ? each - 1 : each))
    return after[winner] <= 0 ? 0 : stakeOf(after[you], after.filter((_, seat) => seat !== you))
  })
  return now <= 0 ? 1 : Math.min(1.5, next.reduce((sum, each) => sum + each, 0) / next.length / now)
}
