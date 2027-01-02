import { BOT_KINDS, GAMES, type Game } from '../data'
import texts from '../data/bounties.json'
import { HANDS, placeOf } from '../games/taroker/hands'
import { dayOfWeek, ofDay } from './days'
import type { Level, Played, PlayedRound } from './played'

/*
 * The bounty board: six a day and two a week, the same for everybody, because they come from the date. Every text in
 * src/data/bounties.json has a rule here that counts it exactly as it is written. Board and pay: docs/SHOP.md.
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
/** Hands that are at least as strong as this one. */
const orBetter = (least: Parameters<typeof placeOf>[0]) => (round: PlayedRound) => HANDS.slice(0, placeOf(least) + 1).reduce((sum, { id }) => sum + did(`hand:${id}`)(round), 0)
const atLeast = (name: string, points: number) => (round: PlayedRound) => Number(did(name)(round) >= points)
const beaten = (level: Level) => ({ won: isWon, bots }: NonNullable<Played['end']>, archetype?: string) =>
  Number(isWon && bots.some((bot) => bot.level === level && (!archetype || bot.archetype === archetype)))
const cup = ({ won: isWon, isTournament }: NonNullable<Played['end']>) => Number(isWon && isTournament === true)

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
    'Score 2,000 in all': { round: did('points') },
    'Win 15 rounds': { round: won() },
    'Play 12 hands of Full House or better': { round: orBetter('full-house') },
    'Play 50 Tarots': { round: did('tarots') },
    'Play 30 Rituals': { round: did('rituals') },
    'Win 4 games against Hard bots': { game: beaten('hard') },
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
    'Win a tournament': { game: cup },
    'Win with 5 cards or fewer left': { game: ({ won: isWon, left }) => Number(isWon && left !== undefined && left <= 5) },
    'Beat 2 Kings in one round': { round: did('kings'), how: 'most' },
    'Kill 200 cards': { round: did('kills') },
    'Win 20 rounds': { round: won() },
    'Win 12 bids in the auction': { round: did('bids') },
    'Cast 50 spells': { round: did('spells') },
    'Win 3 tournaments': { game: cup },
    'Kill 25 Kings and Queens': { round: did('royals') },
  },
}
/** The rule for a text, as it is written in the data. */
export const ruleFor = (game: Game, text: string): Rule | undefined => RULES[game][text]

const LEVELS = ['easy', 'medium', 'hard'] as const
type Hardness = (typeof LEVELS)[number]
export interface DayBounty extends Omit<Bounty, 'level'> {
  level: Hardness | 'weekly'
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

/** The day a week has begun on: new ones come every Sunday. */
export const sundayOf = (day: number) => day - dayOfWeek(day)
/** The two of the week a day is in, one for each game. They take turns, so that none comes again before all others were there. */
export function weekliesOf(day: number): DayBounty[] {
  const week = Math.floor(sundayOf(day) / 7)
  return GAMES.map((game, g): DayBounty => {
    const list = texts.weekly[game]
    // One game goes through its list from the front, and the other from the back.
    const at = g === 0 ? week : -week
    const { text, times } = list[((at % list.length) + list.length) % list.length]
    return { id: `${game}-weekly`, game, level: 'weekly', written: text, text, times, pay: texts.weekly.pay }
  })
}

/** How far somebody is with the bounties of a day, or of a week. What was counted in a row is kept under `row`. */
export interface Board {
  /** For a week the Sunday it has begun on. */
  day: number
  isWeek?: true
  counts: Record<string, number>
  row: Record<string, number>
  paid: string[]
}
export const newBoard = (day: number): Board => ({ day, counts: {}, row: {}, paid: [] })
export const newWeek = (day: number): Board => ({ ...newBoard(sundayOf(day)), isWeek: true })
/** Everything that hangs on a board. */
export const onBoard = ({ day, isWeek }: Pick<Board, 'day' | 'isWeek'>) => (isWeek ? weekliesOf(day) : bountiesOf(day))
export const isDone = (board: Board, { id, times }: Pick<Bounty, 'id' | 'times'>) => (board.counts[id] ?? 0) >= times
/** Finished, but not collected yet. */
export const toCollect = (board: Board) => onBoard(board).filter((bounty) => isDone(board, bounty) && !board.paid.includes(bounty.id))

/** The board after a game, or a part of one. */
export function counted(board: Board, { game, rounds, end }: Pick<Played, 'game' | 'rounds' | 'end'>): Board {
  const counts = { ...board.counts }
  const row = { ...board.row }
  for (const bounty of onBoard(board)) {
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
