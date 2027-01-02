import type { Game } from '../data'
import { readPerson, type Person } from '../engine/people'
import type { Base } from '../online/base'
import { isRoomId, type FromLobby } from '../online/messages'
import { isUsername } from './usernames'

/*
 * Who is friends with whom: everything under /api/profile/friends. Who is online is not in the database, see `line.ts`.
 * docs/PROFILES.md, "Friends"
 */

export const MOST_FRIENDS = 200
/** Requests that nobody has answered yet. */
export const MOST_ASKED = 20
/** So many that came in are shown. */
const MOST_ASKS = 50
/** After that a request is forgotten, and they can ask once more. */
const FORGETS = 30 * 864e5

/** What somebody is doing. `alone`: a game against computer players, where nobody can look on. */
export type Doing = { at: 'menu' } | { at: 'alone'; game: Game } | { at: 'table' | 'playing' | 'watching'; game: Game; room: string }
/** The same as others see it: never at which table. */
export interface Shown {
  at: Doing['at']
  game?: Game
}
/** Whether somebody is there, and if not, when they were last. */
export interface Stand {
  isOnline: boolean
  doing: Shown | null
  seen: number | null
}
export interface Somebody {
  username: string
  face: Person | null
}
export interface Friend extends Somebody, Stand {
  bell: boolean
}
export interface FriendList {
  friends: Friend[]
  /** They want to be friends with you. */
  asks: Somebody[]
  /** You want to be friends with them. Whether they have said no is not in here. */
  asked: Somebody[]
  blocked: Somebody[]
}
export type NoFriend =
  /** There is no such username. */
  | 'nobody'
  | 'self'
  | 'friends'
  | 'blocked'
  /** One of the two has as many friends as can be. */
  | 'full'
  | 'requests'
  /** They are not there any more, or not at a table. */
  | 'gone'
  | 'password'

/** What one profile can be told about another. */
export interface Near {
  /** Their list has changed. */
  refreshed(): Promise<void>
  /** False if they are not there. */
  invited(from: Somebody, game: Game, room: string): Promise<boolean>
  /** The table they are at, for the server alone. */
  roomNow(): Promise<string | null>
}
export interface FriendTools {
  db: Base
  home(id: string): Near
  /** Knocks at a table, wherever it is on the list. */
  visit(room: string, password: unknown): Promise<FromLobby>
  now: number
}

interface Row {
  other: string
  state: 'asked' | 'quiet' | 'friends' | 'blocked'
  bell: number
  at: number
  username: string
  face: string | null
}
export const faceOf = (face: string | null): Person | null => {
  try {
    if (face === null) return null
    const kept = JSON.parse(face) as Person
    // The server has put the special colour there itself.
    return { ...readPerson(kept), ...(typeof kept.special === 'string' && { special: kept.special }) }
  } catch {
    return null
  }
}
const somebody = ({ username, face }: Row): Somebody => ({ username, face: faceOf(face) })

/** Everybody on somebody's list, without what only their own profile knows. */
export async function rowsOf(db: Base, me: string, now: number): Promise<{ friends: Row[] } & Omit<FriendList, 'friends'>> {
  const [mine, theirs] = await db.batch<Row>([
    db.prepare('SELECT other, state, bell, at, username, face FROM friends JOIN people ON people.profile = other WHERE friends.profile = ?1 ORDER BY at DESC').bind(me),
    db.prepare(`SELECT friends.profile AS other, state, bell, at, username, face FROM friends JOIN people ON people.profile = friends.profile WHERE other = ?1 AND state = 'asked' ORDER BY at DESC LIMIT ${MOST_ASKS}`).bind(me),
  ])
  const all = (...states: Row['state'][]) => mine.results.filter(({ state }) => states.includes(state))
  return { friends: all('friends'), asks: theirs.results.map(somebody), asked: all('asked', 'quiet').filter(({ at }) => at > now - FORGETS).map(somebody), blocked: all('blocked').map(somebody) }
}
/** Everybody who wants to know when somebody comes or goes, with their own bell for them. */
export const friendsOf = async (db: Base, me: string) =>
  (await db.prepare(`SELECT other, bell FROM friends WHERE profile = ?1 AND state = 'friends'`).bind(me).run<{ other: string }>()).results.map(({ other }) => other)
export const areFriends = async (db: Base, me: string, other: string) => (await db.prepare(`SELECT 1 FROM friends WHERE profile = ?1 AND other = ?2 AND state = 'friends'`).bind(me, other).first()) !== null

const PAIR = '((profile = ?1 AND other = ?2) OR (profile = ?2 AND other = ?1))'
/** Both want it: then they are friends, also when both have asked in the same moment. */
const joined = (db: Base, me: string, other: string, now: number) =>
  db.prepare(`UPDATE friends SET state = 'friends', bell = 1, at = ?3 WHERE ${PAIR} AND state <> 'friends' AND (SELECT count(*) FROM friends WHERE ${PAIR} AND state <> 'blocked') = 2`).bind(me, other, now)

