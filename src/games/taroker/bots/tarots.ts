import { isJoker, RANKS } from '../../../engine/cards'
import type { Seat } from '../../../engine/turns'
import { isFace, keyOf, type TableCard } from '../cards'
import { constellation } from '../constellations'
import type { HandScore } from '../scoring'
import type { TarokerAction } from '../rules'
import { tarotOf, type HeldTarot, type RitualId, type TarotId } from '../state'
import { themeOf } from '../themes'
import { cannotAim, cannotJoin, noTarotsNow, tarotRefusal, type TarokerView } from '../view'
import { attached, bestTotal, changeOn, comeBack, countOf, handsNow, highest, isReal, myWorks, playsTwo, rivalsOf, rulesOf, saves, scoreAfter, threat, valueOf, weightOf, without, worthKeeping } from './judge'
import { costOfTarot } from './burdens'
import { spareRank } from './picks'
import { ALONE, moreFrom } from './themed'

/* Which hand a bot plays, and what it does with its Tarots. */

const POTION_OF_MAGIC: RitualId = 206
/** Points a Tarot must be worth before a bot spends it. They want less when they hold many, or at the end of a round. */
function price(view: TarokerView): number {
  const paid = myWorks(view).filter(({ id }) => id === POTION_OF_MAGIC).length * 2
  if (view.tarots.length > 4) return Math.max(1, 2 - paid)
  return Math.max(1, (view.players[view.you].handsLeft <= 1 ? 3 : 5) - paid)
}
/** Themed ones have their Burden for a price already. Whatever is left after that is a gain. */
const priceOf = (view: TarokerView, held: HeldTarot) => (themeOf(tarotOf(held)) ? 1 : comeBack(view) && !tarotOf(held).endsWith('fool') ? 0.5 : price(view))

type TarotMove = Omit<Extract<TarokerAction, { type: 'tarot' }>, 'type' | 'seat'>
export interface Plan {
  hand: HandScore
  /** Tarots to play with it, in order. */
  tarots: HeldTarot[]
  /** What the hand scores, together with the one that can follow it in the same turn. */
  total: number
  /** What that is worth to the bot. The same, unless the Constellation has a target. */
  worth: number
}

/** How much a Tarot would change a player's score if it were put on one of their hands. */
const gainOn = (view: TarokerView, seat: Seat, index: number, held: HeldTarot, cards: TableCard[] = []): number =>
  changeOn(view, seat, index, ({ tarots }) => ({ tarots: [...(rulesOf(held).clears ? [] : tarots), attached(view, held, seat, cards)] }))

/** What that change is worth to that player. With a target and hands still to play, nobody can say. */
function worthOf(view: TarokerView, seat: Seat, gain: number): number {
  const { score, handsLeft } = view.players[seat]
  if (constellation(view.constellation).target === undefined) return gain
  return handsLeft > 0 ? 0 : valueOf(view, score + gain, 0) - valueOf(view, score, 0)
}

/** The hand to play now and the Tarots worth playing with it. `only` asks about one hand and no other. */
export function bestPlan(view: TarokerView, only?: HandScore): Plan {
  const { you, tarots: held } = view
  const { played, handsLeft } = view.players[you]
  const options = handsNow(view)
  const joining = noTarotsNow(view) ? [] : held.filter((id) => rulesOf(id).play === 'on-or-with')
  // Strength goes first, or it would throw the others off.
  const inOrder = joining.sort((a, b) => Number(rulesOf(b).clears ?? 0) - Number(rulesOf(a).clears ?? 0))
  const totalWith = (hand: HandScore, tarots: HeldTarot[]) =>
    scoreAfter(view, you, [...played, { id: -1, ...hand, size: hand.cards.length, tarots: tarots.map((tarot) => attached(view, tarot, you)) }], handsLeft - 1)

  const singles = inOrder.some((id) => rulesOf(id).highCardOnly) ? options.filter((hand) => hand.hand === 'high-card') : []
  // With two hands in a turn, what is left over has to make the other one.
  const goesOn = playsTwo(view) || view.soFar.trance === true || (view.soFar.double === true && view.soFar.hands === 0)
  const aims = constellation(view.constellation).target !== undefined
  let best: Plan & { value: number } = { hand: options[0], tarots: [], total: 0, worth: 0, value: -Infinity }
  for (const hand of only ? [only] : new Set([...(aims ? options : options.slice(0, 8)), ...singles])) {
    const tarots: HeldTarot[] = []
    const used = hand.cards.map(({ card }) => card)
    let total = totalWith(hand, tarots)
    const next = goesOn ? bestTotal(view, without(view.hand, used)) : 0
    let value = valueOf(view, total + next, handsLeft - 1) + saves(view, used)
    const left = without(view.hand, used)
    for (const id of inOrder) {
      if (cannotJoin(view, tarotOf(id), used.map(keyOf), { hand: hand.hand, cards: used })) continue
      const after = totalWith(hand, [...tarots, id])
      const gain = valueOf(view, after + next, handsLeft - 1) - valueOf(view, total + next, handsLeft - 1) + (rulesOf(id).reaches ? futureReach(view, hand) : 0) + moreFrom(view, id, { seat: you, hand, left }) - costOfTarot(view, id)
      const cost = priceOf(view, id)
      if (gain < cost) continue
      tarots.push(id)
      total = after
      value += gain - cost / 2
    }
    if (value > best.value) best = { hand, tarots, total: hand.total + next, worth: aims ? valueOf(view, total + next, handsLeft - 1) : hand.total + next, value }
  }
  return best
}

