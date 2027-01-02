import { BOT_CHARACTERS, BOT_KINDS, CHARACTER_LINES, GAMES, type Game } from '../data'
import { MASTER, readChosen, settleBrain, STAND_IN, USUAL, type Brain, type Chosen } from '../engine/brains'
import { castBots, markDoubles, newBot, type Sitter } from '../engine/cast'
import { COLOR_NAMES, freeColor, nameOf, readPerson, REAPER, type Person } from '../engine/people'
import { random, randomBelow, type Seed } from '../engine/random'
import { REACTIONS_APART, reactionTo } from '../engine/reactions'
import { WATCHER } from '../engine/turns'
import { lucky, ONLINE, play as playOne, type SentAction } from './games'
import { began, keptMove, moved, type BotMove, type History } from './history'
import { momentIn, type Moment } from './reports'
import { isKey } from '../profile/account'
import { botDeck } from '../profile/botDecks'
import type { Brings, Cards } from '../profile/brings'
import { dressed } from '../profile/colors'
import { startDeck } from '../profile/decks'
import type { Played, Who } from '../profile/played'
import type { Answer } from '../profile/profile'
import { NO_TALLY, tallied, toReport, type Tally } from '../profile/tally'
import { CLOSED_FOR_GOOD, CLOSED_FOR_NOW, eyeAt, MOST_WATCHERS, PING_EVERY, typedPassword, type FromRoom, type OpenTable, type Refusal, type RoomNews, type RoomSeat } from './messages'

/*
 * A room, as plain data and plain code. Something happens, `step` says what the room is like then, what to tell whom and
 * when to look again. It never looks at a clock or makes up a number by itself, and knows nothing of Cloudflare. That part is in
 * `server/`. The rules for rooms are in docs/rules/MULTIPLAYER.md.
 */

/** Someone sits here, or a computer player does. In a game the seats are those of the game, in the order of turns. */
interface Sitting {
  kind: 'person' | 'computer'
  person: Person
  /** The colour they would like, if it is free. */
  wanted: number
  /** Proves that a device had this seat before. Only that device ever learns it. */
  key: string
  tab: string
  /** The connection they are on. Null while they have none. */
  link: string | null
  /** Since when they have none. */
  lostAt: number | null
  /** Who came first. The host is the first of those who are here. */
  joined: number
  /** They walked out of a game. A computer player goes on under their name. */
  hasLeft?: true
  /** In a tournament, the round they look into while they wait. The game says whether they may. */
  watches?: number | null
  /** Where what they earn goes, and how many minutes their clock is behind that of the world. Nobody else is ever told. */
  account?: { profile: string; zone: number }
  /** What their profile says they bring. It is looked up there, never taken from a device. Null: their deck is not ready. */
  deck?: Cards | null
  worn?: Brings['worn']
  /** The special colours they own, and the one of their name. */
  dyes?: Pick<Brings, 'colors' | 'color'>
  /** The name that exists only once. */
  username?: string
  /** They take the deck that everybody begins with, as long as their own one is not ready. */
  takesStart?: true
  /** A computer player: what the host has chosen for it. Rooms from before there was a choice have none. */
  chosen?: Chosen
}
/** Somebody who looks on without a seat. Nothing waits for them, and when their connection goes they are simply gone. */
interface Watching extends Pick<Sitting, 'person' | 'key' | 'tab' | 'joined' | 'watches' | 'account' | 'deck' | 'worn' | 'dyes' | 'username' | 'takesStart'> {
  link: string
  /** As in a game for those who play: the last view that was sent, and the last one they have finished showing. */
  sent: number
  shown: number
}
interface Thinking {
  about: string
  time: number
  /** When it began: once everybody has seen what happened. Null until then. */
  from: number | null
}
interface Play {
  state: unknown
  /** Goes up with everything that happens. */
  number: number
  /** For each seat: a move made for an earlier number than this comes too late, or is one too many. */
  since: number[]
  /** For each seat: the number of the last view that has something in it to look at, and of the last one they have finished showing. */
  sent: number[]
  shown: number[]
  /** For each seat: when something last happened in their round that everyone in it can look at. */
  movedAt: number[]
  /** What the computer player on each seat remembers. Null while a person has always played there. Players of the game's own come behind the seats. */
  memories: ({ memory: unknown } | null)[]
  thinking: (Thinking | null)[]
  /** What each computer player of this game really is. Nobody is told before it is over. Null where a person began. */
  brains?: (Brain | null)[]
  /** The turn timer of each seat. */
  clocks: ({ about: string; from: number | null } | null)[]
  /** Nothing goes on until everyone is ready. `from` is the number of the state they are asked about. */
  meeting: { from: number; ready: boolean[] } | null
  luck: Seed
  /** Every move of this game, so that a report can show how it came to where it is. Games from before there were reports have none until the next move. */
  history?: History
  /** When a computer player last said something. */
  saidAt?: number
  /** What everybody with a profile has done in this game so far, and what they have earned with it. By seat. */
  tallies?: (Tally | null)[]
  earned?: (Answer | null)[]
}
/** A game that a profile has to hear of. Whoever stores the room keeps these as well, until each of them has arrived. */
export interface Debt {
  /** The same for everything that belongs together, so that nothing counts twice. */
  report: string
  profile: string
  played: Played
  /** The seat it is for, by its key. */
  key: string
}
export interface Room {
  id: string
  game: Game
  seats: Sitting[]
  watchers: Watching[]
  /** Everyone brings a deck of their own. Without it everyone has the same cards. It never changes. */
  mode?: 'decks'
  settings: unknown
  /** For whoever comes by the list of open tables. Empty: there is none. */
  password: string
  /** How many have joined, with a seat or without, and how many games have begun here. */
  joins: number
  games: number
  /** The last time anybody did anything. */
  usedAt: number
  pingAt: number
  /** What everyone was last told about the room, to see whether there is anything new. */
  told: string
  play: Play | null
}

export type Input =
  | { type: 'message'; link: string; message: unknown }
  | { type: 'closed'; link: string }
  /** Time has passed. `quiet` are the connections that have not said anything for too long, and when they last did. */
  | { type: 'time'; quiet: { link: string; heardAt: number }[] }
  /** The room was asleep or has been started anew. These are the connections that are still there. */
  | { type: 'awake'; links: string[] }
  /** One of the debts has arrived, and this is what came of it. */
  | { type: 'paid'; report: string; key: string; answer: Answer }
  /** This is what somebody brings. Null: their profile could not be asked. */
  | { type: 'brings'; key: string; brings: Brings | null }
