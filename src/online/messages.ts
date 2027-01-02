import type { Game } from '../data'
import type { Brain, Chosen } from '../engine/brains'
import type { Person } from '../engine/people'
import type { Reaction } from '../engine/reactions'
import type { Brings } from '../profile/brings'
import type { Answer } from '../profile/profile'
import type { KeptMove } from './badMoves'

/*
 * What devices and the room say to each other. Every message is one small JSON object with a `type`.
 * Nothing a device sends is trusted: `room.ts` reads each message as if anyone could have made it.
 */

/** What a table is called in its address, `/t/m4kq7wd2xv`. Nobody has to read or type it, and nobody can guess it. */
export const ID_LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789'
export const ID_LENGTH = 10
export const isRoomId = (text: string) => text.length === ID_LENGTH && [...text].every((letter) => ID_LETTERS.includes(letter))

export const LONGEST_PASSWORD = 12
/** A party password: no spaces, and short. Empty means that there is none. */
export const typedPassword = (text: string) => [...text.normalize('NFC').replace(/\s/g, '')].slice(0, LONGEST_PASSWORD).join('')
export const isSamePassword = (one: string, two: string) => typedPassword(one).toLowerCase() === typedPassword(two).toLowerCase()

/** From a device. */
export type ToRoom =
  /**
   * The first thing every connection says. `key` is the secret of the seat it had before. `tab` tells one window from
   * another: the same window that comes back takes its seat over from its own old connection. `watch`: it only looked on
   * when the connection went, and does not want a seat now. `tests`: this device looks for bad moves of computer players.
   * `profile`: where what they earn goes, and `zone`: how many minutes their clock is behind that of the world.
   */
  | { type: 'hello'; person: Person; key: string | null; tab: string; version: string; watch?: true; tests?: true; profile?: string; zone?: number }
  /** They changed their name, character or colour. */
  | { type: 'person'; person: Person }
  /** The host adds a computer player, or takes the one in this seat away. `chosen`: what the new one is like. */
  | { type: 'seat'; change: 'add' | number; chosen?: Chosen }
  /** The host chooses how well a computer player thinks and how it likes to play, or how all of them do. */
  | { type: 'bot'; seat: number | 'all'; chosen: Chosen }
  /** Before a game: gives up their own seat to look on, or takes one again. */
  | { type: 'stand' }
  | { type: 'sit' }
  | { type: 'settings'; settings: unknown }
  /** They have another deck, or other looks on their cards: the room looks it up in their profile. With `start` they take the deck that everybody begins with. With `dye` only the special colour of their name has changed. */
  | { type: 'deck'; start?: true; dye?: true }
  /** The host sets one for the list of open tables, or takes it away. */
  | { type: 'password'; password: string }
  | { type: 'start' }
  /** `number` is that of the view it was made for. With `out`, their time ran out, and `action` is the hand they had picked. */
  | { type: 'action'; number: number; action: unknown; out?: true }
  /** Ready for what comes next, in a game that waits for everyone. `number` is that of the view it is about, so a late one does no harm. */
  | { type: 'ready'; number: number }
  /**
   * The places in your own hand that are raised, in your own turn. Never which cards they are, and never Tarots. It is no
   * part of the game: the room only passes it on, and drops it when it comes too late.
   */
  | { type: 'raised'; number: number; places: number[] }
  /** In a tournament: the round somebody who waits or has no seat wants to look into, by its name, or null for the board. */
  | { type: 'watch'; round: number | null }
  /** Everything up to this view has been shown. */
  | { type: 'shown'; number: number }
  /** The game is over: back to the room. */
  | { type: 'again' }
  | { type: 'leave' }
  /** Which moves did the computer players make last? And: this one was bad, for this reason. */
  | { type: 'moves' }
  | { type: 'badMove'; id: number; words: string }
  | { type: 'pong' }

