import { STAND_IN, type Brain } from '../../../engine/brains'
import { random, type Seed } from '../../../engine/random'
import { constellation, isLimited } from '../constellations'
import { having } from '../rituals'
import { canPlayMore, discardAction, playAction, type TarokerAction } from '../rules'
import type { RitualId } from '../state'
import type { TarokerView } from '../view'
import { handsPerTurn } from '../drawing'
import type { HandScore } from '../scoring'
import { laterCounts, rivalScores, roundChance } from './chances'
import { canWait, finishWith } from './finish'
import { altarMove, STAYS, worthNow } from './altar'
import { isPlain, worthAhead } from './altarAhead'
import { weigh } from './hands'
import { quickAnswer } from './picking'
import { comeBack, GOOD_ENOUGH, handsNow, myWorks, rulesOf, valueOf } from './judge'
import { bent, keeps, mindOf, type Mind } from './levels'
import { powerMove } from './powers'
import { worthsFor, type Worths } from './terms'
import { tryAlone, type Tried } from './trying'
import type { Seat } from '../../../engine/turns'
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
/** For measuring only: who wants to know what was tried. */
export const LISTEN: { tried?: (view: TarokerView, tried: Tried[], price: number) => void } = {}

function decide(view: TarokerView, mind: Mind, seed: Seed): TarokerAction {
  const { you: seat, hand, pending, phase, soFar, players, tarots } = view
  if (phase === 'rituals' && !pending) {
    const worth = mind.altar ? worthAhead(view, seed, Math.min(mind.guesses, 40)) : (id: RitualId) => worthNow(view, id)
    // Some like what helps their own hands, others what gets in everybody's way.
    return altarMove(view, (id) => worth(id) * (1 + bent(mind, isPlain(id) ? 'ownHand' : 'attackOthers')), STAYS, mind.picky * (1 + 4 * Math.max(0, bent(mind, 'rituals'))))
  }
  if (pending && mind.tries > 0) return { type: 'choose', seat, ...quickAnswer(view, worthsFor(view)) }
  if (pending || phase !== 'playing') return chooseMove(view)
  const me = players[seat]
  const isUsual = soFar.hands === 0 && !soFar.chain && !soFar.trance && !soFar.double && !soFar.empress && hand.length > 0 && !isLimited(view.constellation) && !canPlayMore({ ...view, turn: seat })
  if (!isUsual) return chooseMove(view)
  const power = powerMove(view)
  if (power) return power
  const isLate = me.turns > view.handsPerRound + view.discardsPerRound + PATIENCE
  const { target } = constellation(view.constellation)
  const rivals = mind.rivals > 0 ? rivalScores(view, 12, seed) : null
  // How much it enjoys it when others lose points.
  const hits = 1 + bent(mind, 'attackOthers')
  const goodWith = (chance: ReturnType<typeof roundChance> | null) => (points: number, shifts?: readonly number[]) => {
    const plain = (target === undefined ? me.score + points : valueOf(view, me.score + points, 0)) * mind.point
    return chance ? mind.rivals * chance(me.score + points, shifts && shifts.map((shift, other) => (other === seat ? shift : shift * hits))) + (1 - mind.rivals) * plain : plain
  }
  const good = goodWith(rivals && roundChance(view, rivals))
  const price = comeBack(view) ? 0.5 * mind.point : mind.thrift * mind.point * laterCounts(view)
  // Tarots that can wait are not even looked at before the last turn.
  const now = mind.waits ? { ...view, tarots: tarots.filter((held) => !canWait(view, held)) } : view
  if (!isLate && mind.tries > 0) {
    const known = new Map<Seat, Worths>()
    const worthsOf = (other: Seat) => known.get(other) ?? known.set(other, worthsFor(view, other)).get(other)!
    const tried = tryAlone(view, mind, worthsFor(view), worthsOf, good, seed, price)
    LISTEN.tried?.(view, tried, price)
    const [first] = tried.filter(({ gain, at }) => gain > price * keeps(mind, at !== undefined)).sort((a, b) => b.gain - a.gain)
    if (first) return { type: 'tarot', seat, tarot: first.held, ...(first.at !== undefined && { at: first.at }) }
  }
  const helper = isLate || mind.tries > 0 ? null : tarotForCards(now, GOOD_ENOUGH)
  if (helper) return { type: 'tarot', seat, ...helper }

  const [best] = weigh(view, mind, seed, good, mind.point, me.discardsLeft > 0 && !isLate)
  if (!best) return chooseMove(view)
  const isLast = me.handsLeft <= handsPerTurn(me)
  if (best.play && mind.waits && isLast && !isLate) {
    const atEnd = goodWith(rivals && roundChance(view, rivals, 0))
    const everyones = (shifts: readonly number[]) => atEnd(shifts[seat], shifts)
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

/** How many moves are ranked at most. */
const RANKED = 5
/**
 * The moves it thinks best for the move it has to make now, the best first, each with its chance to win the round. None
 * when there is nothing to rank: at the altar, and when a card asks something.
 */
export function bestMoves(view: TarokerView, memory: Memory): { action: TarokerAction; worth: number }[] {
  try {
    const { you: seat, hand, pending, phase, turn } = view
    if (pending || phase !== 'playing' || turn !== seat || hand.length === 0) return []
    const mind = mindOf(memory.brain)
    const { action } = think(view, memory)
    const me = view.players[seat]
    const [, seed] = random(memory.seed)
    const chance = roundChance(view, rivalScores(view, 12, seed))
    const options = weigh(view, mind, seed, (points) => mind.rivals * chance(me.score + points) + (1 - mind.rivals) * (me.score + points) * mind.point, mind.point)
    if (options.length === 0) return [{ action, worth: 0 }]
    // Chances for its favourite, and from there down by how much less it likes the others.
    const top = mean(options[0].totals.map((points) => chance(me.score + points)))
    const rounded = (worth: number) => Math.round(Math.min(1, Math.max(0, worth)) * 1000) / 1000
    // Some were left behind after a quick look, which may have been a lucky one. They never come before those that were not.
    let lowest = 1
    const list = options.map(({ play, gone, value }) => ({ action: play ? playIt(view, { hand: play, tarots: [], total: 0, worth: 0 }) : discardAction(seat, gone), worth: (lowest = Math.min(lowest, rounded(top + value - options[0].value))) }))
    // What it really does may have Tarots with it, or be one by itself.
    const isSame = (other: TarokerAction) => cardsIn(other) === cardsIn(action)
    return [{ action, worth: rounded(top) }, ...list.filter((each) => !isSame(each.action))].slice(0, RANKED)
  } catch (problem) {
    if (THROWS.on) throw problem
    return []
  }
}
const cardsIn = (action: TarokerAction) => JSON.stringify([action.type, 'cards' in action ? [...(action.cards ?? [])].sort() : null, action.type === 'tarot' ? action.tarot : null])
const mean = (list: readonly number[]) => list.reduce((sum, each) => sum + each, 0) / Math.max(1, list.length)

/** With this many points between the best two moves there is nothing to think about. */
const CLEAR = 15
/** How hard the choice is that it has to make now, from 0 to 1: how close the best two moves are, at a quick look. */
export function hardness(view: TarokerView, memory: Memory): number {
  try {
    const { you: seat, hand, pending, phase, turn } = view
    if (pending) return 0.3
    if (phase === 'rituals') return 0.5
    if (phase !== 'playing' || turn !== seat || hand.length === 0) return 0
    const [best, next] = weigh(view, { ...mindOf(memory.brain), guesses: 3, looks: 3, slips: 0 }, memory.seed, (points) => points, 1)
    return next ? Math.min(1, Math.max(0, 1 - (best.value - next.value) / CLEAR)) : 0
  } catch (problem) {
    if (THROWS.on) throw problem
    return 0.5
  }
}