/** What cannot be guessed. It comes from outside, new every time. */
export interface Chance {
  seed: Seed
  key: string
}
/** The list of open tables also knows the password, but tells nobody. */
export interface Listing extends Omit<OpenTable, 'door' | 'isLocked'> {
  password: string
}
export interface Step {
  /** Null: there is no such room any more. */
  room: Room | null
  /** Whether anything has changed that must not be lost. */
  isChanged: boolean
  send: { link: string; message: FromRoom }[]
  close: { link: string; code: number }[]
  /** When to come back with `time`, if nothing else happens before. */
  wakeAt: number | null
  /** How it stands on the list of open tables. Null: it does not. */
  listing: Listing | null
  /** To be stored together with the room, and to be passed on. */
  debts?: Debt[]
  /** Somebody, by the key of their seat, whose profile has to be asked what they bring. */
  lookups?: { key: string; profile: string }[]
}

/** So long can a connection be gone before the computer plays on. */
export const PATIENCE = 30_000
/** Nobody waits longer than this for a device that is still showing something. */
export const LONGEST_SHOW = 8_000
/** A room is forgotten this long after anybody last did something, and asks nobody for signs of life after a while without. */
export const FORGOTTEN = 24 * 60 * 60_000
const AWAKE = 30 * 60_000
/** How long a computer player thinks at most in a round without a person in it, as long as nobody watches. The others only see on the board how it goes. */
const UNSEEN = 250
/** How long whoever watches looks at how a round ended, when nobody plays who could go on from there. */
export const LOOKS = 8_000
/** A device reports by itself that the time ran out, with what was picked. So the room waits a little longer than that. */
const GRACE = 1_500
/** Nobody's clock is farther than this from that of the world, in minutes. */
const FARTHEST_ZONE = 14 * 60
/** More moves than this in one go, with nobody else to wait for, would mean that something is stuck. */
const MANY = 300

/** `bots`: what the one who makes the room has chosen for its computer players. */
export const newRoom = (id: string, game: Game, settings: unknown, now: number, seed: Seed, bots?: unknown, mode?: unknown): Room => ({
  id,
  game,
  ...(mode === 'decks' && { mode }),
  seats: Array.from({ length: ONLINE[game].computers }).reduce<Sitting[]>(
    (seats) => [...seats, { ...spareComputer(game, seats, chances(seed ^ seats.length)), ...(Array.isArray(bots) && bots[seats.length] && { chosen: readChosen(bots[seats.length], BOT_KINDS[game]) }) }],
    [],
  ),
  watchers: [],
  settings: ONLINE[game].readSettings(settings),
  password: '',
  joins: 0,
  games: 0,
  usedAt: now,
  pingAt: now + PING_EVERY,
  told: '',
  play: null,
})
export const isGame = (game: unknown): game is Game => GAMES.includes(game as Game)

const computer = (person: Person): Sitting => ({ kind: 'computer', person, wanted: person.color, key: '', tab: '', link: null, lostAt: null, joined: 0 })
const isGone = ({ lostAt }: Sitting, now: number) => lostAt !== null && now - lostAt >= PATIENCE
/** Whether the computer plays here, now. */
const isPlayed = (seat: Sitting, now: number) => seat.kind === 'computer' || isGone(seat, now)

/** Where the host is: a seat, or a watcher. Null when there is nobody at all. */
function hostOf({ seats, watchers }: Room, now: number): number | null {
  const people = [
    ...seats.flatMap((seat, i) => (seat.kind === 'person' ? [{ joined: seat.joined, place: i, isHere: !isGone(seat, now) }] : [])),
    ...watchers.map(({ joined }, i) => ({ joined, place: eyeAt(i), isHere: true })),
  ].sort((a, b) => Number(b.isHere) - Number(a.isHere) || a.joined - b.joined)
  return people[0]?.place ?? null
}

/** Their deck, as far as the others may know it: how many cards it has. Whoever has no profile plays with the deck that everybody begins with. */
function deckOf({ deck, account }: Sitting): RoomSeat['deck'] {
  if (deck === null) return 'unready'
  return deck ? { cards: countOf(deck) } : account ? 'asked' : { cards: 0 }
}
const countOf = (deck: Cards) => Object.values(deck).reduce<number>((sum, count = 0) => sum + count, 0)

/** Somebody as the others see them. */
const shownAs = ({ person, dyes = { colors: [], color: null } }: Pick<Sitting, 'person' | 'dyes'>): Person => dressed(person, dyes)

function newsOf(room: Room, now: number): RoomNews {
  const { id, game, mode, settings, play, password, watchers } = room
  const isPlaying = play !== null && !ONLINE[game].isOver(play.state)
  return {
    id,
    game,
    ...(mode && { mode }),
    settings,
    isPlaying,
    isLocked: password !== '',
    table: play && room.games,
    // A computer player always is.
    ready: play?.meeting ? room.seats.map((seat, i) => isPlayed(seat, now) || play.meeting!.ready[i]) : null,
    host: hostOf(room, now) ?? 0,
    watchers: play ? [] : watchers.map(shownAs),
    eyes: watchers.length,
    seats: room.seats.map((seat, i): RoomSeat => ({
      person: shownAs(seat),
      kind: seat.kind,
      away: seat.hasLeft || isGone(seat, now) ? 'played' : seat.lostAt !== null ? 'lost' : null,
      ...(room.mode === 'decks' && seat.kind === 'person' && { deck: deckOf(seat) }),
      ...(seat.worn && Object.keys(seat.worn).length > 0 && { worn: seat.worn }),
      ...(seat.username && { username: seat.username }),
      ...(seat.kind === 'computer' && !seat.hasLeft && { chosen: seat.chosen ?? USUAL, ...(play && !isPlaying && play.brains?.[i] && { brain: play.brains[i] }) }),
    })),
  }
}

