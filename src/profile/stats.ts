import type { Played, PlayedRound } from './played'

/*
 * What somebody has done so far in one of the games. Only sums are kept, and of single rounds the last 24 and the five highest.
 * What is shown and why: docs/STATS.md.
 */

/** In how many rounds, and how many of those were won. */
export type Sum = readonly [rounds: number, won: number]
/** Against people, or against computer players. */
export interface Side {
  /** Won and lost. */
  games: [won: number, lost: number]
  rounds: Sum
  /** By kind, and then by the name of the thing. */
  used: Record<string, Record<string, Sum>>
  /** How often each kind of hand was played, which can be more than once in a round. */
  hands: Record<string, number>
  /** Rounds in which this was true: `first`, `short` and so on. */
  when: Record<string, Sum>
  /** Warot: for every card and every lane, by "rank.nth.lane". How often it was put there, and how often that round was won. */
  lanes: Record<string, Sum>
  /** Warot: how often each lane was attacked first. */
  hits: [number, number, number]
}
export interface Stats {
  people: Side
  bots: Side
  /** Rounds against computer players, by the strongest of them. */
  levels: Record<string, Sum>
  /** The last rounds, newest at the end. */
  last: boolean[]
  streak: { now: number; best: number }
  /** Everything else that can be added up, such as `points` and `beaten`. */
  sums: Record<string, number>
  /** The most there ever was: in a round, and under `game` in a whole game. */
  most: Record<string, number>
  highest: { points: number; hand: string; tarot?: string }[]
  tournaments: [won: number, played: number]
}

export const LAST_ROUNDS = 24
const HIGHEST = 5
/** A round of Warot with at most so many turns, of both together, is a short one. */
export const SHORT_ROUND = 12

const newSide = (): Side => ({ games: [0, 0], rounds: [0, 0], used: {}, hands: {}, when: {}, lanes: {}, hits: [0, 0, 0] })
export const newStats = (): Stats => ({ people: newSide(), bots: newSide(), levels: {}, last: [], streak: { now: 0, best: 0 }, sums: {}, most: {}, highest: [], tournaments: [0, 0] })

const plus = ([rounds, won]: Sum = [0, 0], isWon: boolean): Sum => [rounds + 1, won + (isWon ? 1 : 0)]
/** What is worth adding up. The rest is only for bounties. */
const SUMMED = ['points', 'beaten', 'kings', 'spells', 'items', 'bids']
const MOST = ['points', 'hand', 'bid', 'beaten']

function addRound(stats: Stats, { won, vs, used, did, was, lanes, best }: PlayedRound) {
  if (won === null) return
  const side = vs === 'people' ? stats.people : stats.bots
  const add = (sums: Record<string, Sum>, name: string) => void (sums[name] = plus(sums[name], won))
  side.rounds = plus(side.rounds, won)
  if (vs !== 'people') add(stats.levels, vs)
  for (const [kind, ids] of Object.entries(used)) for (const id of ids) add((side.used[kind] ??= {}), id)
  for (const [name, times] of Object.entries(did)) {
    if (name.startsWith('hand:')) side.hands[name.slice(5)] = (side.hands[name.slice(5)] ?? 0) + times
    if (name.startsWith('hit:')) side.hits[Number(name.slice(4)) as 0 | 1 | 2]++
    if (SUMMED.includes(name)) stats.sums[name] = (stats.sums[name] ?? 0) + times
    if (MOST.includes(name)) stats.most[name] = Math.max(stats.most[name] ?? 0, times)
  }
  for (const each of was) add(side.when, each)
  if (did.turns) add(side.when, did.turns <= SHORT_ROUND ? 'short' : 'long')
  for (const lane of lanes ?? []) add(side.lanes, lane.join('.'))
  stats.last = [...stats.last, won].slice(-LAST_ROUNDS)
  const now = won ? stats.streak.now + 1 : 0
  stats.streak = { now, best: Math.max(now, stats.streak.best) }
  if (best && did.points) stats.highest = [...stats.highest, { points: did.points, ...best }].sort((a, b) => b.points - a.points).slice(0, HIGHEST)
}

/** The stats with one more game in them. */
export function withPlayed(before: Stats, { rounds, end }: Pick<Played, 'rounds' | 'end'>): Stats {
  const stats = structuredClone(before)
  for (const round of rounds) addRound(stats, round)
  if (end?.points) stats.most.game = Math.max(stats.most.game ?? 0, end.points)
  if (end) {
    const side = end.vs === 'people' ? stats.people : stats.bots
    side.games[end.won ? 0 : 1]++
    if (end.isTournament) stats.tournaments = [stats.tournaments[0] + (end.won ? 1 : 0), stats.tournaments[1] + 1]
  }
  return stats
}
