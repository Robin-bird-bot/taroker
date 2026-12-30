import type { Game } from '../data'
import type { Person } from '../engine/people'

/*
 * What devices and the room say to each other. Every message is one small JSON object with a `type`.
 * Nothing a device sends is trusted: `room.ts` reads each message as if anyone could have made it.
 */

/** Four letters, none of them a vowel, so that a code never spells a word. Y looks too much like a V when it is read out. */
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
export const CODE_LENGTH = 4
export const isCode = (text: string) => text.length === CODE_LENGTH && [...text].every((letter) => CODE_LETTERS.includes(letter))

/** From a device. */
export type ToRoom =
  /**
   * The first thing every connection says. `key` is the secret of the seat it had before. `tab` tells one window from
   * another: the same window that comes back takes its seat over from its own old connection.
   */
  | { type: 'hello'; person: Person; key: string | null; tab: string; version: string }
  /** They changed their name, character or colour. */
  | { type: 'person'; person: Person }
  /** The host adds a computer player, or takes the one in this seat away. */
  | { type: 'seat'; change: 'add' | number }
  | { type: 'settings'; settings: unknown }
  | { type: 'start' }
  /** `number` is that of the view it was made for. With `out`, their time ran out, and `action` is the hand they had picked. */
  | { type: 'action'; number: number; action: unknown; out?: true }
  /** Everything up to this view has been shown. */
  | { type: 'shown'; number: number }
  /** The game is over: back to the room. */
  | { type: 'again' }
  | { type: 'leave' }
  | { type: 'pong' }

export interface RoomSeat {
  person: Person
  kind: 'person' | 'computer'
  /** No connection right now, or gone so long that the computer plays on for them. Someone who left stays `played`. */
  away: 'lost' | 'played' | null
}
/** What everyone in a room may know about it. */
export interface RoomNews {
  code: string
  game: Game
  seats: RoomSeat[]
  host: number
  /** Taroker's settings, for the next game. */
  settings: unknown
  isPlaying: boolean
  /** The number of the game that is on the table, also when it is over. Null once somebody has gone back to the room. */
  table: number | null
}
export type Refusal =
  | 'no-room'
  | 'full'
  | 'started'
  /** This window has another version than the server. */
  | 'version'
  /** Another window has taken over this seat. */
  | 'elsewhere'
  /** Only a move or a change that is not allowed. Nothing else happens. */
  | 'move'

/** To a device. */
export type FromRoom =
  | { type: 'room'; room: RoomNews; you: number; key: string }
  /**
   * How things stand, for this player's eyes. Of the log only what is new or has changed is sent: `log` belongs behind the
   * first `from` lines that the device has already. `left` is what is left of their time, in milliseconds, if it runs already.
   */
  | { type: 'view'; number: number; game: number; view: { log: unknown[] }; from: number; left: number | null }
  | { type: 'refused'; why: Refusal; text?: string }
  | { type: 'ping' }

/** The largest message a device may send, and how many in a second. */
export const LARGEST = 16 * 1024
export const MOST_A_SECOND = 20

/** The room asks every connection for a sign of life this often. One that has not answered twice in a row is gone. */
export const PING_EVERY = 10_000
export const QUIET = 19_000

/** What a connection is closed with when it should not come back by itself. */
export const CLOSED_FOR_GOOD = 4001
/** And when it may try again. */
export const CLOSED_FOR_NOW = 4002
