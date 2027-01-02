import { useSyncExternalStore } from 'react'
import type { Game } from '../../data'
import type { Doing, FriendList, NoFriend } from '../../profile/friends'
import { SIGNED_OUT, type FromLine, type ToLine } from '../../profile/line'
import { LINE } from '../../profile/signing'
import { onlineNow, onOnline } from '../online'
import { onRoute, routeNow } from '../router'
import { settings } from '../settings'
import { isShut, me, myPlace, onPlaces, own, passOf, readText, writeText } from './here'
import { showRibbon } from './ribbon'
import { NotYours, post } from './server'
import { arrivalNow, arrive, hasServer, onProfile } from './store'

/*
 * Who of your friends is there. An open app has one line to its own profile and hears what has happened; it never asks again
 * and again. docs/PROFILES.md, "Friends"
 */

/** A sign of life. The server answers it in its sleep. */
const PING = 45_000
/** An answer that takes longer does not come. */
const PATIENCE = 6_000
/** How long to wait before the next try, and the one after that. */
const WAITS = [1_000, 3_000, 10_000, 30_000, 60_000, 180_000, 300_000]
/** The same friend is announced once in so long. */
const AGAIN = 10 * 60_000

let socket: WebSocket | null = null
let list: FriendList | null = null
let tries = 0
let retry: ReturnType<typeof setTimeout> | undefined
let heardAt = 0
let isLooking = false
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
/** Null: nothing is known yet, or there is no line. */
export const useFriends = () => useSyncExternalStore(subscribe, () => list, () => list)
export const friendsNow = () => list

/** What you are doing, as far as friends may know. Null: on the way to a table. */
function doingNow(): Doing | null {
  const route = routeNow()
  if (route.screen === 'play' && !route.setup) return { at: 'alone', game: route.game }
  if (route.screen === 'room') {
    const { news, you = 0 } = onlineNow() ?? {}
    return news?.id === route.id ? { at: !news.isPlaying ? 'table' : you < 0 ? 'watching' : 'playing', game: news.game, room: news.id } : null
  }
  return { at: 'menu' }
}
let said = ''
function say(message: ToLine) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}
function sayDoing() {
  const doing = doingNow()
  const now = JSON.stringify(doing)
  if (!doing || now === said || socket?.readyState !== WebSocket.OPEN) return
  said = now
  say({ type: 'doing', doing })
}
/** The list is on the screen: from now on you hear what they are doing. */
export function look(isNow: boolean) {
  isLooking = isNow
  say({ type: 'look', isLooking })
}

const mayConnect = () => hasServer && arrivalNow() === 'here' && Boolean(myPlace()?.username) && !isShut(myPlace()) && !myPlace()?.isOut
function connect() {
  clearTimeout(retry)
  retry = undefined
  if (socket || !mayConnect()) return
  const address = new URL('./api/line', document.baseURI)
  address.protocol = address.protocol.replace('http', 'ws')
  const pass = passOf(me())
  const mine = (socket = new WebSocket(address, [LINE, me(), ...(pass ? [pass] : [])]))
  mine.onopen = () => {
    heardAt = Date.now()
    tries = 0
    const doing = doingNow() ?? { at: 'menu' }
    said = JSON.stringify(doing)
    say({ type: 'hello', doing })
    if (isLooking) say({ type: 'look', isLooking })
  }
  mine.onmessage = ({ data }) => {
    heardAt = Date.now()
    if (data !== 'pong') hear(JSON.parse(data as string) as FromLine)
  }
  mine.onclose = ({ code }) => {
    if (socket === mine) gone(code)
  }
}
function gone(code = 0) {
  socket = null
  clearTimeout(retry)
  // There is a new passcode. The server says whether this device is still signed in.
  if (code === SIGNED_OUT) void arrive().catch(() => {})
  // Not everybody at the same moment after a new version.
  retry = setTimeout(connect, WAITS[Math.min(tries++, WAITS.length - 1)] * (0.7 + Math.random() * 0.6))
}
/** Whether the line is still there. If not, there is another one in a moment. */
function check() {
  const mine = socket
  if (!mine) return connect()
  if (mine.readyState !== WebSocket.OPEN) return
  const before = Date.now()
  mine.send('ping')
  setTimeout(() => {
    if (socket !== mine || heardAt >= before) return
    mine.onclose = null
    mine.close()
    tries = 0
    gone()
  }, PATIENCE)
}

