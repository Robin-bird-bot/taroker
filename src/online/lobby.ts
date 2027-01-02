import type { Game } from '../data'
import { isSamePassword, type FromLobby, type OpenTable } from './messages'
import { FORGOTTEN, type Listing } from './room'

/*
 * The list of open tables, as plain data and plain code. Every room says by itself how it stands on the list. The list knows
 * the address and the password of each table, and tells them to nobody who has not knocked with the right one.
 */

interface Entry {
  id: string
  door: string
  listing: Listing
  /** The last time its room said anything. */
  saidAt: number
}
/** In the order they were put on the list: the newest is last. */
export type Lobby = Entry[]
export const EMPTY: Lobby = []

const isSame = (one: Listing, two: Listing) => JSON.stringify(one) === JSON.stringify(two)

/** A room says how it stands now, or that it does not wait for anybody. `door` is a name for it on the list, new each time. */
export function put(lobby: Lobby, id: string, listing: Listing | null, now: number, door: string): Lobby {
  // A room that has not said anything for so long is gone, whatever became of it.
  const alive = lobby.filter(({ saidAt }) => now - saidAt < FORGOTTEN)
  const before = alive.find((entry) => entry.id === id)
  if (!listing) return before || alive.length < lobby.length ? alive.filter((entry) => entry !== before) : lobby
  if (!before) return [...alive, { id, door, listing, saidAt: now }]
  return isSame(before.listing, listing) && alive.length === lobby.length && now - before.saidAt < FORGOTTEN / 4 ? lobby : alive.map((entry) => (entry === before ? { ...entry, listing, saidAt: now } : entry))
}

/** What everyone sees who looks for a table of this game: those that wait for people, and below them those that are being played. */
export const tablesOf = (lobby: Lobby, game: Game): OpenTable[] =>
  lobby.filter(({ listing }) => listing.game === game).sort((a, b) => Number(a.listing.isPlayed ?? false) - Number(b.listing.isPlayed ?? false)).map(({ door, listing: { password, ...listing } }) => ({ ...listing, door, isLocked: password !== '' }))

/** A friend of somebody at this table wants in. */
export function visit(lobby: Lobby, id: string, password: unknown): FromLobby {
  return knock(lobby, lobby.find((each) => each.id === id)?.door, password)
}
/** Somebody wants in. */
export function knock(lobby: Lobby, door: unknown, password: unknown): FromLobby {
  const entry = lobby.find((each) => each.door === door && door !== undefined)
  if (!entry) return { type: 'closed', why: 'gone' }
  const { listing, id } = entry
  if (listing.password && !(typeof password === 'string' && isSamePassword(password, listing.password))) return { type: 'closed', why: 'password' }
  return { type: 'enter', id }
}
