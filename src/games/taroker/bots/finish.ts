import type { Seat } from '../../../engine/turns'
import { isFace, keyOf, type TableCard } from '../cards'
import { constellation } from '../constellations'
import type { HandScore } from '../scoring'
import { tarotOf, type HeldTarot, type TableHand } from '../state'
import { cannotAim, cannotJoin, noTarotsNow, type TarokerView } from '../view'
import type { TarokerAction } from '../rules'
import { costOfTarot, MEASURED } from './burdens'
import { attached, isReal, rulesOf, scoreAfter, without } from './judge'
import { keeps, type Mind } from './levels'
import { moreFrom } from './themed'

/*
 * The last turn of a round. Tarots that add or take points can go on any hand on the table, so nobody has to hurry with
 * them: a good player waits until it knows how the round stands, and then spends what makes the difference. No more when
 * the round is won or lost anyway.
 */

/** Tarots that only change what a hand is worth. Everything else about them can wait. */
export const canWait = (view: TarokerView, held: HeldTarot) => {
  const { play, lands, late, options, reaches } = rulesOf(held)
  return (play === 'on' || play === 'on-or-with') && !lands && !late && !options && !reaches && constellation(view.constellation).tarotsBack !== 'hand'
}

type Move = Omit<Extract<TarokerAction, { type: 'tarot' }>, 'type' | 'seat'>
/** One Tarot put somewhere: with the new hand, or on one that lies there. */
interface Spent {
  held: HeldTarot
  isWith: boolean
  move: Move | null
  /** What it does to everyone's score. */
  shifts: number[]
  price: number
}
export interface Finish {
  hand: HandScore
  /** Tarots to play on the table first, one at a time, and those that go with the hand. */
  first: Move | null
  tarots: HeldTarot[]
  value: number
}

type Lying = Omit<TableHand, 'name' | 'steps' | 'total'>

/**
 * The best way to play this hand as the last one. `good` says how good it is when everyone's score has changed by so
 * much, and `price` what a Tarot is usually worth in later rounds.
 */
export function finishWith(view: TarokerView, hand: HandScore, mind: Mind, good: (shifts: readonly number[]) => number, price: number): Finish {
  const { you, players, inRound } = view
  const me = players[you]
  const used = hand.cards.map(({ card }) => card)
  const left = without(view.hand, used)
  const faces = left.filter((card) => isReal(card) && isFace(card))
  // Everyone's hands as they would lie there, the new one last among their own.
  const table: Lying[][] = players.map(({ played }) => [...played])
  const fresh = me.played.length
  table[you].push({ id: -1, ...hand, size: hand.cards.length, tarots: [] })
  const handsLeft = (seat: Seat) => (seat === you ? me.handsLeft - 1 : players[seat].handsLeft)
  const scoreOf = (seat: Seat, hands: Lying[]) => scoreAfter(view, seat, hands, handsLeft(seat))
  const scores = players.map((_, seat) => (inRound.includes(seat) ? scoreOf(seat, table[seat]) : 0))
  const begin = players.map((player, seat) => (inRound.includes(seat) ? scores[seat] - player.score : 0))

  const spent: Spent[] = []
  const total = [...begin]
  let free = noTarotsNow(view) ? [] : view.tarots.filter((held) => ['on', 'on-or-with'].includes(rulesOf(held).play))
  while (free.length > 0 && spent.length < 8) {
    const now = good(total)
    let best: (Spent & { gain: number; table: Lying[]; seat: Seat }) | null = null
    for (const held of free) {
      const { clears, burnsFaces, play } = rulesOf(held)
      const cards: TableCard[] = burnsFaces ? faces : []
      if (burnsFaces && (faces.length === 0 || spent.some((each) => rulesOf(each.held).burnsFaces))) continue
      const burden = costOfTarot(view, held, MEASURED) * mind.point
      for (const seat of inRound) {
        const cost = burden + price * keeps(mind, seat !== you)
        table[seat].forEach((_, index) => {
          const isWith = seat === you && index === fresh
          if (isWith ? play !== 'on-or-with' || cannotJoin(view, tarotOf(held), used.map(keyOf), { hand: hand.hand, cards: used }) : cannotAim(view, tarotOf(held), { on: { seat, hand: index } })) return
          const changed = table[seat].map((each, i) => (i === index ? { ...each, tarots: [...(clears ? [] : each.tarots), attached(view, held, seat, cards)] } : each))
          const shift = scoreOf(seat, changed) - scores[seat]
          const more = moreFrom(view, held, { seat, hand: isWith ? hand : players[seat].played[index], left, ...(!isWith && { index }) })
          const points = seat === you ? shift + more : more - shift
          if (points <= 0.5) return
          const shifts = players.map((_, i) => (i === seat ? shift : 0) + (i === you ? more : 0))
          // What counts is the round. Points only decide between moves that change nothing about that.
          const gain = good(total.map((sum, i) => sum + shifts[i])) - now + points * mind.point * 0.1 - cost
          if (!best || gain > best.gain) best = { held, isWith, shifts, price: cost, gain, table: changed, seat, move: isWith ? null : { tarot: held, on: { seat, hand: index }, ...(burnsFaces && { cards: cards.map(keyOf) }) } }
        })
      }
    }
    if (!best) break
    const { table: hands, seat, ...one } = best as Spent & { gain: number; table: Lying[]; seat: Seat }
    table[seat] = hands
    scores[seat] = scoreOf(seat, hands)
    spent.push(one)
    one.shifts.forEach((each, i) => (total[i] += each))
    free = free.filter((held) => held !== one.held)
  }
  // The first few of them, as many as are worth it together.
  const sums = [...begin]
  let [value, count, cost] = [good(sums), 0, 0]
  spent.forEach((each, i) => {
    each.shifts.forEach((shift, seat) => (sums[seat] += shift))
    cost += each.price
    const now = good(sums) - cost
    if (now > value) [value, count] = [now, i + 1]
  })
  const chosen = spent.slice(0, count)
  return { hand, value, first: chosen.find(({ move }) => move)?.move ?? null, tarots: chosen.filter(({ isWith }) => isWith).map(({ held }) => held) }
}