/** People have the colour they want, or the next that is free. Computer players make room for them. */
function settleColors(room: Room) {
  const taken: number[] = []
  const give = (seat: Sitting, wanted: number) => {
    seat.person = { ...seat.person, color: freeColor(wanted, taken) }
    taken.push(seat.person.color)
  }
  const { seats } = room
  for (const seat of seats.filter(({ kind }) => kind === 'person').sort((a, b) => a.joined - b.joined)) give(seat, seat.wanted)
  for (const seat of seats) if (seat.kind === 'computer') give(seat, seat.wanted)
}
/** One number from 0 to 1 after another. */
function chances(seed: Seed): () => number {
  return () => {
    let luck: number
    ;[luck, seed] = random(seed)
    return luck
  }
}
const sitterOf = ({ person, kind, hasLeft, chosen }: Sitting): Sitter => ({ person, ...(kind === 'computer' && !hasLeft && { level: (chosen ?? USUAL).level }) })
/** A computer player that is not here yet, as somebody who is not here yet either. */
function spareComputer(game: Game, seats: Sitting[], luck: () => number): Sitting {
  const free = COLOR_NAMES.map((_, color) => color).filter((color) => !seats.some(({ kind, hasLeft, wanted }) => kind === 'computer' && !hasLeft && wanted === color))
  const color = ONLINE[game].computerColor(free, luck())
  // It is like the last one before it.
  const like = seats.findLast(({ kind, hasLeft }) => kind === 'computer' && !hasLeft)?.chosen
  return { ...computer(newBot(seats.map(sitterOf), (like ?? USUAL).level, color, BOT_CHARACTERS, luck)), ...(like && { chosen: like }) }
}
/** Every computer player has a character of its difficulty, and if it can be helped nobody else's. Somebody it only plays on for stays who they are. */
function settleCharacters({ seats }: Room, luck: () => number) {
  const people = markDoubles(castBots(seats.map(sitterOf), BOT_CHARACTERS, luck))
  seats.forEach((seat, i) => (seat.person = people[i]))
}
/**
 * A table is open while it waits for people, somebody is there, and there is room for one more. A computer player gives up its
 * seat. While its game goes on it can be watched. Between the two, when a game is over and not everybody is back, it is neither.
 */
function listingOf(room: Room, now: number): Listing | null {
  const { game, mode, seats, play, password, watchers } = room
  const size = play ? seats.length : ONLINE[game].seats[1]
  const people = seats.filter((seat) => seat.kind === 'person' && !isGone(seat, now))
  const at = hostOf(room, now)
  const isAnyoneHere = watchers.length > 0 || people.some(({ link }) => link)
  if (at === null || !isAnyoneHere || (play ? ONLINE[game].isOver(play.state) || watchers.length >= MOST_WATCHERS : people.length >= size)) return null
  const host = at < 0 ? watchers[eyeAt(at)] : seats[at]
  const faceOf = (sitting: Pick<Sitting, 'person' | 'dyes'>) => {
    const { character, color, wears, special } = shownAs(sitting)
    return { character, color, ...(wears !== undefined && { wears }), ...(special !== undefined && { special }) }
  }
  // The host first, if they play, and then as they came.
  const inOrder = people.sort((a, b) => Number(b === host) - Number(a === host) || a.joined - b.joined)
  return { game, ...(mode && { mode }), host: { ...faceOf(host), name: nameOf(host.person) }, people: inOrder.map(faceOf), size, password, ...(play && { isPlayed: true as const }) }
}

/** The log of a view from the first line that is new or not the same as before. */
function newLines(before: unknown[], after: unknown[]): number {
  let from = 0
  while (from < before.length && from < after.length && JSON.stringify(before[from]) === JSON.stringify(after[from])) from++
  return from
}

/**
 * What someone sees of a state. It is asked for again and again, and a state never changes, so it is remembered for as long
 * as anybody holds on to that state. After a sleep it is simply worked out again.
 */
const seen = new WeakMap<object, Map<string, { log: unknown[] }>>()
function viewOf(game: Game, state: unknown, seat: number, watched: number | null = null) {
  let views = seen.get(state as object)
  if (!views) seen.set(state as object, (views = new Map()))
  const key = `${seat} ${watched}`
  const known = views.get(key)
  if (known) return known
  const view = ONLINE[game].viewFor(state, seat, watched)
  views.set(key, view)
  return view
}

