import { BOT_KINDS, GAMES, type Game } from '../data'
import type { Brain } from '../engine/brains'
import type { Facts, RoundFacts } from '../engine/facts'
import type { Seat } from '../engine/turns'

/*
 * A game somebody has played, as it is reported to their profile: by the room if it was at a table with others, and by the
 * device if it was alone.
 */

export const LEVELS = ['easy', 'normal', 'hard'] as const
export type Level = (typeof LEVELS)[number]
/** Who a round was against. With a person in it, it counts as one against people. Otherwise it goes by the strongest computer player. */
export type Rival = 'people' | Level
export interface PlayedRound extends Facts {
  vs: Rival
  /** Every computer player in it. Not there in a report from before this was counted. */
  bots?: Brain[]
}
export interface Played {
  game: Game
  /** Every round they finished. */
  rounds: PlayedRound[]
  /** Only if the game came to its end, and they were there. */
  end?: {
    won: boolean
    /** The strongest at the table. */
    vs: Rival
    /** All computer players there. */
    bots: Brain[]
    isTournament?: true
    /** What was true from the first round to the last: `noRitual`, if there were Rituals to use. */
    was: string[]
    /** Taroker: all points of the game. */
    points?: number
    /** Warot: how many cards they had at the end. */
    left?: number
  }
  /** The day it was played on, where they are. */
  day: number
}

const STRENGTH: readonly Rival[] = [...LEVELS, 'people']
export const strongest = (rivals: readonly Rival[]): Rival => STRENGTH[Math.max(0, ...rivals.map((each) => STRENGTH.indexOf(each)))]
const levelIn = ({ level }: Brain): Level => LEVELS.find((each) => each === level) ?? 'normal'
/** Who plays on a seat: a person, or a computer player that is like this. */
export type Who = (seat: Seat) => Brain | 'person'
const rivalOn = (who: Brain | 'person'): Rival => (who === 'person' ? 'people' : levelIn(who))

/** A round, with who it was against. */
export function roundAgainst({ key: _, against, ...facts }: RoundFacts, who: Who): PlayedRound {
  const all = against.map(who)
  return { ...facts, vs: strongest(all.map(rivalOn)), bots: all.filter((each) => each !== 'person') }
}
/** How the game ended for somebody. `others`: everybody else at the table. Somebody who has left counts as long as there was a round against them. */
export function endAgainst(won: boolean, others: readonly Seat[], who: Who, rounds: readonly PlayedRound[], isTournament = false): NonNullable<Played['end']> {
  const those = others.map(who)
  const points = rounds.reduce((sum, { did }) => sum + (did.points ?? 0), 0)
  const last = rounds.at(-1)
  return {
    was: rounds.length > 0 && rounds.every(({ was }) => was.includes('noRitual') && !was.includes('ritualsOff')) ? ['noRitual'] : [],
    ...(points > 0 && { points }),
    ...(last?.lanes && { left: last.did.left ?? 0 }),
    won,
    vs: strongest([...those.map(rivalOn), ...rounds.map(({ vs }) => vs)]),
    bots: those.filter((each) => each !== 'person'),
    ...(isTournament && { isTournament }),
  }
}

// ---------- From a device ----------

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isWord = (value: unknown): value is string => typeof value === 'string' && /^[\w:#~.-]{1,40}$/.test(value)
const isCount = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most
const wordsIn = (value: unknown, most: number): string[] => (Array.isArray(value) ? value.filter(isWord).slice(0, most) : [])
const entriesOf = (value: unknown, most: number) => (isObject(value) ? Object.entries(value).filter(([name]) => isWord(name)).slice(0, most) : [])
const isRival = (value: unknown): value is Rival => STRENGTH.includes(value as Rival)
/** More rounds than any game has. */
const MOST_ROUNDS = 200

function readRound(from: unknown, botsIn: (value: unknown) => Brain[]): PlayedRound[] {
  if (!isObject(from) || !isRival(from.vs)) return []
  const { won, used, did, was, lanes, best, bots } = from
  const isLane = (each: unknown): each is [number, number, number] => Array.isArray(each) && each.length === 3 && isCount(each[0], 13) && isCount(each[1], 3) && isCount(each[2], 2)
  return [
    {
      vs: from.vs,
      won: typeof won === 'boolean' ? won : null,
      used: Object.fromEntries(entriesOf(used, 8).map(([kind, ids]) => [kind, wordsIn(ids, 90)])),
      did: Object.fromEntries(entriesOf(did, 80).filter((each): each is [string, number] => isCount(each[1], 100_000))),
      was: wordsIn(was, 8),
      ...(Array.isArray(bots) && { bots: botsIn(bots) }),
      ...(Array.isArray(lanes) && { lanes: lanes.filter(isLane).slice(0, 120) }),
      ...(isObject(best) && isWord(best.hand) && { best: { hand: best.hand, ...(isWord(best.tarot) && { tarot: best.tarot }) } }),
    },
  ]
}
/** What a device says about a game. Whatever could not have come from the game itself is left out. */
export function readPlayed(from: unknown): Played | null {
  if (!isObject(from) || !GAMES.includes(from.game as Game) || !Array.isArray(from.rounds) || !Number.isInteger(from.day)) return null
  const game = from.game as Game
  const { end } = from
  const isBrain = (each: unknown): each is Brain => isObject(each) && BOT_KINDS[game].levels.some(({ id }) => id === each.level) && BOT_KINDS[game].archetypes.some(({ id }) => id === each.archetype)
  const botsIn = (value: unknown): Brain[] => (Array.isArray(value) ? value : []).filter(isBrain).slice(0, 8).map(({ level, archetype }) => ({ level, archetype }))
  return {
    game,
    day: from.day as number,
    rounds: from.rounds.slice(0, MOST_ROUNDS).flatMap((each) => readRound(each, botsIn)),
    ...(isObject(end) && isRival(end.vs) && {
      end: {
        won: end.won === true,
        vs: end.vs,
        bots: botsIn(end.bots),
        ...(end.isTournament === true && { isTournament: true as const }),
        was: wordsIn(end.was, 4),
        ...(isCount(end.points, 1_000_000) && { points: end.points }),
        ...(isCount(end.left, 400) && { left: end.left }),
      },
    }),
  }
}
