import { isJoker, type Rank } from '../../engine/cards'
import { BURDENS, burdenOf } from './burdens'
import { keyOf, type CardFacts, type TableCard } from './cards'
import { constellation, NOTHING_AROUND, type Around, type ConstellationId } from './constellations'
import { arrangements, couldBecome, HAND, LONE_JOKER, longest, placeOf, rankPoints, type Arrangement, type HandId, type Reading } from './hands'
import { having, isSafe, RITUALS } from './rituals'
import type { Burden, Part, RitualId, SoFar, TarotId, Work } from './state'
import { likelyHands } from './search'
import { TAROTS } from './tarots'
import { THEMES, type Theme } from './themes'

/** What changed a score: a Constellation, a Tarot, a Ritual or a Burden, by its id. */
export type ScoreSource =
  | { kind: 'constellation'; id: ConstellationId }
  | { kind: 'tarot'; id: TarotId }
  | { kind: 'ritual'; id: RitualId }
  | { kind: 'burden'; id: Theme }
/**
 * How a hand's score adds up, in order. The scoring show, the opened hand and the log all read these, so adding a
 * card that changes scores only means adding steps. The points of every step together are the total.
 */
export type ScoreStep =
  /** One card's own points. */
  | { type: 'card'; card: number; points: number }
  /** What each card gained or lost, by its place in the hand, and what the whole hand did. Never more than there was. */
  | { type: 'effect'; by: ScoreSource; cards: number[]; hand: number }
  | { type: 'bonus'; points: number }
export const stepPoints = (step: ScoreStep) => (step.type === 'effect' ? step.cards.reduce((sum, points) => sum + points, step.hand) : step.points)

/** A legal hand with everything needed to explain its score. */
export interface HandScore extends Arrangement {
  name: string
  steps: ScoreStep[]
  total: number
}

/** A Tarot at work on a hand. */
export interface Working {
  tarot: TarotId
  /** The Devil: how many face cards are burning with it. */
  burned?: number
  /** The World, on another hand of the same player: the rank it lifts. */
  rank?: Rank
  /** Sigil of War: what it would add is taken away instead. */
  war?: boolean
  /** The cards that lie under it. */
  cards?: TableCard[]
  /** What it does to the whole hand, if that was settled when it was played. */
  points?: number
  /** The card of the hand that it is about, by its `keyOf`. */
  pick?: string
}
export interface Conditions {
  constellation?: ConstellationId
  /** The last hand its player will play this round. */
  isLast?: boolean
  /** Oldest first. */
  tarots?: Working[]
  /** What the hand's player has working for them. */
  works?: readonly Work[]
  /** The Burdens they have. What those did to a card is on the card itself. */
  burdens?: readonly Burden[]
  /** How many cards it was played with, if that has changed since. */
  size?: number
  /** The hands it was joined from, if it was. */
  parts?: readonly Part[]
  /** Played with Celestial Empress. */
  empress?: boolean
  /** For Potions: see `HandFacts`. */
  repeats?: boolean
  follows?: boolean
  /** What the Constellation can ask about the round and the hand's player. */
  around?: Around
  /** Sagittarius: the value of all Swords that were thrown at it. */
  struck?: number
}

/** How a player's Rituals and the Constellation let them read cards as hands. Celestial Empress does too, for one turn. */
export const readingOf = (works: readonly Work[], empress = false, sky?: ConstellationId): Reading =>
  Object.assign({}, sky && constellation(sky).reading, ...works.map(({ id }) => RITUALS[id].reading), empress && { anyFlush: true })

const RELIC_OF_RESTRICTION: RitualId = 64
/** What a straight or a flush of four cards loses. Where the Constellation allows such straights, they lose nothing. */
function penalty({ hand, size, empress }: Part, straightsAreFree: boolean): number {
  if (size !== 4 || empress || (straightsAreFree && hand !== 'flush')) return 0
  return (hand === 'straight' || hand === 'straight-flush' ? -3 : 0) + (hand === 'flush' || hand === 'straight-flush' ? -8 : 0)
}

const isStraightFlush = (hand: HandId) => hand === 'straight-flush' || hand === 'royal-flush'
const bonusOf = ({ hand, empress }: Part) => HAND[hand].bonus * (empress && isStraightFlush(hand) ? 2 : 1)

