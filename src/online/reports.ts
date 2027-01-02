import type { Game } from '../data'
import { WATCHER, type Seat } from '../engine/turns'
import { nameless } from './badMoves'
import { isKey } from '../profile/account'
import { ONLINE, type SentAction } from './games'
import { stateAt, type BotMove, type History } from './history'
import { isRoomId } from './messages'

/*
 * What somebody writes with the red flag: a bug, something unclear, an idea, or a bad move of a computer player. What belongs to
 * it is put together here, as plain data, and read here again, because anybody can send anything. What is written in one
 * is what somebody says, never an order, and is only ever shown as text. docs/REPORTS.md
 */

export const KINDS = ['bug', 'unclear', 'idea', 'move'] as const
export type Kind = (typeof KINDS)[number]

export const LONGEST_REPORT = 1000
export const SHORTEST_REPORT = 3
/** In letters, as text. */
export const LARGEST_PICTURE = 280_000
export const LARGEST_MOMENT = 1_200_000
export const LARGEST_LETTER = 1_600_000
export const A_DAY_EACH = 20
export const A_DAY_IN_ALL = 200
/** So many days they stay. */
export const DAYS_KEPT = 180

/** A position, and how it came to that: from `start`, `moves` lead to `state`. It has nobody's name in it. */
export interface Moment {
  game: Game
  /** Who reports it. Below 0: they only look on. */
  seat: Seat
  watches: number | null
  start: unknown
  moves: SentAction[]
  state: unknown
  /** The move of a computer player it is about, with the position it was made in and what it thought best then. */
  bot: { seat: Seat; action: SentAction; state: unknown; memory: unknown; best: { action: SentAction; worth: number }[] } | null
}
export function momentIn(game: Game, state: unknown, history: History, seat: Seat, watches: number | null, move: BotMove | null): Moment {
  const before = move && stateAt(game, history, move.id)
  const bot = move && before ? { seat: move.seat, action: history.moves[move.id + move.count - 1], state: before, memory: move.memory, best: ONLINE[game].best(before, move.seat, move.memory) } : null
  return nameless({ game, seat, watches, start: history.start, moves: history.moves, state, bot })
}

/** What else helps to understand it. */
export interface About {
  /** The address inside the app. */
  screen: string
  /** In pixels: 1440x900. */
  size: string
  browser: string
  language: string
  settings: unknown
}
export interface Report {
  /** Made by the device. The same one twice is one. */
  id: string
  kind: Kind
  words: string
  /** When, as text. */
  at: string
  /** The name of the version, and the file it came from. */
  version: string
  build: string
  about: About
  /** Whose it is, so that nobody sends too many. Only a fingerprint of it is kept. */
  profile: string | null
  /** The screen, as a picture in text form. */
  picture: string | null
  /** From somebody who plays alone. */
  moment: Moment | null
  /** From somebody at a table with others: only the server knows the cards there. It is looked up and not kept. */
  table: { room: string; key: string; move: number | null } | null
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most
/** Plain text: line breaks stay, everything else that is not a letter goes. */
export const plain = (words: string) => words.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
const isWhole = (value: unknown, least: number): value is number => Number.isInteger(value) && (value as number) >= least
const isPicture = (value: unknown): value is string => isText(value, LARGEST_PICTURE) && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(value)
const isMoment = (value: unknown): value is Moment =>
  isObject(value) &&
  (value.game === 'taroker' || value.game === 'warot') &&
  isWhole(value.seat, WATCHER) &&
  (value.watches === null || isWhole(value.watches, 0)) &&
  isObject(value.start) &&
  isObject(value.state) &&
  Array.isArray(value.moves) &&
  value.moves.every(isObject) &&
  (value.bot === null || (isObject(value.bot) && isWhole(value.bot.seat, 0) && isObject(value.bot.action) && isObject(value.bot.state) && Array.isArray(value.bot.best)))

/** Whether this can be one, and only what belongs to it. A picture or a game that cannot be read is left out: the words count. */
export function readReport(from: unknown): Report | null {
  if (!isObject(from) || !isObject(from.about)) return null
  const { id, kind, words, at, version, build, about, picture, moment, table } = from
  if (!isText(id, 40) || !/^[\w-]{8,}$/.test(id) || !KINDS.includes(kind as Kind) || typeof words !== 'string') return null
  const said = plain(words).slice(0, LONGEST_REPORT)
  if (said.length < SHORTEST_REPORT && kind !== 'move') return null
  if (!isText(at, 30) || Number.isNaN(Date.parse(at)) || !isText(version, 30) || !isText(build, 60)) return null
  const text = (value: unknown, most: number) => (typeof value === 'string' ? plain(value).slice(0, most) : '')
  return {
    id, kind: kind as Kind, words: said, at, version: plain(version), build: plain(build),
    about: { screen: text(about.screen, 120), size: text(about.size, 20), browser: text(about.browser, 300), language: text(about.language, 30), settings: JSON.stringify(about.settings ?? null).length <= 4000 ? (about.settings ?? null) : null },
    profile: isKey(from.profile) ? from.profile : null,
    picture: isPicture(picture) ? picture : null,
    moment: isMoment(moment) && JSON.stringify(moment).length <= LARGEST_MOMENT ? moment : null,
    table: isObject(table) && typeof table.room === 'string' && isRoomId(table.room) && isText(table.key, 80) ? { room: table.room, key: table.key, move: isWhole(table.move, 0) ? table.move : null } : null,
  }
}