export interface RoomSeat {
  person: Person
  kind: 'person' | 'computer'
  /** No connection right now, or gone so long that the computer plays on for them. Someone who left stays `played`. */
  away: 'lost' | 'played' | null
  /** A person at a table where everyone brings a deck: how many cards are in it. What they are is never told to anybody. */
  deck?: { cards: number } | 'unready' | 'asked'
  /** The looks their cards wear. */
  worn?: Brings['worn']
  /** A computer player: what the host has chosen for it. */
  chosen?: Chosen
  /** What it really was, for everybody, once the game is over and never before. */
  brain?: Brain
}
/** What everyone in a room may know about it. */
export interface RoomNews {
  id: string
  game: Game
  /** Everyone brings a deck of their own. */
  mode?: 'decks'
  seats: RoomSeat[]
  /** Who looks on without a seat. Empty during a game: then nobody is told more than how many there are. */
  watchers: Person[]
  eyes: number
  /** A seat, or below zero somebody without one: see `eyeAt`. */
  host: number
  /** Taroker's settings, for the next game. */
  settings: unknown
  isPlaying: boolean
  /** Whether the list of open tables asks for a password. */
  isLocked: boolean
  /** The number of the game that is on the table, also when it is over. Null once somebody has gone back to the room. */
  table: number | null
  /** Who is ready for what comes next, by seat. Null while the game does not wait for that. */
  ready: boolean[] | null
}
/** Watchers are numbered as well, as if they had seats: the first is -1, the next -2, and so on. */
export const eyeAt = (place: number) => -1 - place
/** So many can watch at one table. */
export const MOST_WATCHERS = 8
export type Refusal =
  | 'no-room'
  /** There is not even room for another watcher. */
  | 'full'
  /** This window has another version than the server. */
  | 'version'
  /** Another window has taken over this seat. */
  | 'elsewhere'
  /** Only a move or a change that is not allowed. Nothing else happens. */
  | 'move'

/** To a device. */
export type FromRoom =
  /** Only the host is ever told the password. */
  | { type: 'room'; room: RoomNews; you: number; key: string; password?: string }
  /**
   * How things stand, for this player's eyes. Of the log only what is new or has changed is sent: `log` belongs behind the
   * first `from` lines that the device has already. `left` is what is left of their time, in milliseconds, if it runs already.
   */
  | { type: 'view'; number: number; game: number; view: { log: unknown[] }; from: number; left: number | null }
  /** Somebody raises these places of their hand. It only holds until the next view. */
  | { type: 'raised'; seat: number; places: number[] }
  /** The last moves of the computer players in the round of whoever asked. */
  | { type: 'moves'; moves: KeptMove[] }
  /** What a computer player thinks of what has just happened, at its place in the round. Everybody who sees it gets the same. */
  | ({ type: 'react' } & Reaction)
  /** What you have earned with this game. It is in your profile already. */
  | { type: 'earned'; game: number; answer: Answer }
  | { type: 'refused'; why: Refusal; text?: string; game?: Game }
  | { type: 'ping' }

/** The largest message a device may send, and how many in a second. */
export const LARGEST = 16 * 1024
export const MOST_A_SECOND = 20
/** Between two words about the raised places of a hand, in milliseconds. */
export const RAISED_EVERY = 200

/** The room asks every connection for a sign of life this often. One that has not answered twice in a row is gone. */
export const PING_EVERY = 10_000
export const QUIET = 19_000

/** What a connection is closed with when it should not come back by itself. */
export const CLOSED_FOR_GOOD = 4001
/** And when it may try again. */
export const CLOSED_FOR_NOW = 4002

// ---------- The list of open tables ----------

type Face = Pick<Person, 'character' | 'color' | 'wears' | 'special'>
/** What anybody may see of a table that waits for people, or that can be watched. */
export interface OpenTable {
  /** Whoever wants in knocks here. It says nothing about the address of the table. */
  door: string
  game: Game
  mode?: 'decks'
  host: Face & { name: string }
  /** The people who sit there, and how many could in all. */
  people: Face[]
  size: number
  isLocked: boolean
  /** They are playing already. Whoever comes now looks on. */
  isPlayed?: true
}
export type ToLobby = { type: 'knock'; door: string; password?: string } | { type: 'pong' }
export type FromLobby =
  | { type: 'tables'; tables: OpenTable[] }
  /** Come in: this is the address. */
  | { type: 'enter'; id: string }
  | { type: 'closed'; why: 'password' | 'gone' }
