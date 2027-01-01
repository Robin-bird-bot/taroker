import { STAND_IN, type Brain } from '../../../engine/brains'
import { random, type Seed } from '../../../engine/random'
import { constellation, isLimited } from '../constellations'
import { having } from '../rituals'
import { canPlayMore, discardAction, playAction, type TarokerAction } from '../rules'
import type { TarokerView } from '../view'
import { handsPerTurn } from '../drawing'
import type { HandScore } from '../scoring'
import { laterCounts, rivalScores, roundChance } from './chances'
import { canWait, finishWith } from './finish'
import { weigh } from './hands'
import { GOOD_ENOUGH, handsNow, myWorks, rulesOf, valueOf } from './judge'
import { mindOf, type Mind } from './levels'
import { powerMove } from './powers'
import { bestPlan, tarotForCards, tarotForTable, type Plan } from './tarots'
import { chooseMove, inTheDark, keysOf, PATIENCE } from '.'

/* A computer player with a mind of its own: how well it thinks, how it likes to play, and what it has noticed. */

/** Plain data, kept beside the game and never in it. */
export interface Memory {
  brain: Brain
  /** For whatever it leaves to chance. */
  seed: Seed
}
export const newMemory = (seed: Seed, brain: Brain = STAND_IN): Memory => ({ brain, seed })
/** Takes in how things stand now. */
export const watch = (memory: Memory, _view: TarokerView): Memory => memory
/** What it does now. If anything goes wrong, the simple player moves. */
export const think = (view: TarokerView, memory: Memory): { action: TarokerAction; memory: Memory } => thinkAs(view, memory, mindOf(memory.brain))

/** The same for a mind that is in no list, as in training. */
export function thinkAs(view: TarokerView, memory: Memory, mind: Mind): { action: TarokerAction; memory: Memory } {
  const [, seed] = random(memory.seed)
  const next = { ...memory, seed }
  try {
    return { action: decide(view, mind, seed), memory: next }
  } catch (problem) {
    if (THROWS.on) throw problem
    return { action: chooseMove(view), memory: next }
  }
}
/** Training and tests want to hear about mistakes instead. */
export const THROWS = { on: false }

function decide(view: TarokerView, mind: Mind, seed: Seed): TarokerAction {
  const { you: seat, hand, pending, phase, soFar, players, tarots } = view
  if (pending || phase !== 'playing') return chooseMove(view)
  const me = players[seat]
  const isUsual = soFar.hands === 0 && !soFar.chain && !soFar.trance && !soFar.double && !soFar.empress && hand.length > 0 && !isLimited(view.constellation) && !canPlayMore({ ...view, turn: seat })
  if (!isUsual) return chooseMove(view)
  const power = powerMove(view)
  if (power) return power
  const isLate = me.turns > view.handsPerRound + view.discardsPerRound + PATIENCE
  // Tarots that can wait are not even looked at before the last turn.
  const now = mind.waits ? { ...view, tarots: tarots.filter((held) => !canWait(view, held)) } : view
  const helper = isLate ? null : tarotForCards(now, GOOD_ENOUGH)
  if (helper) return { type: 'tarot', seat, ...helper }

  const { target } = constellation(view.constellation)
  const chance = mind.rivals > 0 ? roundChance(view, rivalScores(view, 12, seed)) : null
  const good = (points: number, shifts?: readonly number[]) => {
    const plain = (target === undefined ? me.score + points : valueOf(view, me.score + points, 0)) * mind.point
    return chance ? mind.rivals * chance(me.score + points, shifts) + (1 - mind.rivals) * plain : plain
  }
  const [best] = weigh(view, mind, seed, good, mind.point, me.discardsLeft > 0 && !isLate)
  if (!best) return chooseMove(view)
  const isLast = me.handsLeft <= handsPerTurn(me)
  if (best.play && mind.waits && isLast && !isLate) {
    const later = laterCounts(view)
    const price = () => mind.thrift * mind.point * later
    const everyones = (shifts: readonly number[]) => good(shifts[seat], shifts)
    const ends = lastHands(view, best.play).map((each) => finishWith(view, each, mind, everyones, price))
    const end = ends.reduce((top, each) => (each.value > top.value + 1e-9 ? each : top))
    if (end.first) return { type: 'tarot', seat, ...end.first }
    return playIt(view, { hand: end.hand, tarots: end.tarots, total: 0, worth: 0 })
  }
  const toss = best.play ? [] : best.gone
  const plan: Plan = best.play ? bestPlan(now, best.play) : { ...bestPlan(now), tarots: [] }
  const aimed = isLate ? null : tarotForTable(now, plan, toss)
  if (aimed) return { type: 'tarot', seat, ...aimed }
  return toss.length > 0 ? discardAction(seat, toss) : playIt(view, plan)
}
/** What the last hand could be: the best ones, and the best single card, which some Tarots are only for. */
function lastHands(view: TarokerView, best: HandScore): HandScore[] {
  const all = handsNow(view)
  const single = view.tarots.some((held) => rulesOf(held).highCardOnly) ? all.find(({ hand }) => hand === 'high-card') : undefined
  return [...new Set([best, ...all.slice(0, 3), ...(single ? [single] : [])])]
}
function playIt(view: TarokerView, plan: Plan): TarokerAction {
  const { you: seat, tarots } = view
  const hides = plan.tarots.length === 0 && tarots.length < 3 && having(myWorks(view), 'faceDown').length > 0
  const cards = plan.hand.cards.map(({ card }) => card)
  const dark = inTheDark(view, plan)
  if (dark.length > 0) return { type: 'play', seat, cards: [...keysOf(cards), ...dark], ...(plan.tarots.length > 0 && { tarots: plan.tarots }), ...(hides && { faceDown: true }) }
  return playAction(seat, cards, plan.hand.hand, plan.tarots, hides)
}