function hear(message: FromLine) {
  if (message.type === 'friends') {
    list = message.list
  } else if (message.type === 'friend') {
    const { how, friend } = message
    const known = list?.friends.find(({ username }) => username === friend.username)
    if (!list || !known) return
    list = { ...list, friends: list.friends.map((each) => (each === known ? { ...each, ...friend } : each)) }
    if (how === 'come' && known.bell && settings().friendsOnline !== 'off' && isTime(friend.username)) showRibbon({ kind: 'online', from: friend })
  } else if (message.type === 'invite') showRibbon({ kind: 'invite', from: message.from, game: message.game, room: message.room })
  tell()
}
/** Not again for the same one within ten minutes, also after the page was loaded anew. */
function isTime(username: string): boolean {
  const key = own('taroker.announced')
  let before: Record<string, number> = {}
  try {
    before = (JSON.parse(readText('localStorage', key) ?? '{}') ?? {}) as Record<string, number>
  } catch {
    // Then nobody was announced yet.
  }
  const now = Date.now()
  if (now - (before[username] ?? 0) < AGAIN) return false
  const recent = Object.entries(before).filter(([, at]) => now - at < AGAIN)
  writeText('localStorage', key, JSON.stringify(Object.fromEntries([...recent, [username, now]])))
  return true
}

/** Once, when the app begins. */
export function beginFriends() {
  if (!hasServer) return
  onProfile(connect)
  onPlaces(connect)
  onRoute(sayDoing)
  onOnline(sayDoing)
  setInterval(() => socket && check(), PING)
  const wake = () => document.visibilityState === 'visible' && check()
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  window.addEventListener('pageshow', ({ persisted }) => persisted && check())
  window.addEventListener('pagehide', () => {
    const mine = socket
    if (!mine) return
    mine.onclose = null
    socket = null
    mine.close(1000)
  })
}

// ---------- What can be done ----------

export type Said = { no?: NoFriend | 'offline' }
async function ask<Reply extends object>(path: string, body: object): Promise<Reply | { no: NoFriend | 'offline' }> {
  try {
    return await post<Reply>(`/friends/${path}`, { id: me(), pass: passOf(me()), ...body })
  } catch (error) {
    return { no: error instanceof NotYours ? 'gone' : 'offline' }
  }
}
export const addFriend = (username: string): Promise<Said> => ask('add', { username })
export const withFriend = (what: 'accept' | 'decline' | 'take-back' | 'remove' | 'block' | 'unblock', username: string): Promise<Said> => ask(what, { username })
export function ring(username: string, isOn: boolean) {
  if (list) list = { ...list, friends: list.friends.map((each) => (each.username === username ? { ...each, bell: isOn } : each)) }
  tell()
  void ask('bell', { username, isOn })
}
/** The table of a friend. With a password, if it has one. */
export const visitFriend = (username: string, password?: string): Promise<{ room: string } | { no: NoFriend | 'offline' }> => ask('visit', { username, password })
export const inviteFriend = (username: string, game: Game, room: string): Promise<Said> => ask('invite', { username, game, room })

export const NO_FRIEND: Record<NoFriend | 'offline', string> = {
  nobody: 'Nobody has that username',
  self: 'That is you',
  friends: 'You are friends already',
  blocked: 'You have blocked them',
  full: 'There is no room for another friend',
  requests: 'Too many requests are still open',
  gone: 'They are not there any more',
  password: 'That is not the password',
  offline: 'No connection right now',
}

/** In words: what somebody is doing, or when they were last there. */
export function standOf({ isOnline, doing, seen }: FriendList['friends'][number], now = Date.now()): string {
  const names: Record<Game, string> = { taroker: 'Taroker', warot: 'Warot' }
  if (isOnline) {
    if (!doing?.game) return 'In the menu'
    return doing.at === 'table' ? `Open table in ${names[doing.game]}` : `${doing.at === 'watching' ? 'Watching' : 'Playing'} ${names[doing.game]}`
  }
  if (seen === null) return 'Offline'
  const minutes = Math.floor((now - seen) / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(seen).setHours(0, 0, 0, 0)) / 864e5)
  return days <= 1 ? 'yesterday' : days < 60 ? `${days} days ago` : 'a while ago'
}