/** The same list with something else in one place, which can be the next one behind it. */
const put = <T,>(list: readonly T[], at: number, value: T): T[] => [...list.slice(0, at), value, ...list.slice(at + 1)]

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isWord = (value: unknown, longest: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= longest

export function step(before: Room | null, input: Input, now: number, chance: Chance): Step {
  const send: Step['send'] = []
  const close: Step['close'] = []
  const debts: Debt[] = []
  const lookups: NonNullable<Step['lookups']> = []
  if (!before) {
    if (input.type === 'message') {
      send.push({ link: input.link, message: { type: 'refused', why: 'no-room' } })
      close.push({ link: input.link, code: CLOSED_FOR_GOOD })
    }
    return { room: null, isChanged: false, send, close, wakeAt: null, listing: null }
  }

  let room: Room | null = { ...before, seats: before.seats.map((seat) => ({ ...seat })), watchers: before.watchers.map((each) => ({ ...each })), play: before.play && { ...before.play } }
  const rules = ONLINE[room.game]
  // Not the numbers the cards come from.
  const luck = chances(chance.seed ^ 0x5a17e)
  const spare = () => spareComputer(room!.game, room!.seats, luck)
  /** Everyone in the room is somebody else, in a colour of their own. */
  const settle = () => {
    settleCharacters(room!, luck)
    settleColors(room!)
  }
  let isChanged = false
  /** Connections that need to be told everything, because they have just come. */
  const fresh = new Set<string>()

  const refuse = (link: string, why: Refusal, text?: string) => {
    send.push({ link, message: { type: 'refused', why, ...(text && { text }), ...(why !== 'move' && { game: room!.game }) } })
    if (why !== 'move') close.push({ link, code: CLOSED_FOR_GOOD })
  }
  const seatOn = (link: string) => room!.seats.findIndex((seat) => seat.link === link)
  /** Every connection there is, with a seat or without. */
  const links = () => [...room!.seats, ...room!.watchers].flatMap(({ link }) => link ?? [])
  const blink = (isGoing: (link: string) => boolean) => {
    const { watchers } = room!
    room!.watchers = watchers.filter(({ link }) => !isGoing(link))
    if (room!.watchers.length < watchers.length) isChanged = true
  }
  const lose = (seat: Sitting, lostAt = now) => {
    Object.assign(seat, { link: null, lostAt })
    isChanged = true
  }
  const isPlaying = () => room!.play !== null && !rules.isOver(room!.play.state)
  /** Everyone who plays: the seats of the table, and whoever the game itself brings along. */
  const everyone = (play: Play) => [...room!.seats.keys(), ...rules.extras(play.state)]
  /** Whether the computer plays there. */
  const isComputer = (seat: number) => !room!.seats[seat] || isPlayed(room!.seats[seat], now)
  /** Nobody plays but the computer. Then the game waits for nobody, but whoever watches wants to see how each round ended. */
  const isUnattended = () => room!.seats.every((seat) => isPlayed(seat, now))
  const looksUntil = (play: Play) => (isUnattended() ? Math.max(...play.movedAt) + LOOKS : now)

  // ---------- The game ----------

  /** Puts the game into its next state. `by` is the seat that made a move, if it was a real one. */
  function change(play: Play, state: unknown, { by, isQuiet }: { by?: number; isQuiet?: boolean } = {}) {
    const isNew = play.since.map((_, seat) => rules.moment(play.state, seat) !== rules.moment(state, seat))
    /** The others in the same round. */
    const near = by === undefined ? null : rules.together(play.state, by)
    react(play, play.state, state)
    play.state = state
    play.number++
    play.since = play.since.map((number, seat) => (isNew[seat] || (seat === by && !isQuiet) ? play.number : number))
    if (!isQuiet) play.movedAt = play.movedAt.map((time, seat) => (isNew[seat] || !near || near.includes(seat) ? now : time))
    if (isNew.some(Boolean)) meet(play)
    isChanged = true
    countAll(play)
  }
  /** Now and then a computer player says something about what has just happened. Everybody who can see it gets the same. */
  function react(play: Play, before: unknown, after: unknown) {
    if (now - (play.saidAt ?? 0) < REACTIONS_APART) return
    for (const i of everyone(play)) {
      const seat = room!.seats[i]
      // The Reaper has no seat of his own.
      const brain = seat ? play.brains?.[i] : MASTER
      if ((seat && seat.kind !== 'computer') || !brain) continue
      const said = reactionTo(rules.feels(before, after, i), CHARACTER_LINES[(seat?.person ?? REAPER).character], brain, Math.floor(luckFrom(play) * 2 ** 31))
      if (!said) continue
      const sees = (seat: number, watches: number | null = null) => [...rules.watches(after, seat, watches), ...(seat >= 0 ? rules.together(after, seat) : [])].includes(i)
      const eyes = [...room!.seats.filter(({ watches }, seat) => sees(seat, watches)), ...room!.watchers.filter(({ watches }) => sees(WATCHER, watches))]
      for (const { link } of eyes) if (link) send.push({ link, message: { type: 'react', ...said } })
      play.saidAt = now
      return
    }
  }
  /** Keeps what is about to be done. */
  function record(play: Play, moves: SentAction[], bot?: Parameters<typeof moved>[2]) {
    play.history = moved(play.history ?? began(play.state), moves, bot)
  }
  /** Whether everyone has to be ready before anything else happens. */
  function meet(play: Play) {
    play.meeting = rules.meets(play.state) && { from: play.number, ready: room!.seats.map(() => false) }
  }
  /** Goes on once everyone is ready. While nobody is here it waits, like everything else. */
  function goOn(play: Play) {
    const { seats } = room!
    if (!play.meeting?.ready.every((isReady, i) => isReady || isPlayed(seats[i], now)) || links().length === 0 || now < looksUntil(play)) return
    play.meeting = null
    isChanged = true
    const next = rules.meets(play.state)?.then
    const result = next && rules.apply(play.state, next)
    if (!result?.ok) return void (play.movedAt = play.movedAt.map(() => now))
    record(play, [next!])
    change(play, result.state)
    notice(play)
  }
  /** Somebody the game itself brings along is a master. Whoever takes over for a person is a plain one. */
  const brainOf = (play: Play, seat: number) => (room!.seats[seat] ? (play.brains?.[seat] ?? STAND_IN) : MASTER)
  /** The computer players take in what has happened. */
  function notice(play: Play) {
    for (const i of everyone(play)) {
      if (!isComputer(i)) continue
      // Whoever has just taken over a seat reads up on the game so far.
      const { state, memory, did = [] } = rules.notice(play.state, i, (play.memories[i] ?? { memory: rules.newMemory(play.state, play.luck ^ i, brainOf(play, i)) }).memory)
      play.memories = put(play.memories, i, { memory })
      if (did.length > 0) record(play, did)
      play.state = state
    }
  }
  const begin = () => {
    const { seats, settings, game, mode } = room!
    const brains = seats.map(({ kind, chosen }, i) => (kind === 'computer' ? settleBrain(chosen, BOT_KINDS[game], (chance.seed ^ 0x3c6ef3) + i * 7919) : null))
    const decks = mode === 'decks' ? seats.map(({ deck }, i) => (brains[i] ? botDeck(game, brains[i]) : (deck ?? startDeck(game).cards))) : undefined
    const state = rules.create(seats.map(({ person }) => nameOf(person)), chance.seed, settings, decks)
    const each = <T,>(value: T) => seats.map(() => value)
    room!.games++
    for (const seat of seats) delete seat.watches
    room!.play = {
      state, number: 1, since: each(1), sent: each(1), shown: each(0), movedAt: each(now), memories: each(null), thinking: each(null), clocks: each(null), meeting: null,
      brains,
      // Not the seed of the game: what a computer player does must say nothing about the cards.
      luck: randomBelow(2 ** 31, chance.seed ^ 0x2f6b1c)[1],
    }
    meet(room!.play)
    notice(room!.play)
    for (const each of room!.watchers) {
      delete each.watches
      Object.assign(each, { sent: 1, shown: 0 })
    }
    links().forEach((link) => fresh.add(link))
    isChanged = true
  }
  const luckFrom = (play: Play) => {
    const [luck, next] = lucky(play.luck)
    play.luck = next
    return luck
  }

  /** Everybody who looks into the round of these players, and whether their device has shown everything. */
  const watching = (play: Play, near: number[]): boolean[] => {
    const looks = (seat: number, watches: number | null = null) => rules.watches(play.state, seat, watches).some((each) => near.includes(each))
    return [
      ...room!.seats.flatMap(({ link, watches }, seat) => (link && looks(seat, watches) ? [play.shown[seat] >= play.sent[seat]] : [])),
      ...room!.watchers.flatMap(({ watches, shown, sent }) => (looks(WATCHER, watches) ? [shown >= sent] : [])),
    ]
  }

  /** Lets the computer players and the turn timer do everything that is due, and finds out when the next thing is. */
  function carryOn(play: Play): number | null {
    let next: number | null = null
    const at = (time: number) => void (next = next === null ? time : Math.min(next, time))
    for (let round = 0; round < MANY; round++) {
      next = null
      const { seats } = room!
      // When nobody is here the room waits.
      const isHere = links().length > 0
      if (rules.isOver(play.state) || play.meeting || !isHere) {
        play.thinking = play.thinking.map(() => null)
        play.clocks = play.clocks.map(() => null)
        return isHere && isUnattended() ? looksUntil(play) : null
      }
      // Usually somebody at the table goes on from the end of a round.
      const nextRound = isUnattended() ? rules.next(play.state) : null
      if (nextRound) {
        if (now < looksUntil(play)) return looksUntil(play)
        const result = rules.apply(play.state, nextRound)
        if (!result.ok) return null
        record(play, [nextRound])
        change(play, result.state)
        notice(play)
        continue
      }
      const waiting = rules.waitingFor(play.state)
      const lateAt = (seat: number) => play.movedAt[seat] + LONGEST_SHOW
      const isShown = (seat: number) => now >= lateAt(seat) || !seats[seat]?.link || play.shown[seat] >= play.sent[seat]
      let acts: number | null = null
      let runsOut: number | null = null
      for (const seat of everyone(play)) {
        const isWaitedFor = waiting.includes(seat)
        const played = isWaitedFor && isComputer(seat)

        const near = rules.together(play.state, seat)
        const isAlone = near.every(isComputer)
        const thought = played ? rules.thought(play.state, seat, play.memories[seat]!.memory, isAlone) : null
        // Without a person in the round, the computer players leave time to look for whoever watches them. People never wait for that.
        const eyes = thought && isAlone ? watching(play, near) : []
        const eyesUntil = Math.max(...near.map((each) => play.movedAt[each] ?? 0)) + LONGEST_SHOW
        const notShown = thought ? [...near.filter((each) => !isShown(each)).map(lateAt), ...eyes.filter((hasSeen) => !hasSeen && now < eyesUntil).map(() => eyesUntil)] : []
        let thinking = play.thinking[seat] ?? null
        if (thinking?.about !== thought?.about) {
          thinking = thought && { about: thought.about, time: thought.isQuick ? 0 : isAlone && eyes.length === 0 && !isUnattended() ? Math.min(UNSEEN, thought.time(0)) : thought.time(luckFrom(play)), from: null }
          isChanged = true
        }
        if (thinking && thinking.from === null && (notShown.length === 0 || (thinking.time === 0 && eyes.length === 0))) {
          thinking = { ...thinking, from: now }
          isChanged = true
        }
        if (thinking !== play.thinking[seat]) play.thinking = put(play.thinking, seat, thinking)
        if (thinking) {
          if (thinking.from === null) at(Math.max(...notShown))
          else if (now >= thinking.from + thinking.time) acts ??= seat
          else at(thinking.from + thinking.time)
        }

        const seconds = rules.timer(room!.settings)
        // It goes on while their connection is gone, or a new one would give them more time.
        const about = isWaitedFor && !played && seconds > 0 ? rules.timeFor(play.state, seat) : null
        let clock = play.clocks[seat] ?? null
        if ((clock?.about ?? null) !== about) clock = about === null ? null : { about, from: null }
        if (clock && clock.from === null && isShown(seat)) clock = { ...clock, from: now }
        if (clock !== play.clocks[seat]) {
          play.clocks = put(play.clocks, seat, clock)
          isChanged = true
        }
        if (clock) {
          const end = clock.from === null ? lateAt(seat) : clock.from + seconds * 1000 + GRACE
          if (now >= end && clock.from !== null) runsOut ??= seat
          else at(end)
        }
      }

      if (acts !== null) {
        const seat: number = acts
        const seenNow = () => [
          ...seats.map(({ link, watches }, i) => (link ? JSON.stringify(viewOf(room!.game, play.state, i, watches)) : '')),
          ...room!.watchers.map(({ watches }) => JSON.stringify(viewOf(room!.game, play.state, WATCHER, watches))),
        ]
        const wasSeen = seenNow()
        const before = { state: play.state, memory: play.memories[seat]!.memory }
        const { state, memory, actions } = playOne(rules, before.state, seat, before.memory, play.luck)
        const linesIn = (one: unknown) => rules.viewFor(one, seat, null).log.length
        record(play, actions, { seat, from: linesIn(before.state), to: linesIn(state), memory: before.memory })
        luckFrom(play)
        play.memories = put(play.memories, seat, { memory })
        play.thinking = put(play.thinking, seat, null)
        change(play, state, { by: seat })
        notice(play)
        // If nobody can see any of it, it goes straight on: a pause would tell them that something happened.
        const isSecret = seenNow().every((text, i) => text === wasSeen[i])
        const thought = isSecret && rules.waitingFor(play.state).includes(seat) ? rules.thought(play.state, seat, play.memories[seat]!.memory, false) : null
        if (thought) play.thinking = put(play.thinking, seat, { about: thought.about, time: 0, from: now })
        continue
      }
      if (runsOut !== null) {
        const seat: number = runsOut
        const action = rules.whenTimeIsUp(play.state, seat, null)
        const result = action && rules.apply(play.state, action)
        play.clocks = play.clocks.with(seat, null)
        if (!result?.ok) return next
        record(play, [action!])
        change(play, result.state, { by: seat })
        notice(play)
        continue
      }
      return next
    }
    throw new Error('The computer players never stop')
  }

  function act(link: string, seat: number, message: Record<string, unknown>) {
    const play = room!.play
    if (!play) return refuse(link, 'move')
    const sent = message.action
    let action = isObject(sent) && isWord(sent.type, 40) ? ({ ...sent, seat } as unknown as SentAction) : null
    const isQuiet = action !== null && rules.anytime.includes(action.type)
    if (play.meeting) return refuse(link, 'move', 'Not everyone is ready.')
    const { number } = message
    if (!isQuiet && (typeof number !== 'number' || number < play.since[seat] || number > play.number)) return refuse(link, 'move', 'That move came too late.')
    let result
    try {
      if (message.out === true) action = rules.whenTimeIsUp(play.state, seat, action)
      if (!action) return refuse(link, 'move')
      result = rules.apply(play.state, action)
    } catch {
      // Not a move at all. Nobody who plays with the app sends such a thing.
    }
    if (!result?.ok) return refuse(link, 'move', result?.reason)
    const hadShown = play.shown[seat] >= play.sent[seat]
    record(play, [action!])
    change(play, result.state, { by: seat, isQuiet })
    // There is nothing to look at when someone sorts their own cards.
    if (isQuiet && hadShown) play.shown = play.shown.with(seat, play.number)
    notice(play)
  }

  // ---------- What they earn ----------

  /** A computer player, or somebody who was there when the game began, even if the computer plays on for them. */
  const who = (play: Play): Who => (seat) => (!room!.seats[seat] ? MASTER : play.brains ? (play.brains[seat] ?? 'person') : room!.seats[seat].kind === 'person' ? 'person' : STAND_IN)
  /** Takes down what everybody who is here has done. Whoever lost the connection is counted again as soon as they are back. */
  function countAll(play: Play) {
    room!.seats.forEach((seat, i) => {
      if (!seat.account || isPlayed(seat, now)) return
      const before = play.tallies?.[i] ?? NO_TALLY
      const tally = tallied(before, play.state, i, who(play))
      if (tally === before) return
      play.tallies = put(play.tallies ?? room!.seats.map(() => null), i, tally)
      isChanged = true
      if (tally.end) settleUp(i)
    })
  }
  /** Passes on what somebody has done here. `isLeft`: they do not stay until the end. */
  function settleUp(seat: number, isLeft = false) {
    const { play, id, game, games, seats } = room!
    const { account, key } = seats[seat]
    const tally = play?.tallies?.[seat]
    const played = account && tally && toReport(tally, game, Math.floor((now - account.zone * 60_000) / 864e5), isLeft)
    if (!played) return
    debts.push({ report: `${id}.${games}`, profile: account.profile, played, key })
    play!.tallies = put(play!.tallies!, seat, { ...NO_TALLY, keys: tally.keys, end: tally.end ?? { won: false, vs: 'easy', bots: [], was: [] } })
    isChanged = true
  }

  // ---------- The room ----------

  /** A person sits down where a computer player was, on a new seat, or where somebody has been gone for a while. */
  function placeFor(): number {
    const { seats } = room!
    // Whoever made the room has a seat of their own, in front of all the computer players.
    if (room!.joins === 0) return seats.unshift(spare()) - seats.length
    const free = seats.findIndex(({ kind }) => kind === 'computer')
    if (free >= 0) return free
    if (seats.length < rules.seats[1]) return seats.push(spare()) - 1
    return seats.findIndex((seat) => isGone(seat, now))
  }
  function hello(link: string, message: Record<string, unknown>) {
    const { seats } = room!
    const person = readPerson(message.person)
    const tab = isWord(message.tab, 64) ? message.tab : ''
    const known = isWord(message.key, 64) ? seats.find(({ kind, key }) => kind === 'person' && key === message.key) : undefined
    // Another window on the same device, while the first one is still there, is another person. In a game there is no room for one, so it takes over.
    const isOther = known?.link && known.tab !== tab && !isPlaying()
    if (known && !isOther) {
      if (known.link && known.link !== link) {
        send.push({ link: known.link, message: { type: 'refused', why: 'elsewhere' } })
        close.push({ link: known.link, code: CLOSED_FOR_GOOD })
      }
      Object.assign(known, { link, tab, lostAt: null })
      if (!room!.play) Object.assign(known, { person: { ...person, color: known.person.color }, wanted: person.color })
    } else {
      // The same window again, before the room has heard that its old connection is gone.
      const eye = room!.watchers.find(({ key }) => key === message.key)
      if (eye?.tab === tab) {
        close.push({ link: eye.link, code: CLOSED_FOR_GOOD })
        Object.assign(eye, { link, person })
        return void welcome(link)
      }
      // The game is over and somebody new comes: everyone else is back in the room as well. Whoever only looked on waits for them.
      if (message.watch !== true) endGame()
      // Whoever comes too late, or finds no seat, looks on.
      const place = message.watch === true || isPlaying() ? -1 : placeFor()
      if (place < 0 && room!.watchers.length >= MOST_WATCHERS) return refuse(link, 'full')
      room!.joins++
      const joined = room!.joins
      if (place < 0) room!.watchers.push({ person, key: chance.key, tab, link, joined, sent: 0, shown: 0 })
      // With a new key: whoever sat here before cannot come back to this seat.
      else seats[place] = { kind: 'person', person, wanted: person.color, key: chance.key, tab, link, lostAt: null, joined }
    }
    welcome(link)
    const who = [...seats, ...room!.watchers].find((each) => each.link === link)
    if (!who) return
    const { profile, zone } = message
    if (isKey(profile) && Number.isInteger(zone) && Math.abs(zone as number) <= FARTHEST_ZONE) {
      who.account = { profile, zone: zone as number }
      lookups.push({ key: who.key, profile })
    }
  }
  /** They are told everything. */
  function welcome(link: string) {
    if (!room!.play) settle()
    fresh.add(link)
    room!.usedAt = now
    isChanged = true
  }
  /** Back to the room, for another game. The seats of those who walked out are for computer players again. */
  function endGame() {
    if (!room!.play || isPlaying()) return
    room!.seats.forEach((_, i) => settleUp(i, true))
    room!.play = null
    room!.seats.forEach((seat, i) => {
      if (seat.hasLeft) room!.seats[i] = spare()
    })
    settle()
    isChanged = true
  }
  function leave(seat: number) {
    const { seats } = room!
    settleUp(seat, true)
    if (isPlaying()) Object.assign(seats[seat], { kind: 'computer', key: '', tab: '', link: null, lostAt: null, hasLeft: true, account: undefined, deck: undefined, worn: undefined, username: undefined, takesStart: undefined })
    else {
      seats[seat] = room!.play ? { ...computer(seats[seat].person), hasLeft: true } : spare()
      if (!room!.play) settle()
    }
    isChanged = true
    closeIfEmpty()
  }
  /** Without any people the table is gone. */
  function closeIfEmpty() {
    if (room!.watchers.length === 0 && !room!.seats.some(({ kind }) => kind === 'person')) room = null
  }

  /** Whether nobody has to wait for the deck of this one. */
  const hasDeck = (seat: Sitting) => room!.mode !== 'decks' || seat.kind === 'computer' || isGone(seat, now) || typeof deckOf(seat) === 'object'

  function receive(link: string, message: unknown) {
    if (!isObject(message)) return refuse(link, 'move')
    const seat = seatOn(link)
    const eye = room!.watchers.findIndex((each) => each.link === link)
    if (message.type === 'hello') return seat < 0 && eye < 0 ? hello(link, message) : undefined
    // Whoever has not said hello, or has lost the seat, has to begin again.
    if (seat < 0 && eye < 0) return void close.push({ link, code: CLOSED_FOR_NOW })
    const isHost = hostOf(room!, now) === (seat < 0 ? eyeAt(eye) : seat)
    const isWaiting = room!.play === null
    const { seats, watchers } = room!
    if (message.type !== 'pong' && message.type !== 'shown' && message.type !== 'raised') room!.usedAt = now
    switch (message.type) {
      case 'person': {
        if (!isWaiting) return
        const person = readPerson(message.person, (seats[seat] ?? watchers[eye]).person)
        if (seat < 0) watchers[eye].person = person
        else Object.assign(seats[seat], { person: { ...person, color: seats[seat].person.color }, wanted: person.color })
        settle()
        isChanged = true
        return
      }
      case 'stand': {
        if (!isWaiting || seat < 0 || watchers.length >= MOST_WATCHERS) return refuse(link, 'move')
        const { person, wanted, key, tab, joined, account, deck, worn, dyes, username, takesStart } = seats[seat]
        watchers.push({ person: { ...person, color: wanted }, key, tab, link, joined, sent: 0, shown: 0, ...(account && { account }), deck, worn, dyes, username, takesStart })
        seats[seat] = spare()
        settle()
        isChanged = true
        return
      }
      case 'sit': {
        const place = isWaiting && seat < 0 ? placeFor() : -1
        if (place < 0) return refuse(link, 'move')
        const [{ person, key, tab, joined, account, deck, worn, dyes, username, takesStart }] = watchers.splice(eye, 1)
        seats[place] = { kind: 'person', person, wanted: person.color, key, tab, link, lostAt: null, joined, ...(account && { account }), deck, worn, dyes, username, takesStart }
        settle()
        isChanged = true
        return
      }
      case 'seat': {
        if (!isHost || !isWaiting) return refuse(link, 'move')
        const { change: wanted } = message
        const [least, most] = rules.seats
        if (wanted === 'add' && seats.length < most) seats.push({ ...spare(), ...(message.chosen !== undefined && { chosen: readChosen(message.chosen, BOT_KINDS[room!.game]) }) })
        else if (typeof wanted === 'number' && seats[wanted]?.kind === 'computer' && seats.length > least) seats.splice(wanted, 1)
        else return refuse(link, 'move')
        settle()
        isChanged = true
        return
      }
      case 'bot': {
        if (!isHost || !isWaiting) return refuse(link, 'move')
        const chosen = readChosen(message.chosen, BOT_KINDS[room!.game])
        const those = seats.filter(({ kind }, i) => kind === 'computer' && (message.seat === 'all' || message.seat === i))
        if (those.length === 0) return refuse(link, 'move')
        for (const each of those) each.chosen = chosen
        settle()
        isChanged = true
        return
      }
      case 'settings':
        if (!isHost || !isWaiting) return refuse(link, 'move')
        room!.settings = rules.readSettings(message.settings)
        isChanged = true
        return
      case 'deck': {
        // Theirs has changed, or they take the one that everybody begins with. In a game it is too late for that.
        const who = seats[seat] ?? watchers[eye]
        if (message.start === true && isWaiting) {
          Object.assign(who, { deck: startDeck(room!.game).cards, takesStart: true })
          isChanged = true
        } else if (who.account) {
          if (message.dye !== true) who.takesStart = undefined
          lookups.push({ key: who.key, profile: who.account.profile })
        }
        return
      }
      case 'password':
        if (!isHost || !isWaiting || typeof message.password !== 'string') return refuse(link, 'move')
        room!.password = typedPassword(message.password)
        isChanged = true
        return
      case 'start':
        if (!isHost || !isWaiting || seats.length < rules.seats[0] || !seats.every(hasDeck)) return refuse(link, 'move')
        return begin()
      case 'action':
        return seat < 0 ? refuse(link, 'move') : act(link, seat, message)
      case 'ready': {
        const { play } = room!
        const { number } = message
        if (seat < 0 || !play?.meeting || typeof number !== 'number' || number < play.meeting.from || number > play.number || play.meeting.ready[seat]) return
        play.meeting = { ...play.meeting, ready: play.meeting.ready.with(seat, true) }
        isChanged = true
        return
      }
      case 'raised': {
        const { play } = room!
        const { number, places } = message
        const holds = play && seat >= 0 ? rules.raisable(play.state, seat) : 0
        const isPlace = (place: unknown) => Number.isInteger(place) && (place as number) >= 0 && (place as number) < holds
        if (!play || seat < 0 || typeof number !== 'number' || number < play.since[seat] || number > play.number || !Array.isArray(places) || places.length > holds || !places.every(isPlace)) return
        // Passed on as it is, and not kept anywhere.
        const raised = [...new Set(places as number[])].sort((a, b) => a - b)
        for (const each of links()) if (each !== link) send.push({ link: each, message: { type: 'raised', seat, places: raised } })
        return
      }
      case 'shown': {
        const { play } = room!
        const { number } = message
        if (!play || typeof number !== 'number' || number > play.number || number <= (seat < 0 ? watchers[eye].shown : play.shown[seat])) return
        if (seat < 0) watchers[eye].shown = number
        else play.shown = play.shown.with(seat, number)
        isChanged = true
        return
      }
      case 'watch': {
        const { round } = message
        if (!room!.play || (round !== null && !Number.isInteger(round))) return
        ;(seat < 0 ? watchers[eye] : seats[seat]).watches = round as number | null
        isChanged = true
        return
      }
      case 'again':
        // Whoever has played goes back, and those who watched go with them.
        return seat < 0 ? undefined : endGame()
      case 'leave':
        close.push({ link, code: CLOSED_FOR_GOOD })
        if (seat >= 0) return leave(seat)
        blink((each) => each === link)
        return closeIfEmpty()
      case 'moves':
        send.push({ link, message: { type: 'moves', moves: seenMoves(room!, seat < 0 ? WATCHER : seat, (seats[seat] ?? watchers[eye]).watches).map(keptMove).reverse() } })
        return
      case 'pong':
        return
      default:
        return refuse(link, 'move')
    }
  }

  // ---------- What happens ----------

  if (input.type === 'message') receive(input.link, input.message)
  else if (input.type === 'closed') {
    const seat = seatOn(input.link)
    if (seat >= 0) lose(room.seats[seat])
    blink((link) => link === input.link)
  } else if (input.type === 'awake') {
    for (const seat of room.seats) if (seat.link && !input.links.includes(seat.link)) lose(seat)
    blink((link) => !input.links.includes(link))
  } else if (input.type === 'paid') {
    const seat = room.seats.findIndex(({ kind, key }) => kind === 'person' && key === input.key)
    if (room.play && seat >= 0 && input.report === `${room.id}.${room.games}`) {
      room.play.earned = put(room.play.earned ?? room.seats.map(() => null), seat, input.answer)
      isChanged = true
      const { link } = room.seats[seat]
      if (link && !fresh.has(link)) send.push({ link, message: { type: 'earned', game: room.games, answer: input.answer } })
    }
  } else if (input.type === 'brings') {
    const who = [...room.seats.filter(({ kind }) => kind === 'person'), ...room.watchers].find(({ key }) => key === input.key)
    if (who) {
      const { deck = null, worn, colors, color = null, username } = input.brings ?? {}
      if (room.mode === 'decks') who.deck = deck ?? (who.takesStart ? startDeck(room.game).cards : null)
      if (worn) who.worn = worn
      if (colors) who.dyes = { colors, color }
      if (username) who.username = username
      isChanged = true
    }
  } else {
    for (const { link, heardAt } of input.quiet) {
      close.push({ link, code: CLOSED_FOR_NOW })
      const seat = seatOn(link)
      // Their half minute began with the last sign of life.
      if (seat >= 0) lose(room.seats[seat], heardAt)
    }
    blink((link) => input.quiet.some((each) => each.link === link))
    if (now >= room.usedAt + FORGOTTEN) {
      for (const link of links()) refuse(link, 'no-room')
      room.seats.forEach((_, i) => settleUp(i, true))
      room = null
    }
  }
  const owed = () => ({ ...(debts.length > 0 && { debts }), ...(lookups.length > 0 && { lookups }) })
  if (!room) return { room, isChanged: true, send, close, wakeAt: null, listing: null, ...owed() }

  const wakes: number[] = [room.usedAt + FORGOTTEN]
  // Whoever has been gone for too long is played by the computer from now on.
  if (room.play && room.seats.some((seat, i) => isPlayed(seat, now) && room!.play!.memories[i] === null)) notice(room.play)
  // Nobody who played is there to go back to the room, only those who watched the computer players.
  if (room.play && !isPlaying() && isUnattended() && links().length > 0 && now >= looksUntil(room.play)) endGame()
  if (room.play) {
    goOn(room.play)
    const next = carryOn(room.play)
    if (next !== null) wakes.push(next)
    countAll(room.play)
  }
  const isAnyoneHere = links().length > 0
  if (isAnyoneHere) for (const seat of room.seats) if (seat.lostAt !== null && !isGone(seat, now)) wakes.push(seat.lostAt + PATIENCE)
  if (isAnyoneHere && now < room.usedAt + AWAKE) {
    if (now >= room.pingAt) {
      room.pingAt = now + PING_EVERY
      for (const link of links()) send.push({ link, message: { type: 'ping' } })
    }
    wakes.push(room.pingAt)
  }

  // ---------- Who has to know ----------

  const news = newsOf(room, now)
  const { password } = room
  const told = JSON.stringify(news)
  const isNews = told !== room.told
  if (isNews) {
    room.told = told
    isChanged = true
  }
  const tellNews = (link: string | null, key: string, you: number) => {
    if (link && (isNews || fresh.has(link))) send.push({ link, message: { type: 'room', room: news, you, key, ...(you === news.host && { password }) } })
  }
  room.seats.forEach(({ link, key }, seat) => tellNews(link, key, seat))
  room.watchers.forEach(({ link, key }, i) => tellNews(link, key, eyeAt(i)))
  const { play } = room
  const old = before.play && before.games === room.games ? before.play : null
  if (play) {
    /** Sends somebody how things stand now, if anything is different for them. False if not. */
    const tellView = (link: string | null, seat: number, watches: number | null = null, watched: number | null = null, canAct = false, left: number | null = null): boolean => {
      if (!link || (play.state === old?.state && !fresh.has(link) && watches === watched)) return false
      const view = viewOf(room!.game, play.state, seat, watches)
      const was = old && !fresh.has(link) ? viewOf(room!.game, old.state, seat, watched) : null
      // Nothing is different for them, and what they do next still counts.
      if (was && !canAct && JSON.stringify(was) === JSON.stringify(view)) return false
      const from = was ? newLines(was.log, view.log) : 0
      send.push({ link, message: { type: 'view', number: play.number, game: room!.games, view: { ...view, log: view.log.slice(from) }, from, left } })
      isChanged = true
      return true
    }
    play.sent = play.sent.map((sent, seat) => {
      const { link, watches } = room!.seats[seat]
      const clock = play.clocks[seat]
      const left = clock?.from != null ? Math.max(0, clock.from + rules.timer(room!.settings) * 1000 - now) : null
      return tellView(link, seat, watches, before.seats[seat]?.watches, play.since[seat] !== old?.since[seat], left) ? play.number : sent
    })
    for (const each of room.watchers) {
      if (tellView(each.link, WATCHER, each.watches, before.watchers.find(({ link }) => link === each.link)?.watches)) each.sent = play.number
    }
    play.earned?.forEach((answer, seat) => {
      const link = room!.seats[seat]?.link
      if (answer && link && fresh.has(link)) send.push({ link, message: { type: 'earned', game: room!.games, answer } })
    })
  }
  return { room, isChanged, send, close, wakeAt: Math.max(now, Math.min(...wakes)), listing: listingOf(room, now), ...owed() }
}

/** Whether somebody with this key has a seat in a game that is going on. */
export const isInGame = (room: Room, key: string): boolean =>
  room.play !== null && !ONLINE[room.game].isOver(room.play.state) && room.seats.some((seat) => seat.kind === 'person' && seat.key === key)

/** The last moves of computer players that somebody could see: those in their own round, or in the one they look into. */
function seenMoves({ game, play }: Room, seat: number, watches: number | null = null): BotMove[] {
  if (!play) return []
  const rules = ONLINE[game]
  const seen = [...rules.watches(play.state, seat, watches), ...(seat >= 0 ? rules.together(play.state, seat) : [])]
  return (play.history?.lately ?? []).filter((one) => seen.includes(one.seat))
}
/** For a report of somebody at this table: how the game stands, and how it came to that. Only the server ever reads it. `move`: the one of a computer player it is about. */
export function momentOf(room: Room, key: string, move: number | null): Moment | null {
  const seat = room.seats.findIndex((each) => each.kind === 'person' && each.key === key)
  const who = room.seats[seat] ?? room.watchers.find((each) => each.key === key)
  if (!who || !room.play) return null
  const { state, history } = room.play
  return momentIn(room.game, state, history ?? began(state), seat < 0 ? WATCHER : seat, who.watches ?? null, seenMoves(room, seat < 0 ? WATCHER : seat, who.watches).find(({ id }) => id === move) ?? null)
}

/** Some letters that nobody can guess. */
export function lettersFrom(seed: Seed, letters: string, length: number): string {
  let text = ''
  for (let i = 0; i < length; i++) {
    let at: number
    ;[at, seed] = randomBelow(letters.length, seed)
    text += letters[at]
  }
  return text
}