/** What Celestial Moon gave a card. */
const shineOf = ({ marks }: TableCard) => 3 * (marks?.shone ?? 0)

/** A Constellation counts a Joker as the card it stands for. Tarots only see its face, which has no rank or suit. */
export const asPlayed = ({ card, as }: Arrangement['cards'][number]): CardFacts => (isJoker(card) ? (as ?? {}) : card)
const asPrinted = ({ card }: Arrangement['cards'][number]): CardFacts => (isJoker(card) ? {} : card)

/**
 * Adds up a hand in the order the rules give: each card's own value and what the Constellation does to it, Burdens,
 * Potions, Tarots, doubling, and then the bonus and whatever changes the whole hand. Nothing drops below 0, unless the
 * Constellation says so. What it counts several times over is all there is before Potions and Tarots, and the bonus.
 */
export function score({ hand, cards }: Arrangement, conditions: Conditions = {}): HandScore {
  const { constellation: sky, isLast = false, tarots = [], works = [], burdens = [], size = cards.length, repeats = false, follows = false, empress = false, around = NOTHING_AROUND, struck = 0 } = conditions
  const parts = conditions.parts ?? [{ hand, size, ...(empress && { empress: true as const }) }]
  const points = cards.map((card) => card.points)
  const steps: ScoreStep[] = points.map((value, card) => ({ type: 'card', card, points: value }))
  const none = cards.map(() => 0)
  const safe = cards.map(({ card }) => isSafe(card, works))
  // What has burned up is worth nothing, whatever comes after. Neither is a Tarot in the place of a card.
  const isAsh = cards.map(({ card }) => card.stand === true)
  const changeCards = (by: ScoreSource, wanted: number[], keepEmpty: boolean, isBelow = false) => {
    const real = wanted.map((change, i) => (isAsh[i] || (change < 0 && safe[i]) ? 0 : Math.max(change, isBelow ? -Infinity : Math.min(0, 0 - points[i])) || 0))
    if (keepEmpty || real.some(Boolean)) {
      real.forEach((change, i) => (points[i] += change))
      steps.push({ type: 'effect', by, cards: real, hand: 0 })
    }
    return real
  }

  const effect = sky && constellation(sky)
  const facts = cards.map(asPlayed)
  let fromSky = none
  if (effect) {
    const change = facts.map((card, i) => {
      // A Joker that is worth nothing stays that way, whatever it stands for.
      const isEmpty = isJoker(cards[i].card) && cards[i].points === 0
      return (isEmpty ? 0 : (effect.worth?.(card, facts, around) ?? points[i]) - points[i]) + (effect.add?.(card) ?? 0) + (effect.addIn?.(card, facts, around) ?? 0) + (isLast ? (effect.lastHand ?? 0) : 0)
    })
    fromSky = changeCards({ kind: 'constellation', id: sky }, change, false, effect.below)
  }

  if (burdens.length > 0 || cards.some(({ card }) => card.marks)) {
    for (const id of THEMES) {
      const { gives, takes } = BURDENS[id]
      const burden = burdenOf(burdens, id)
      changeCards({ kind: 'burden', id }, cards.map(({ card }, i) => (gives?.(card, burden) ?? 0) - (safe[i] ? 0 : (takes?.(card, points[i]) ?? 0))), false)
      if (id === 'fiery') cards.forEach(({ card }, i) => (isAsh[i] ||= card.marks?.burnt === true && !safe[i]))
    }
  }

  const over = (effect?.times?.(hand, facts) ?? 1) - 1
  if (sky && over > 0) changeCards({ kind: 'constellation', id: sky }, points.map((value) => value * over), false)

  const byRitual = (id: RitualId): ScoreSource => ({ kind: 'ritual', id })
  for (const { id } of having(works, 'card')) changeCards(byRitual(id), cards.map(({ card }, i) => RITUALS[id].card!(card, fromSky[i] < 0)), false)

  const against = (change: number, { war }: Pick<Working, 'war'>) => (war && change > 0 ? -change : change)
  /** The Constellation can count what a Tarot adds more than once. That is a step of its own, so the Tarot still does what it says. */
  const again = (effect?.tarotsTimes ?? 1) - 1
  const byTarot = (id: TarotId, wanted: number[], each: Pick<Working, 'war'>, keepEmpty: boolean) => {
    changeCards({ kind: 'tarot', id }, wanted.map((change) => against(change, each)), keepEmpty)
    if (sky && again > 0) changeCards({ kind: 'constellation', id: sky }, wanted.map((change) => against(Math.max(change, 0) * again, each)), false)
  }
  byTarot('celestial-moon', cards.map(({ card }) => shineOf(card)), {}, false)

  const faces = cards.map(asPrinted)
  const seen = { hand, cards: cards.map(({ card }) => card), faces, burdens: burdens.length }
  const working = tarots.map((each) => ({ working: each, effect: TAROTS[each.tarot] }))
  for (const { working: each, effect } of working) {
    // A Tarot on this hand is always listed, even when it changed nothing. One that reaches it from another hand is not.
    if (effect.card) byTarot(each.tarot, faces.map((card, at) => effect.card!(card, each, { ...seen, at, key: keyOf(seen.cards[at]) })), each, each.rank === undefined && !effect.hand && each.points === undefined)
  }
  for (const { working: each, effect } of working) if (effect.doubles) byTarot(each.tarot, [...points], each, true)

  let total = points.reduce((sum, value) => sum + value, 0)
  const changeHand = (source: ScoreSource, wanted: number, keepEmpty = false) => {
    const change = Math.max(wanted, Math.min(0, 0 - total)) || 0
    if (change || keepEmpty) steps.push({ type: 'effect', by: source, cards: none, hand: change })
    total += change
  }
  const { name } = HAND[hand]
  const bonus = parts.reduce((sum, part) => sum + bonusOf(part), 0)
  if (bonus) steps.push({ type: 'bonus', points: bonus })
  total += bonus
  if (sky) changeHand({ kind: 'constellation', id: sky }, (effect?.hand?.(hand, facts, around) ?? 0) + bonus * over)
  for (const { id } of having(works, 'hand')) changeHand(byRitual(id), RITUALS[id].hand!({ hand, size, repeats, follows }))
  changeHand(byRitual(RELIC_OF_RESTRICTION), parts.reduce((sum, part) => sum + penalty(part, effect?.reading?.straights !== undefined), 0))
  for (const { working: each, effect } of working) {
    if (!effect.hand && each.points === undefined) continue
    const change = (effect.hand?.(faces, each, seen) ?? 0) + (each.points ?? 0)
    changeHand({ kind: 'tarot', id: each.tarot }, against(change, each), !effect.card || each.points !== undefined)
    if (sky && again > 0) changeHand({ kind: 'constellation', id: sky }, against(Math.max(change, 0) * again, each))
  }
  if (sky) changeHand({ kind: 'constellation', id: sky }, -struck)
  return { hand, name, cards, steps, total }
}

