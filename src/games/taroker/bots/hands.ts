import { random, type Seed } from '../../../engine/random'
import type { TableCard } from '../cards'
import type { HandId } from '../hands'
import type { HandScore } from '../scoring'
import type { TarokerView } from '../view'
import { constellation } from '../constellations'
import { afterShedding, outlookOf, piles, playOut, settle, type Outlook, type Pile } from './ahead'
import { handsNow, highest } from './judge'
import { bent, fondOf, isFond, type Mind } from './levels'

/* Which hand to play, or what to throw away: every sensible move is tried in the same imagined rounds. */

/** One thing to do with the hand. */
export interface Option {
  /** The hand to play. Without it, cards are thrown away. */
  play?: HandScore
  /** What is left in the hand after that, and what goes. */
  kept: TableCard[]
  gone: TableCard[]
  /** What this hand brings, and then what the whole round came to in each imagined round, without what is on the table. */
  points: number
  totals: number[]
  value: number
}

/** With more cards than this there are too many ways to throw some away to look at them all. */
const EVERY_WAY = 8
const USUAL_HAND = 7

interface Places {
  play?: HandScore
  kept: number[]
  points: number
  rough: number
}

/** The moves worth a closer look, by a rough guess of what each leads to. */
function sensible(view: TarokerView, outlook: Outlook, hands: number, discards: number, looks: number): Places[] {
  const { hand, looker, size } = outlook
  const all = hand.map((_, i) => i)
  const later = hands > 1 ? 0.5 : 0
  const plays = handsNow(view).slice(0, 40).map((play): Places => {
    const used = new Set(play.cards.map(({ card }) => card))
    const kept = all.filter((i) => !used.has(hand[i]))
    return { play, kept, points: play.total, rough: play.total + later * looker.keep(kept, size).worth }
  })
  return [...highest(plays, ({ rough }) => rough).slice(0, looks), ...(discards > 0 ? tosses(outlook, all, looks + 1).map((toss) => padded(outlook, toss, all)) : [])]
}
/** Where more cards have to go at the end of a turn, as few as possible are thrown away: the others then go by themselves. */
function padded({ sheds, numbers }: Outlook, toss: Places, all: number[]): Places {
  if (sheds === 0 || sheds >= all.length) return toss
  const spare = all.filter((i) => !toss.kept.includes(i)).sort((a, b) => numbers.value[b] - numbers.value[a])
  return { ...toss, kept: [...toss.kept, ...spare.slice(0, -1)].sort((a, b) => a - b) }
}
function tosses({ looker, size, hand }: Outlook, all: number[], most: number): Places[] {
  const found = new Map<string, Places>()
  const add = (from: number[]) => {
    const { worth, cards } = looker.keep(from, size)
    const kept = [...cards].sort((a, b) => a - b)
    const key = kept.join()
    if (kept.length < hand.length && !found.has(key)) found.set(key, { kept, points: 0, rough: worth })
  }
  const every = (set: number[], worth: number) => {
    const key = set.join()
    if (!found.has(key)) found.set(key, { kept: set, points: 0, rough: worth })
  }
  if (all.length <= EVERY_WAY) {
    for (let mask = 0; mask < (1 << all.length) - 1; mask++) {
      const set = all.filter((i) => mask & (1 << i))
      const { worth, cards } = looker.keep(set, size)
      // Cards that help nothing are only worth keeping when they are high.
      const idle = set.length - cards.length
      if (idle <= 1) every(set, worth - idle * 2.5)
    }
  } else {
    // Each time without one of the cards it liked best, so that other starts come up as well.
    add(all)
    for (const out of looker.keep(all, size).cards.slice()) add(all.filter((i) => i !== out))
    for (const out of all) add(all.filter((i) => i !== out))
    every([], 0)
  }
  return highest([...found.values()], ({ rough }) => rough).slice(0, most)
}

/** Hands and discards that are left, as far as this player thinks ahead. */
const sees = (view: TarokerView, { ahead }: Mind) => Math.min(view.players[view.you].handsLeft, ahead + 1)

/**
 * Every sensible move with what it leads to, the best first. `good` says how good it is to end the round with so many
 * points more than now. All moves are tried with the same cards to come, so that they compare fairly.
 */
