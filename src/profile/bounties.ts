import { BOT_KINDS, GAMES, type Game } from '../data'
import texts from '../data/bounties.json'
import { random, randomBelow } from '../engine/random'
import type { Level, Played, PlayedRound } from './played'

/*
 * The bounty board: six a day, the same for everybody, because they come from the date. Every text in src/data/bounties.json
 * has a rule here that counts it exactly as it is written. Board and pay: docs/SHOP.md.
 */

export interface Bounty {
  /** Which note on the board: `taroker-hard`. */
  id: string
  game: Game
  level: Level
  text: string
  /** How much of it there has to be. */
  times: number
  pay: number
  /** The computer player it is about. */
  archetype?: string
}
type Rule = {
  /** What counts in a round that is over. */
  round?: (round: PlayedRound) => number
  /** What counts when a game has come to its end. */
  game?: (end: NonNullable<Played['end']>, archetype?: string) => number
  /** Added up, or the most there ever was at once. In a row: it begins anew after a round without it. */
  how?: 'most' | 'row'
}
const did = (name: string) => ({ did: counts }: PlayedRound) => counts[name] ?? 0
const won = (also: (round: PlayedRound) => boolean = () => true) => (round: PlayedRound) => Number(round.won === true && also(round))
const atLeast = (name: string, points: number) => (round: PlayedRound) => Number(did(name)(round) >= points)
const beaten = (level: Level) => ({ won: isWon, bots }: NonNullable<Played['end']>, archetype?: string) =>
  Number(isWon && bots.some((bot) => bot.level === level && (!archetype || bot.archetype === archetype)))

const BOTH: Record<string, Rule> = {
  'Win a round': { round: won() },
  'Win 3 rounds': { round: won() },
  'Win 3 rounds in a row': { round: won(), how: 'row' },
  'Finish a game': { game: () => 1 },
  'Beat a Normal bot': { game: beaten('normal') },
  'Beat a Hard {a} bot': { game: beaten('hard') },
}
const RULES: Record<Game, Record<string, Rule>> = {
  taroker: {
    ...BOTH,
    'Play a Flush': { round: did('hand:flush') },
    'Play 3 pairs': { round: did('hand:pair') },
    'Use 3 Rituals': { round: did('rituals') },
    'Play 4 Tarots': { round: did('tarots') },
    'Score 40 with one hand': { round: atLeast('hand', 40) },
    'Score 75 with one hand': { round: atLeast('hand', 75) },
    'Score 90 in one round': { round: atLeast('points', 90) },
    'Score 140 in one round': { round: atLeast('points', 140) },
    'Win a round without discarding': { round: won((round) => did('discards')(round) === 0) },
    'Play a Full House': { round: did('hand:full-house') },
    'Play a Straight Flush': { round: did('hand:straight-flush') },
    'Play 2 hands in one turn': { round: atLeast('inTurn', 2) },
    'Win a round with a Burden': { round: won(({ was }) => was.includes('burden')) },
    'Win a game without a Ritual': { game: ({ won: isWon, was }) => Number(isWon && was.includes('noRitual')) },
  },
  warot: {
    ...BOTH,
    'Beat 10 cards': { round: did('beaten') },
    'Use a Joker': { round: did('jokers') },
    'Cast 3 spells': { round: did('spells') },
    'Play a War item': { round: did('items') },
    'Win a bid in the auction': { round: did('bids') },
    'Win 2 bids in one auction': { round: atLeast('bids', 2) },
    'Win a round by turn 8': { round: won((round) => did('turns')(round) <= 8) },
    'Beat a King with an Ace': { round: did('ace') },
    'Win a round without drawing': { round: won((round) => did('draws')(round) === 0) },
    'Beat 3 cards with the same card': { round: did('streak'), how: 'most' },
    'Win a round without losing a card': { round: won((round) => did('lost')(round) === 0) },
    'Win a tournament': { game: ({ won: isWon, isTournament }) => Number(isWon && isTournament === true) },
    'Win with 5 cards or fewer left': { game: ({ won: isWon, left }) => Number(isWon && left !== undefined && left <= 5) },
    'Beat 2 Kings in one round': { round: did('kings'), how: 'most' },
  },
}
/** The rule for a text, as it is written in the data. */
export const ruleFor = (game: Game, text: string): Rule | undefined => RULES[game][text]

const LEVELS = ['easy', 'medium', 'hard'] as const
type Hardness = (typeof LEVELS)[number]
/** Which one of a list it is on a day. */
function ofDay<T>(list: readonly T[], day: number, slot: number): T {
  const [, seed] = random(Math.imul(day, 2654435761) ^ Math.imul(slot + 1, 40503))
  return list[randomBelow(list.length, seed)[0]]
}
export interface DayBounty extends Omit<Bounty, 'level'> {
  level: Hardness
  /** The text as it is in the data, with the gap for a name. */
  written: string
}
/** The six of a day, in the order they hang on the board: both games easy, both medium, both hard. Day 0 is 1 January 1970. */
export function bountiesOf(day: number): DayBounty[] {
  return LEVELS.flatMap((level, l) =>
    GAMES.map((game, g): DayBounty => {
      const { text, times } = ofDay(texts[game][level], day, l * 2 + g)
      const kind = ofDay(BOT_KINDS[game].archetypes, day, 10 + g)
      return {
        id: `${game}-${level}`, game, level, written: text, times, pay: texts.pay[level],
        text: text.replace('{a}', kind.name),
        ...(text.includes('{a}') && { archetype: kind.id }),
      }
    }),
  )
}

/** How far somebody is with the bounties of a day. What was counted in a row is kept under `row`. */
export interface Board {
  day: number
  counts: Record<string, number>
  row: Record<string, number>
  paid: string[]
}
export const newBoard = (day: number): Board => ({ day, counts: {}, row: {}, paid: [] })
export const isDone = (board: Board, { id, times }: Pick<Bounty, 'id' | 'times'>) => (board.counts[id] ?? 0) >= times
/** Finished, but not collected yet. */
export const toCollect = (board: Board) => bountiesOf(board.day).filter((bounty) => isDone(board, bounty) && !board.paid.includes(bounty.id))

/** The board after a game, or a part of one. */
export function counted(board: Board, { game, rounds, end }: Pick<Played, 'game' | 'rounds' | 'end'>): Board {
  const counts = { ...board.counts }
  const row = { ...board.row }
  for (const bounty of bountiesOf(board.day)) {
    const { id, times } = bounty
    const rule = ruleFor(bounty.game, bounty.written)
    if (bounty.game !== game || !rule || (counts[id] ?? 0) >= times) continue
    let now = counts[id] ?? 0
    for (const round of rounds) {
      const more = rule.round?.(round) ?? 0
      // An extra hand that only settles a tie is no round, so it cannot break a row either.
      if (rule.how === 'row' && round.won !== null) row[id] = more > 0 ? (row[id] ?? 0) + more : 0
      now = now >= times ? now : rule.how === 'row' ? (row[id] ?? 0) : rule.how === 'most' ? Math.max(now, more) : now + more
    }
    if (end) now += rule.game?.(end, bounty.archetype) ?? 0
    if (now > 0) counts[id] = Math.min(now, times)
    else delete counts[id]
  }
  return { ...board, counts, row }
}