/** What a player's turn is played under: what their Rituals do, and what they did before. */
export type Setting = Pick<Conditions, 'works' | 'burdens' | 'isLast' | 'follows' | 'empress' | 'around'> & {
  /** The kinds of hand they have played this round. */
  before?: readonly HandId[]
  /** Set when this is a hand to play, and not one that lies on the table: then some may not be played. */
  bars?: Pick<SoFar, 'chain'>
}
/** Why this hand cannot be played in this turn, or null when it can. */
export function barred({ hand, cards }: Arrangement, sky: ConstellationId | undefined, { bars, around = NOTHING_AROUND }: Setting): string | null {
  if (!bars) return null
  if (bars.chain?.includes(hand)) return 'Play another kind of hand.'
  const { allows, onlySuits } = sky ? constellation(sky) : {}
  const isOut = onlySuits && cards.some(({ card }) => !isJoker(card) && !onlySuits.includes(card.suit))
  return isOut || (allows && !allows(hand, cards.map(asPlayed), around)) ? 'The Constellation does not allow that hand.' : null
}

/**
 * Every hand a set of cards can make, best score first. Each kind of hand is listed once, with its Jokers as
 * whatever scores most in this round. If two hands score the same, the one higher in `HANDS` comes first.
 */
export function handsFrom(cards: readonly TableCard[], sky?: ConstellationId, all: Setting = {}, reading = readingOf(all.works ?? [], all.empress, sky)): HandScore[] {
  const { before = [], bars: _, ...setting } = all
  const best = new Map<HandId, HandScore>()
  for (const arrangement of arrangements(cards, reading)) {
    if (barred(arrangement, sky, all)) continue
    const hand = score(arrangement, { constellation: sky, ...setting, repeats: before.includes(arrangement.hand) })
    const other = best.get(hand.hand)
    if (!other || hand.total > other.total) best.set(hand.hand, hand)
  }
  return [...best.values()].sort((a, b) => b.total - a.total || placeOf(a.hand) - placeOf(b.hand))
}