export function weigh(view: TarokerView, mind: Mind, seed: Seed, good: (points: number) => number, slope: number, mayDiscard = view.players[view.you].discardsLeft > 0): Option[] {
  const { discardsLeft } = view.players[view.you]
  const hands = sees(view, mind)
  const discards = mayDiscard ? discardsLeft : 0
  const fond = !isFond(mind) ? undefined : (hand: HandId) => fondOf(mind, hand)
  const before = outlookOf(view, undefined, mind.remembers, fond)
  // A bigger hand takes longer to look at, so there are fewer looks.
  const all = piles(before, Math.ceil(mind.guesses * Math.min(1, USUAL_HAND / view.hand.length)), seed)
  const outlook = mind.guesses < 10 ? before : settle(before, all.slice(0, 20), hands, discards)
  const options = sensible(view, outlook, hands, discards, mind.looks).map((each) => ({ ...each, totals: [] as number[], value: 0 }))
  const { hand } = outlook
  // A card that is kept is a turn older by then.
  const older = hand.map((_, i) => i + hand.length)
  // Under some skies a hand on the table makes the cards to come worth more.
  const sky = constellation(view.constellation)
  const changed = new Map<HandScore, Outlook>()
  const outlookAfter = ({ play }: Places) => {
    if (!play || !sky.addIn || hands < 2) return outlook
    let after = changed.get(play)
    if (!after) changed.set(play, (after = { ...outlookOf(withHand(view, play), undefined, mind.remembers, fond), strictness: outlook.strictness }))
    return after
  }
  const look = (option: (typeof options)[number], some: Pile[]) => {
    const after = outlookAfter(option)
    const points = option.points + (option.play && fond ? fond(option.play.hand) : 0)
    const left = option.kept.map((i) => older[i])
    // Two hands in a turn: the second comes out of what this one leaves, before any card is drawn.
    const isDouble = option.play !== undefined && after.perTurn > 1 && hands > 1
    const second = isDouble ? Math.max(0, after.looker.best(left)) : 0
    const used = isDouble ? after.looker.cards() : []
    const kept = afterShedding(after, isDouble ? left.filter((i) => !used.includes(i)) : left)
    const handsAfter = !option.play ? hands : hands - (isDouble ? 2 : 1)
    for (const pile of some) {
      option.totals.push(points + second + playOut(after, pile, kept, 0, handsAfter, option.play ? discardsLeft : discards - 1))
    }
  }
  const risk = bent(mind, 'risk') * 0.5
  const judge = (option: (typeof options)[number]) => {
    const { totals, play } = option
    const mean = totals.reduce((sum, each) => sum + each, 0) / totals.length
    const spread = risk === 0 ? 0 : Math.sqrt(totals.reduce((sum, each) => sum + (each - mean) ** 2, 0) / totals.length)
    option.value = totals.reduce((sum, each) => sum + good(each), 0) / totals.length + slope * (risk * spread + (play ? 0 : bent(mind, 'discard') * 4))
  }
  // A quick look at each, then a longer one at those that are still in it.
  const stages: [part: number, keep: number][] = [[0.2, 6], [0.3, 3], [0.5, 3]]
  let from = 0
  let still = options
  for (const [part, keep] of stages) {
    const to = Math.min(all.length, Math.max(from + 1, Math.round(from + part * all.length)))
    for (const option of still) look(option, all.slice(from, to))
    still.forEach(judge)
    still = highest(still, ({ value }) => value).slice(0, keep)
    from = to
    if (from >= all.length || still.length < 2) break
  }
  if (mind.slips > 0) {
    for (const option of still) {
      let luck: number
      ;[luck, seed] = random(seed)
      option.value += slope * mind.slips * (luck + random(seed * 31 + 7)[0] - 1)
    }
  }
  // Those that were left behind come after them, in the order of what was seen of them.
  const others = options.filter((option) => !still.includes(option))
  return [...highest(still, ({ value }) => value), ...highest(others, ({ value }) => value)].map(({ kept, ...rest }) => {
    const stay = kept.map((i) => hand[i])
    return { ...rest, kept: stay, gone: hand.filter((card) => !stay.includes(card)) }
  })
}
/** The table as it is once this hand lies there. What they hold stays as it is, so that cards keep their numbers. */
const withHand = (view: TarokerView, play: HandScore): TarokerView => ({
  ...view,
  players: view.players.map((player, seat) => (seat === view.you ? { ...player, played: [...player.played, { ...play, id: -1, size: play.cards.length, tarots: [] }] } : player)),
})