export async function friendsAt(path: string, from: Record<string, unknown>, me: { profile: string; username: string; face: string | null }, { db, home, visit, now }: FriendTools): Promise<object | null> {
  const mine = me.profile
  const { username } = from
  if (!isUsername(username)) return { no: 'nobody' }
  if (username === me.username) return { no: 'self' }
  const found = await db.prepare('SELECT profile FROM people WHERE username = ?1').bind(username).first<{ profile: string }>()
  if (!found) return { no: 'nobody' }
  const other = found.profile
  const between = async () => {
    const { results } = await db.prepare(`SELECT profile, state, at FROM friends WHERE ${PAIR}`).bind(mine, other).run<{ profile: string; state: Row['state']; at: number }>()
    return { to: results.find(({ profile }) => profile === mine), back: results.find(({ profile }) => profile === other) }
  }
  const count = async (who: string, states: string) => (await db.prepare(`SELECT count(*) AS n FROM friends WHERE profile = ?1 AND state IN (${states}) AND (state = 'friends' OR at > ?2)`).bind(who, now - FORGETS).first<{ n: number }>())!.n
  const isFull = async () => (await count(mine, `'friends'`)) >= MOST_FRIENDS || (await count(other, `'friends'`)) >= MOST_FRIENDS
  const both = () => Promise.all([home(mine).refreshed(), home(other).refreshed()])
  const say = async (...statements: Parameters<Base['batch']>[0]) => void (await db.batch(statements))

  switch (path) {
    case '/add': {
      const { to, back } = await between()
      if (to?.state === 'friends') return { no: 'friends' }
      if (to?.state === 'blocked') return { no: 'blocked' }
      const isWanted = back?.state === 'asked' || back?.state === 'quiet'
      // Asking twice changes nothing, and does not tell that the first time was declined.
      if (!isWanted && to && to.at > now - FORGETS) return {}
      if (!isWanted && (await count(mine, `'asked', 'quiet'`)) >= MOST_ASKED) return { no: 'requests' }
      if (await isFull()) return { no: 'full' }
      await say(
        db
          .prepare(`INSERT INTO friends (profile, other, state, at) VALUES (?1, ?2, CASE WHEN EXISTS (SELECT 1 FROM friends WHERE profile = ?2 AND other = ?1 AND state = 'blocked') THEN 'quiet' ELSE 'asked' END, ?3) ON CONFLICT (profile, other) DO UPDATE SET state = excluded.state, at = excluded.at WHERE state IN ('asked', 'quiet')`)
          .bind(mine, other, now),
        joined(db, mine, other, now),
      )
      await both()
      return {}
    }
    case '/accept': {
      if ((await between()).back?.state !== 'asked') return { no: 'gone' }
      if (await isFull()) return { no: 'full' }
      await say(db.prepare(`INSERT INTO friends (profile, other, state, at) VALUES (?1, ?2, 'asked', ?3) ON CONFLICT (profile, other) DO UPDATE SET state = 'asked'`).bind(mine, other, now), joined(db, mine, other, now))
      await both()
      return {}
    }
    case '/decline':
      // The other one goes on seeing what they have seen before.
      await say(db.prepare(`UPDATE friends SET state = 'quiet' WHERE profile = ?2 AND other = ?1 AND state = 'asked'`).bind(mine, other))
      await home(mine).refreshed()
      return {}
    case '/take-back':
      await say(db.prepare(`DELETE FROM friends WHERE profile = ?1 AND other = ?2 AND state IN ('asked', 'quiet')`).bind(mine, other))
      await both()
      return {}
    case '/remove':
      await say(db.prepare(`DELETE FROM friends WHERE ${PAIR} AND state = 'friends'`).bind(mine, other))
      await both()
      return {}
    case '/block':
      await say(
        db.prepare(`DELETE FROM friends WHERE profile = ?2 AND other = ?1 AND state = 'friends'`).bind(mine, other),
        db.prepare(`UPDATE friends SET state = 'quiet' WHERE profile = ?2 AND other = ?1 AND state = 'asked'`).bind(mine, other),
        db.prepare(`INSERT INTO friends (profile, other, state, at) VALUES (?1, ?2, 'blocked', ?3) ON CONFLICT (profile, other) DO UPDATE SET state = 'blocked', at = excluded.at`).bind(mine, other, now),
      )
      await both()
      return {}
    case '/unblock':
      await say(db.prepare(`DELETE FROM friends WHERE profile = ?1 AND other = ?2 AND state = 'blocked'`).bind(mine, other))
      await home(mine).refreshed()
      return {}
    case '/bell':
      await say(db.prepare(`UPDATE friends SET bell = ?3 WHERE profile = ?1 AND other = ?2 AND state = 'friends'`).bind(mine, other, from.isOn === true ? 1 : 0))
      return {}
    case '/invite': {
      const { room, game } = from
      if (typeof room !== 'string' || !isRoomId(room) || (game !== 'taroker' && game !== 'warot') || !(await areFriends(db, mine, other))) return { no: 'gone' }
      return (await home(other).invited({ username: me.username, face: faceOf(me.face) }, game, room)) ? {} : { no: 'gone' }
    }
    case '/visit': {
      const room = (await areFriends(db, mine, other)) ? await home(other).roomNow() : null
      const answer = room ? await visit(room, from.password) : null
      if (answer?.type === 'enter') return { room: answer.id }
      return { no: answer?.type === 'closed' && answer.why === 'password' ? 'password' : 'gone' }
    }
    default:
      return null
  }
}