/** The best hand a set of cards can make, or null when it is not a legal hand. */
export const scoreHand = (cards: readonly TableCard[], sky?: ConstellationId, setting?: Setting): HandScore | null => handsFrom(cards, sky, setting)[0] ?? null

/** With more cards than this there are too many ways to combine them. Then only those that could be good are looked at. */
const EVERY_WAY = 10
/** Every legal hand that can be made from these cards, best score first. Of very many cards, the best of each kind. */
export function legalHands(cards: readonly TableCard[], sky?: ConstellationId, setting: Setting = {}, everyWay = EVERY_WAY): HandScore[] {
  const reading = readingOf(setting.works ?? [], setting.empress, sky)
  const most = longest(reading)
  const found: HandScore[] = []
  if (cards.length > everyWay) {
    const { onlySuits, addIn } = sky ? constellation(sky) : {}
    const around = setting.around ?? NOTHING_AROUND
    const value = (card: TableCard) =>
      (isJoker(card) ? LONE_JOKER : rankPoints(card.rank)) + changeInHand(card, sky, setting.works, around.roll) + changeByBurdens(card, setting.burdens ?? [], setting.works).change + (isJoker(card) ? 0 : (addIn?.(card, [card], around) ?? 0))
    const usable = setting.bars && onlySuits ? cards.filter((card) => isJoker(card) || onlySuits.includes(card.suit)) : cards
    for (const chosen of likelyHands(usable, reading, value, sky)) {
      const [hand] = handsFrom(chosen, sky, setting, reading)
      if (hand) found.push(hand)
    }
    return found.sort((a, b) => b.total - a.total)
  }
  const pick = (from: number, chosen: TableCard[]) => {
    if (chosen.length > 0) {
      const [hand] = handsFrom(chosen, sky, setting, reading)
      if (hand) found.push(hand)
    }
    if (chosen.length === most) return
    for (let i = from; i < cards.length; i++) {
      const more = [...chosen, cards[i]]
      if (couldBecome(more, reading)) pick(i + 1, more)
    }
  }
  pick(0, [])
  return found.sort((a, b) => b.total - a.total)
}

/**
 * What the Constellation, Potions and Celestial Moon add to one card you are holding, or take away. 0 for a change that depends on
 * the hand it ends up in, such as Andromeda's.
 */
export function changeInHand(card: TableCard, sky?: ConstellationId, works: readonly Work[] = [], roll = 0): number {
  const { worth, add, below } = sky ? constellation(sky) : {}
  const value = isJoker(card) ? LONE_JOKER : rankPoints(card.rank)
  let change = 0
  // A Joker counts as whatever it will stand for. Only what is true for every card is true for one in the hand.
  if (!isJoker(card) || !(card.was !== undefined || readingOf(works).emptyJokers)) {
    const facts = isJoker(card) ? {} : card
    change = (worth?.(facts, [facts, { rank: '2' }], { ...NOTHING_AROUND, roll }) ?? value) - value + (add?.(facts) ?? 0)
    if (!below) change = Math.max(change, -value)
    if (change < 0 && isSafe(card, works)) change = 0
  }
  const loses = change < 0
  return having(works, 'card').reduce((sum, { id }) => sum + RITUALS[id].card!(card, loses), change) + shineOf(card)
}

/** All that Burdens do to one card, for whoever holds it or has played it. `isAsh` when they leave nothing of it. */
export function changeByBurdens(card: TableCard, burdens: readonly Burden[], works: readonly Work[] = []): { change: number; isAsh: boolean } {
  const safe = isSafe(card, works)
  if (card.marks?.burnt && !safe) return { change: 0, isAsh: true }
  const change = THEMES.reduce((sum, id) => {
    const { gives, takes } = BURDENS[id]
    return sum + (gives?.(card, burdenOf(burdens, id)) ?? 0) - (safe ? 0 : (takes?.(card, 0) ?? 0))
  }, 0)
  return { change, isAsh: false }
}
