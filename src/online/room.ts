import { GAMES, type Game } from '../data'
import { anyCharacter, COMPUTER_COLORS, computerPlayer, freeColor, nameOf, readPerson, type Person } from '../engine/people'
import { random, randomBelow, type Seed } from '../engine/random'
import { lucky, ONLINE, type SentAction } from './games'
import { CLOSED_FOR_GOOD, CLOSED_FOR_NOW, PING_EVERY, typedPassword, type FromRoom, type OpenTable, type Refusal, type RoomNews, type RoomSeat } from './messages'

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
  /** The turn timer of each seat. */
  clocks: ({ about: string; from: number | null } | null)[]
  /** Nothing goes on until everyone is ready. `from` is the number of the state they are asked about. */
  meeting: { from: number; ready: boolean[] } | null
  luck: Seed
}
export interface Room {
  id: string
  game: Game
  seats: Sitting[]
  settings: unknown
  /** For whoever comes by the list of open tables. Empty: there is none. */
  password: string
  /** How many have joined, and how many games have begun here. */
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
/** A device reports by itself that the time ran out, with what was picked. So the room waits a little longer than that. */
const GRACE = 1_500
/** More moves than this in one go, with nobody else to wait for, would mean that something is stuck. */
const MANY = 300

export const newRoom = (id: string, game: Game, settings: unknown, now: number, seed: Seed): Room => ({
  id,
  game,
  seats: Array.from({ length: ONLINE[game].computers }).reduce<Sitting[]>((seats) => [...seats, spareComputer(seats, chances(seed ^ seats.length))], []),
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

function hostOf({ seats }: Room, now: number): number {
  const first = (some: (seat: Sitting) => boolean) =>
    seats.reduce((best, seat, i) => (seat.kind === 'person' && some(seat) && (best < 0 || seat.joined < seats[best].joined) ? i : best), -1)
  const here = first((seat) => !isGone(seat, now))
  return here >= 0 ? here : first(() => true)
}

function newsOf(room: Room, now: number): RoomNews {
  const { id, game, settings, play, password } = room
  const isPlaying = play !== null && !ONLINE[game].isOver(play.state)
  return {
    id,
    game,
    settings,
    isPlaying,
    isLocked: password !== '',
    table: play && room.games,
    // A computer player always is.
    ready: play?.meeting ? room.seats.map((seat, i) => isPlayed(seat, now) || play.meeting!.ready[i]) : null,
    host: hostOf(room, now),
    seats: room.seats.map((seat): RoomSeat => ({
      person: seat.person,
      kind: seat.kind,
      away: seat.hasLeft || isGone(seat, now) ? 'played' : seat.lostAt !== null ? 'lost' : null,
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
/** A computer player that is not here yet, as somebody who is not here yet either. */
function spareComputer(seats: Sitting[], luck: () => number): Sitting {
  const color = COMPUTER_COLORS.find((each) => !seats.some(({ kind, hasLeft, wanted }) => kind === 'computer' && !hasLeft && wanted === each)) ?? COMPUTER_COLORS[0]
  return computer(computerPlayer(anyCharacter(luck(), seats.map(({ person }) => person.character)), color))
}
/** No computer player has the character of somebody else at the table. */
function settleCharacters({ seats }: Room, luck: () => number) {
  seats.forEach((seat, i) => {
    const others = seats.filter((_, j) => j !== i).map(({ person }) => person.character)
    if (seat.kind === 'computer' && others.includes(seat.person.character)) seat.person = { ...seat.person, character: anyCharacter(luck(), others) }
  })
}
/** A table is open while it waits for people, somebody is there, and there is room for one more. A computer player gives up its seat. */
function listingOf(room: Room, now: number): Listing | null {
  const { game, seats, play, password } = room
  const size = ONLINE[game].seats[1]
  const people = seats.filter((seat) => seat.kind === 'person' && !isGone(seat, now))
  const host = seats[hostOf(room, now)]
  if (play || !host || people.length >= size || !people.some(({ link }) => link)) return null
  const faceOf = ({ person: { character, color } }: Sitting) => ({ character, color })
  // The host first, and then as they came.
  const inOrder = [host, ...people.filter((seat) => seat !== host).sort((a, b) => a.joined - b.joined)]
  return { game, host: { ...faceOf(host), name: nameOf(host.person) }, people: inOrder.map(faceOf), size, password }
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
  if (!before) {
    if (input.type === 'message') {
      send.push({ link: input.link, message: { type: 'refused', why: 'no-room' } })
      close.push({ link: input.link, code: CLOSED_FOR_GOOD })
    }
    return { room: null, isChanged: false, send, close, wakeAt: null, listing: null }
  }

  let room: Room | null = { ...before, seats: before.seats.map((seat) => ({ ...seat })), play: before.play && { ...before.play } }
  const rules = ONLINE[room.game]
  // Not the numbers the cards come from.
  const luck = chances(chance.seed ^ 0x5a17e)
  const spare = () => spareComputer(room!.seats, luck)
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
  const lose = (seat: Sitting, lostAt = now) => {
    Object.assign(seat, { link: null, lostAt })
    isChanged = true
  }
  const isPlaying = () => room!.play !== null && !rules.isOver(room!.play.state)
  /** Everyone who plays: the seats of the table, and whoever the game itself brings along. */
  const everyone = (play: Play) => [...room!.seats.keys(), ...rules.extras(play.state)]
  /** Whether the computer plays there. */
  const isComputer = (seat: number) => !room!.seats[seat] || isPlayed(room!.seats[seat], now)

  // ---------- The game ----------

  /** Puts the game into its next state. `by` is the seat that made a move, if it was a real one. */
  function change(play: Play, state: unknown, { by, isQuiet }: { by?: number; isQuiet?: boolean } = {}) {
    const isNew = play.since.map((_, seat) => rules.moment(play.state, seat) !== rules.moment(state, seat))
    /** The others in the same round. */
    const near = by === undefined ? null : rules.together(play.state, by)
    play.state = state
    play.number++
    play.since = play.since.map((number, seat) => (isNew[seat] || (seat === by && !isQuiet) ? play.number : number))
    if (!isQuiet) play.movedAt = play.movedAt.map((time, seat) => (isNew[seat] || !near || near.includes(seat) ? now : time))
    if (isNew.some(Boolean)) meet(play)
    isChanged = true
  }
  /** Whether everyone has to be ready before anything else happens. */
  function meet(play: Play) {
    play.meeting = rules.meets(play.state) && { from: play.number, ready: room!.seats.map(() => false) }
  }
  /** Goes on once everyone is ready. While nobody is here it waits, like everything else. */
  function goOn(play: Play) {
    const { seats } = room!
    if (!play.meeting?.ready.every((isReady, i) => isReady || isPlayed(seats[i], now)) || !seats.some(({ link }) => link)) return
    play.meeting = null
    isChanged = true
    const next = rules.meets(play.state)?.then
    const result = next && rules.apply(play.state, next)
    if (!result?.ok) return void (play.movedAt = play.movedAt.map(() => now))
    change(play, result.state)
    notice(play)
  }
  /** The computer players take in what has happened. */
  function notice(play: Play) {
    for (const i of everyone(play)) {
      if (!isComputer(i)) continue
      // Whoever has just taken over a seat reads up on the game so far.
      const { state, memory } = rules.notice(play.state, i, (play.memories[i] ?? { memory: rules.newMemory(play.state, play.luck ^ i) }).memory)
      play.memories = put(play.memories, i, { memory })
      play.state = state
    }
  }
  const begin = () => {
    const { seats, settings } = room!
    const state = rules.create(seats.map(({ person }) => nameOf(person)), chance.seed, settings)
    const each = <T,>(value: T) => seats.map(() => value)
    room!.games++
    for (const seat of seats) delete seat.watches
    room!.play = {
      state, number: 1, since: each(1), sent: each(1), shown: each(0), movedAt: each(now), memories: each(null), thinking: each(null), clocks: each(null), meeting: null,
      // Not the seed of the game: what a computer player does must say nothing about the cards.
      luck: randomBelow(2 ** 31, chance.seed ^ 0x2f6b1c)[1],
    }
    meet(room!.play)
    notice(room!.play)
    room!.seats.forEach(({ link }) => link && fresh.add(link))
    isChanged = true
  }
  const luckFrom = (play: Play) => {
    const [luck, next] = lucky(play.luck)
    play.luck = next
    return luck
  }

  /** Everybody who looks into the round of these players, and whether their device has shown everything. */
  const watching = (play: Play, near: number[]): boolean[] =>
    room!.seats.flatMap(({ link, watches = null }, seat) => (link && rules.watches(play.state, seat, watches).some((each) => near.includes(each)) ? [play.shown[seat] >= play.sent[seat]] : []))

  /** Lets the computer players and the turn timer do everything that is due, and finds out when the next thing is. */
  function carryOn(play: Play): number | null {
    let next: number | null = null
    const at = (time: number) => void (next = next === null ? time : Math.min(next, time))
    for (let round = 0; round < MANY; round++) {
      next = null
      const { seats } = room!
      // When nobody is here the room waits.
      if (rules.isOver(play.state) || play.meeting || !seats.some(({ link }) => link)) {
        play.thinking = play.thinking.map(() => null)
        play.clocks = play.clocks.map(() => null)
        return null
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
        const thought = played ? rules.thought(play.state, seat, 0, isAlone) : null
        // Without a person in the round, the computer players leave time to look for whoever watches them. People never wait for that.
        const eyes = thought && isAlone ? watching(play, near) : []
        const looksUntil = Math.max(...near.map((each) => play.movedAt[each] ?? 0)) + LONGEST_SHOW
        const notShown = thought ? [...near.filter((each) => !isShown(each)).map(lateAt), ...eyes.filter((hasSeen) => !hasSeen && now < looksUntil).map(() => looksUntil)] : []
        let thinking = play.thinking[seat] ?? null
        if (thinking?.about !== thought?.about) {
          thinking = thought && { about: thought.about, time: thought.time && Math.min(isAlone && eyes.length === 0 ? UNSEEN : Infinity, rules.thought(play.state, seat, luckFrom(play), isAlone)!.time), from: null }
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
        const wasSeen = seats.map(({ link, watches }, i) => (link ? JSON.stringify(viewOf(room!.game, play.state, i, watches)) : ''))
        const { state, memory } = rules.play(play.state, seat, play.memories[seat]!.memory, play.luck)
        luckFrom(play)
        play.memories = put(play.memories, seat, { memory })
        play.thinking = put(play.thinking, seat, null)
        change(play, state, { by: seat })
        notice(play)
        // If nobody can see any of it, it goes straight on: a pause would tell them that something happened.
        const isSecret = seats.every(({ link, watches }, i) => !link || JSON.stringify(viewOf(room!.game, play.state, i, watches)) === wasSeen[i])
        const thought = isSecret && rules.waitingFor(play.state).includes(seat) ? rules.thought(play.state, seat, 0, false) : null
        if (thought) play.thinking = put(play.thinking, seat, { about: thought.about, time: 0, from: now })
        continue
      }
      if (runsOut !== null) {
        const seat: number = runsOut
        const action = rules.whenTimeIsUp(play.state, seat, null)
        const result = action && rules.apply(play.state, action)
        play.clocks = play.clocks.with(seat, null)
        if (!result?.ok) return next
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
    change(play, result.state, { by: seat, isQuiet })
    // There is nothing to look at when someone sorts their own cards.
    if (isQuiet && hadShown) play.shown = play.shown.with(seat, play.number)
    notice(play)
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
      if (isPlaying()) return refuse(link, 'started')
      // The game is over and somebody new comes: everyone else is back in the room as well.
      endGame()
      const place = placeFor()
      if (place < 0) return refuse(link, 'full')
      room!.joins++
      // With a new key: whoever sat here before cannot come back to this seat.
      seats[place] = { kind: 'person', person, wanted: person.color, key: chance.key, tab, link, lostAt: null, joined: room!.joins }
    }
    if (!room!.play) settle()
    fresh.add(link)
    room!.usedAt = now
    isChanged = true
  }
  /** Back to the room, for another game. The seats of those who walked out are for computer players again. */
  function endGame() {
    if (!room!.play || isPlaying()) return
    room!.play = null
    room!.seats.forEach((seat, i) => {
      if (seat.hasLeft) room!.seats[i] = spare()
    })
    settle()
    isChanged = true
  }
  function leave(seat: number) {
    const { seats } = room!
    if (isPlaying()) Object.assign(seats[seat], { kind: 'computer', key: '', tab: '', link: null, lostAt: null, hasLeft: true })
    else {
      seats[seat] = room!.play ? { ...computer(seats[seat].person), hasLeft: true } : spare()
      if (!room!.play) settle()
    }
    isChanged = true
    if (!seats.some(({ kind }) => kind === 'person')) room = null
  }

  function receive(link: string, message: unknown) {
    if (!isObject(message)) return refuse(link, 'move')
    const seat = seatOn(link)
    if (message.type === 'hello') return seat < 0 ? hello(link, message) : undefined
    // Whoever has not said hello, or has lost the seat, has to begin again.
    if (seat < 0) return void close.push({ link, code: CLOSED_FOR_NOW })
    const isHost = hostOf(room!, now) === seat
    const isWaiting = room!.play === null
    const { seats } = room!
    if (message.type !== 'pong' && message.type !== 'shown' && message.type !== 'raised') room!.usedAt = now
    switch (message.type) {
      case 'person': {
        if (!isWaiting) return
        const person = readPerson(message.person, seats[seat].person)
        Object.assign(seats[seat], { person: { ...person, color: seats[seat].person.color }, wanted: person.color })
        settle()
        isChanged = true
        return
      }
      case 'seat': {
        if (!isHost || !isWaiting) return refuse(link, 'move')
        const { change: wanted } = message
        const [least, most] = rules.seats
        if (wanted === 'add' && seats.length < most) seats.push(spare())
        else if (typeof wanted === 'number' && seats[wanted]?.kind === 'computer' && seats.length > least) seats.splice(wanted, 1)
        else return refuse(link, 'move')
        settle()
        isChanged = true
        return
      }
      case 'settings':
        if (!isHost || !isWaiting) return refuse(link, 'move')
        room!.settings = rules.readSettings(message.settings)
        isChanged = true
        return
      case 'password':
        if (!isHost || !isWaiting || typeof message.password !== 'string') return refuse(link, 'move')
        room!.password = typedPassword(message.password)
        isChanged = true
        return
      case 'start':
        if (!isHost || !isWaiting || seats.length < rules.seats[0]) return refuse(link, 'move')
        return begin()
      case 'action':
        return act(link, seat, message)
      case 'ready': {
        const { play } = room!
        const { number } = message
        if (!play?.meeting || typeof number !== 'number' || number < play.meeting.from || number > play.number || play.meeting.ready[seat]) return
        play.meeting = { ...play.meeting, ready: play.meeting.ready.with(seat, true) }
        isChanged = true
        return
      }
      case 'raised': {
        const { play } = room!
        const { number, places } = message
        const holds = play ? rules.raisable(play.state, seat) : 0
        const isPlace = (place: unknown) => Number.isInteger(place) && (place as number) >= 0 && (place as number) < holds
        if (!play || typeof number !== 'number' || number < play.since[seat] || number > play.number || !Array.isArray(places) || places.length > holds || !places.every(isPlace)) return
        // Passed on as it is, and not kept anywhere.
        const raised = [...new Set(places as number[])].sort((a, b) => a - b)
        for (const each of seats) if (each.link && each.link !== link) send.push({ link: each.link, message: { type: 'raised', seat, places: raised } })
        return
      }
      case 'shown': {
        const { play } = room!
        const { number } = message
        if (!play || typeof number !== 'number' || number > play.number || number <= play.shown[seat]) return
        play.shown = play.shown.with(seat, number)
        isChanged = true
        return
      }
      case 'watch': {
        const { round } = message
        if (!room!.play || (round !== null && !Number.isInteger(round))) return
        seats[seat].watches = round as number | null
        isChanged = true
        return
      }
      case 'again':
        return endGame()
      case 'leave':
        close.push({ link, code: CLOSED_FOR_GOOD })
        return leave(seat)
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
  } else if (input.type === 'awake') {
    for (const seat of room.seats) if (seat.link && !input.links.includes(seat.link)) lose(seat)
  } else {
    for (const { link, heardAt } of input.quiet) {
      close.push({ link, code: CLOSED_FOR_NOW })
      const seat = seatOn(link)
      // Their half minute began with the last sign of life.
      if (seat >= 0) lose(room.seats[seat], heardAt)
    }
    if (now >= room.usedAt + FORGOTTEN) {
      for (const { link } of room.seats) if (link) refuse(link, 'no-room')
      room = null
    }
  }
  if (!room) return { room, isChanged: true, send, close, wakeAt: null, listing: null }

  const wakes: number[] = [room.usedAt + FORGOTTEN]
  // Whoever has been gone for too long is played by the computer from now on.
  if (room.play && room.seats.some((seat, i) => isPlayed(seat, now) && room!.play!.memories[i] === null)) notice(room.play)
  if (room.play) {
    goOn(room.play)
    const next = carryOn(room.play)
    if (next !== null) wakes.push(next)
  }
  const isAnyoneHere = room.seats.some(({ link }) => link)
  if (isAnyoneHere) for (const seat of room.seats) if (seat.lostAt !== null && !isGone(seat, now)) wakes.push(seat.lostAt + PATIENCE)
  if (isAnyoneHere && now < room.usedAt + AWAKE) {
    if (now >= room.pingAt) {
      room.pingAt = now + PING_EVERY
      for (const { link } of room.seats) if (link) send.push({ link, message: { type: 'ping' } })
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
  room.seats.forEach(({ link, key }, you) => {
    if (link && (isNews || fresh.has(link))) send.push({ link, message: { type: 'room', room: news, you, key, ...(you === news.host && { password }) } })
  })
  const { play } = room
  const old = before.play && before.games === room.games ? before.play : null
  if (play) {
    play.sent = play.sent.map((sent, seat) => {
      const { link, watches } = room!.seats[seat]
      if (!link || (play.state === old?.state && !fresh.has(link) && watches === before.seats[seat].watches)) return sent
      const view = viewOf(room!.game, play.state, seat, watches)
      const was = old && !fresh.has(link) ? viewOf(room!.game, old.state, seat, before.seats[seat].watches) : null
      // Nothing is different for them, and what they do next still counts.
      if (was && play.since[seat] === old!.since[seat] && JSON.stringify(was) === JSON.stringify(view)) return sent
      const from = was ? newLines(was.log, view.log) : 0
      const clock = play.clocks[seat]
      const left = clock?.from != null ? Math.max(0, clock.from + rules.timer(room!.settings) * 1000 - now) : null
      send.push({ link, message: { type: 'view', number: play.number, game: room!.games, view: { ...view, log: view.log.slice(from) }, from, left } })
      isChanged = true
      return play.number
    })
  }
  return { room, isChanged, send, close, wakeAt: Math.max(now, Math.min(...wakes)), listing: listingOf(room, now) }
}

/** Whether somebody with this key has a seat in a game that is going on. */
export const isInGame = (room: Room, key: string): boolean =>
  room.play !== null && !ONLINE[room.game].isOver(room.play.state) && room.seats.some((seat) => seat.kind === 'person' && seat.key === key)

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