/** Roughly what The World would add to hands not played yet: cards of the same rank still held. */
function futureReach(view: TarokerView, { cards }: HandScore): number {
  const [{ card }] = cards
  if (isJoker(card) || view.players[view.you].handsLeft < 2) return 0
  return 3 * view.hand.filter((other) => other !== card && !isJoker(other) && other.rank === card.rank).length
}

/** Tarots that find better cards. Played first, so the rest of the turn can use what they bring. */
export function tarotForCards(view: TarokerView, goodEnough: number): TarotMove | null {
  const { hand, tarots, players, you } = view
  const me = players[you]
  if (constellation(view.constellation).target !== undefined) return null
  const [now] = handsNow(view)
  const best = now?.total ?? 0
  const rivals = rivalsOf(view).filter((seat) => players[seat].handsLeft > 0)
  const isWeak = best < goodEnough
  const mayDiscard = me.discardsLeft > 0 && view.soFar.hands === 0
  const isFair = best < goodEnough + 12
  const wants: Partial<Record<TarotId, () => boolean>> = {
    temperance: () => true,
    fool: () => bestTotal(view, [...hand, { joker: 1, extra: -1 }]) - best >= (me.handsLeft === 1 ? 4 : 9),
    magician: () => isFair,
    tower: () => isFair,
    'high-priestess': () => isFair && (me.handsLeft > 1 || me.discardsLeft > 0),
    justice: () => isFair && rivals.length > 0 && RANKS.some((rank) => countOf(hand, rank) >= 2),
    sun: () => rivals.length > 0 && me.handsLeft < 3 && spareRank(view, now?.cards.map(({ card }) => card) ?? []) !== null,
    death: () => isWeak && !mayDiscard && view.soFar.hands === 0 && worthKeeping(view).length < hand.length,
    'wheel-of-fortune': () => isWeak && !mayDiscard && view.soFar.hands === 0 && best < goodEnough - 6,
  }
  for (const id of Object.keys(wants) as TarotId[]) {
    const held = tarots.find((each) => tarotOf(each) === id)
    if (held && wants[id]!() && !tarotRefusal(view, held)) return { tarot: held }
  }
  const hangedMan = tarots.find((each) => tarotOf(each) === 'hanged-man')
  if (hangedMan) {
    const at = rivals.sort((a, b) => threat(view, b) - threat(view, a)).find((seat) => !tarotRefusal(view, hangedMan, { at: seat }))
    if (at !== undefined) return { tarot: hangedMan, at }
  }
  // Themed ones have a price, so whichever is worth most beyond that goes first.
  const [themed] = highest(
    tarots.flatMap((held) => {
      const worth = ALONE[tarotOf(held)]
      return worth && !tarotRefusal(view, held) ? [{ held, value: worth(view, best) - costOfTarot(view, held) }] : []
    }),
    ({ value }) => value,
  )
  return themed && themed.value >= priceOf(view, themed.held) ? { tarot: themed.held } : null
}

/** The best Tarot to put on a hand already on the table: helping their own, or hurting whoever is ahead. */
export function tarotForTable(view: TarokerView, plan: Plan, toss: TableCard[]): TarotMove | null {
  const { you, players, hand, inRound } = view
  if (noTarotsNow(view)) return null
  const me = players[you]
  const leader = Math.max(...rivalsOf(view).map((seat) => players[seat].score))
  // With hands still to play there is time, and with a big lead on the last one there is no need.
  const mayAttack = me.handsLeft < view.handsPerRound && (me.handsLeft > 1 || me.score + plan.hand.total < leader + 30)
  const needed = toss.length > 0 ? without(hand, toss) : plan.hand.cards.map(({ card }) => card)
  const faces = without(hand, needed).filter((card) => isReal(card) && isFace(card))

  let best: { move: TarotMove; value: number } | null = null
  for (const tarot of view.tarots) {
    if (plan.tarots.includes(tarot)) continue
    const { play, burnsFaces } = rulesOf(tarot)
    if (play !== 'on' && play !== 'on-or-with') continue
    if (burnsFaces && faces.length === 0) continue
    const cards = burnsFaces ? faces : []
    for (const seat of inRound) {
      if (seat !== you && !mayAttack) continue
      players[seat].played.forEach((_, index) => {
        if (cannotAim(view, tarotOf(tarot), { on: { seat, hand: index } })) return
        const value = worthOf(view, seat, gainOn(view, seat, index, tarot, cards)) * weightOf(view, seat) + moreFrom(view, tarot, { seat, hand: players[seat].played[index], index, left: without(hand, needed) }) - costOfTarot(view, tarot)
        if (value >= priceOf(view, tarot) && (!best || value > best.value)) {
          best = { move: { tarot, on: { seat, hand: index }, ...(burnsFaces && { cards: cards.map(keyOf) }) }, value }
        }
      })
    }
  }
  return (best as { move: TarotMove } | null)?.move ?? null
}
