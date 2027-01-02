/** Shared by the tests: a room without a server, with a network that is as bad as it likes and players who are computers. */
import type { Game } from '../data'
import { NEWCOMER, type Person } from '../engine/people'
import { random, type Seed } from '../engine/random'
import { WATCHER } from '../engine/turns'
import * as tarokerBots from '../games/taroker/bots'
import type { TarokerView } from '../games/taroker/view'
import * as warotBots from '../games/warot/bots'
import { roundId, type TournamentView } from '../games/warot/tournament'
import * as tournamentBots from '../games/warot/tournamentBots'
import type { WarotView } from '../games/warot/view'
import type { BadMove, KeptMove } from './badMoves'
import { ONLINE } from './games'
import { eyeAt, QUIET, type FromRoom, type RoomNews, type ToRoom } from './messages'
import { bringsOf } from '../profile/brings'
import { newProfile, type Answer, type Profile } from '../profile/profile'
import { newRoom, step, type Debt, type Listing, type Room } from './room'

/** What the table is called in its address. */
export const ID = 'm4kq7wd2xv'

type News = Extract<FromRoom, { type: 'view' }>
type Move = { type: string }

/** What a device would do now, going by nothing but what it was sent. Null while others are waited for. */
type Brain = (view: { log: unknown[] }, wasRefused?: boolean) => Move | null
export function tarokerBrain(seed: Seed): Brain {
  return (seen) => {
    const view = seen as TarokerView
    const { you, phase, pending, players, turn } = view
    if (phase === 'gameOver' || view.watching) return null
    if (phase === 'roundEnd') return { type: 'nextRound' }
    if (phase === 'themes') return view.themes ? null : { type: 'themes', themes: tarokerBots.chooseThemes(seed) }
    const isMine = pending ? pending.seat === you : phase === 'rituals' ? players[you].isChoosing : turn === you
    return isMine ? tarokerBots.chooseMove(view) : null
  }
}
/** Whether a game for two waits for this player. */
function isAsked(view: WarotView): boolean {
  const { you, phase, pending, turn, opening, players, step } = view
  if (phase === 'gameOver' || phase === 'roundEnd') return false
  if (phase === 'arming') return view.arming !== null
  if (view.auction && view.auction.stage !== 'over' && step?.type === 'auction') return view.auction.stage === 'bidding' ? view.auction.turn === you : !view.auction.bidders[you].ready
  if (pending?.type === 'look') return pending.seats.includes(you)
  if (pending) return pending.seat === you
  return phase === 'between' ? step !== null : phase === 'placing' ? players[you].lanes.filter(Boolean).length < opening[you] : turn === you
}
/** In a game for two, or in a tournament: what it is sent says which. */
export function warotBrain(seed: Seed): Brain {
  let memory = warotBots.newMemory(seed)
  let inTournament = tournamentBots.newMemory(seed)
  return (seen) => {
    if ('stage' in seen) {
      const view = seen as TournamentView
      const { stage, duel, ready, log } = view
      if (stage === 'waiting' || stage === 'over' || (stage === 'meeting' && ready![duel!.you])) return null
      if (stage === 'auction' && !isAsked({ ...view.hall!.game, log })) return null
      if (stage === 'round' && duel!.phase !== 'roundEnd') {
        if (!isAsked({ ...duel!, log })) return null
        if (duel!.pending?.type === 'look') return { type: 'seen' }
      }
      const thought = tournamentBots.chooseMove(view, tournamentBots.watch(inTournament, view), warotBots.quickly(1))
      inTournament = thought.memory
      return thought.action
    }
    const view = seen as WarotView
    if (view.watching || !isAsked(view)) return null
    if (view.pending?.type === 'look') return { type: 'seen' }
    memory = warotBots.watch(memory, view)
    const thought = warotBots.chooseMove(view, memory, warotBots.quickly(1))
    memory = thought.memory
    return thought.action
  }
}

/** How bad things are: chances from 0 to 1 that something goes wrong with a move. */
export interface Weather {
  cut: number
  /** The connection dies, and the room does not hear of it. */
  silent: number
  double: number
  late: number
  leaves: number
}
export const FINE: Weather = { cut: 0, silent: 0, double: 0, late: 0, leaves: 0 }
export const BAD: Weather = { cut: 0.03, silent: 0.02, double: 0.15, late: 0.08, leaves: 0.004 }

/** Every profile begins with this here, so that it is found wherever it does not belong. */
const SECRET = 'hiddenprofile'
export class Device {
  link: string | null = null
  key: string | null = null
  room: RoomNews | null = null
  you = -1
  number = 0
  view: { log: unknown[] } | null = null
  refusals: string[] = []
  /** It looks for bad moves of computer players. */
  tests = false
  moves: KeptMove[] | null = null
  hasLeft = false
  /** The number of the last view it has made a move for. */
  acted = 0
  /** How many refusals it has taken note of. */
  excused = 0
  /** Where what they earn goes. */
  profile: string
  /** What they were told that they have earned. */
  earned: Answer | null = null
  constructor(
    readonly tab: string,
    readonly person: Person,
    readonly brain: Brain,
  ) {
    this.profile = `${SECRET}${tab.toLowerCase().replace(/[^a-z0-9]/g, '')}`.padEnd(32, '0').slice(0, 32)
  }

  hear(message: FromRoom) {
    if (message.type === 'room') Object.assign(this, { room: message.room, you: message.you, key: message.key })
    else if (message.type === 'refused') this.refusals.push(message.why)
    else if (message.type === 'moves') this.moves = message.moves
    else if (message.type === 'earned') this.earned = message.answer
    else if (message.type === 'view') {
      const { view, from, number } = message as News
      if (from > 0 && (this.view?.log.length ?? 0) < from) throw new Error('The device has not got what this builds on')
      this.view = { ...view, log: [...(from > 0 ? this.view!.log.slice(0, from) : []), ...view.log] }
      this.number = number
    }
  }
}

export class Hub {
  room: Room | null
  now = 1_000_000
  wakeAt: number | null = null
  /** How the table stands on the list of open tables. */
  listing: Listing | null = null
  steps = 0
  /** The bad moves that were sent in. */
  reports: BadMove[] = []
  /** What profiles have to hear of. */
  debts: Debt[] = []
  devices: Device[] = []
  /** What the server knows about everybody, by the name of their profile. Who is not here has never done anything. */
  profiles: Record<string, Profile> = {}
  /** How often somebody's profile was asked. */
  lookedUp = 0
  /** Every message that was sent to anyone. */
  onSent: (device: Device, message: FromRoom) => void = () => {}
  private heardAt = new Map<string, number>()
  private plans: { at: number; run: () => void }[] = []
  private links = 0
  private seed: Seed

  constructor(
    game: Game,
    seed: Seed,
    settings: unknown = undefined,
    readonly weather = FINE,
    mode?: 'decks',
  ) {
    this.seed = seed
    this.room = newRoom(ID, game, settings, this.now, seed, undefined, mode)
  }

  luck(): number {
    const [value, next] = random(this.seed)
    this.seed = next
    return value
  }
  in(time: number, run: () => void) {
    this.plans.push({ at: this.now + time, run })
  }
  private deviceOn = (link: string) => this.devices.find((device) => device.link === link)

  step(input: Parameters<typeof step>[1]) {
    this.steps++
    // Now and then the room falls asleep, and only what can be written down is left of it.
    if (this.luck() < 0.05) this.room = JSON.parse(JSON.stringify(this.room)) as Room | null
    const { room, send, close, wakeAt, listing, reports, debts, lookups } = step(this.room, input, this.now, { seed: Math.floor(this.luck() * 2 ** 32), key: `key-${this.links}-${Math.floor(this.luck() * 1e9)}` })
    this.room = room
    this.wakeAt = wakeAt
    this.listing = listing
    this.reports.push(...(reports ?? []))
    this.debts.push(...(debts ?? []))
    for (const { key, profile } of lookups ?? []) {
      this.lookedUp++
      this.in(20, () => this.room && this.step({ type: 'brings', key, brings: bringsOf(this.profiles[profile] ?? newProfile(0, 0), this.room.game) }))
    }
    for (const { link, message } of send) {
      const device = this.deviceOn(link)
      // Everything travels as text.
      const text = JSON.stringify(message)
      if (text.includes(SECRET)) throw new Error(`Somebody was sent a profile: ${text.slice(0, 200)}`)
      const copy = JSON.parse(text) as FromRoom
      if (device) {
        this.onSent(device, copy)
        device.hear(copy)
        if (copy.type === 'ping') this.say(device, { type: 'pong' })
      }
    }
    for (const { link } of close) {
      const device = this.deviceOn(link)
      if (device) device.link = null
      this.heardAt.delete(link)
    }
  }
  say(device: Device, message: ToRoom | Record<string, unknown>) {
    const { link } = device
    if (!link) return
    this.heardAt.set(link, this.now)
    this.step({ type: 'message', link, message: JSON.parse(JSON.stringify(message)) })
  }
  join(tab: string, person: Partial<Person> = {}, brain: Brain = () => null, tests = false): Device {
    const device = new Device(tab, { ...NEWCOMER, name: tab, ...person }, brain)
    device.tests = tests
    this.devices.push(device)
    this.connect(device)
    return device
  }
  connect(device: Device, isWatching = false) {
    device.link = `link-${++this.links}`
    this.say(device, { type: 'hello', person: device.person, key: device.key, tab: device.tab, version: '', ...(isWatching && { watch: true }), ...(device.tests && { tests: true }), profile: device.profile, zone: 0 })
  }
  cut(device: Device, isSilent = false) {
    const { link } = device
    device.link = null
    if (link && !isSilent) this.step({ type: 'closed', link })
  }
  /** Lets time pass, with everything that happens in it. */
  wait(time: number) {
    const end = this.now + time
    while (this.next(end));
    this.now = end
  }
  /** Goes to the next thing that happens. False when there is nothing before `end`. */
  next(end = Infinity): boolean {
    const plan = this.plans.reduce<{ at: number; run: () => void } | null>((first, each) => (!first || each.at < first.at ? each : first), null)
    const at = Math.min(plan?.at ?? Infinity, this.wakeAt ?? Infinity)
    if (at === Infinity || at > end) return false
    this.now = Math.max(this.now, at)
    if (plan && plan.at === at) {
      this.plans.splice(this.plans.indexOf(plan), 1)
      plan.run()
      return true
    }
    const quiet = [...this.heardAt].filter(([, heard]) => this.now - heard > QUIET).map(([link, heard]) => ({ link, heardAt: heard }))
    quiet.forEach(({ link }) => this.heardAt.delete(link))
    this.wakeAt = null
    this.step({ type: 'time', quiet })
    return true
  }

  /** The round this device looks into, in a tournament. */
  watchedBy = ({ you }: Device): number | null => (you < 0 ? this.room?.watchers[eyeAt(you)] : this.room?.seats[you])?.watches ?? null
  /** What the room thinks this device should see. */
  truth = (device: Device) => JSON.parse(JSON.stringify(ONLINE[this.room!.game].viewFor(this.room!.play!.state, Math.max(device.you, WATCHER), this.watchedBy(device)))) as { log: unknown[] }

  /** A device looks at what it has, shows it, thinks, and makes its move. Things go wrong on the way. */
  private live(device: Device) {
    if (device.hasLeft) return
    const again = () => this.live(device)
    const isBad = (chance: number) => this.luck() < chance
    if (!device.link) {
      this.in(this.luck() * (isBad(0.3) ? 90_000 : 4_000), () => {
        if (!device.link) this.connect(device)
        again()
      })
      return
    }
    const { weather } = this
    const { number } = device
    this.say(device, { type: 'shown', number })
    const wasRefused = device.acted === number && device.refusals.length > device.excused
    device.excused = device.refusals.length
    const { ready } = device.room ?? {}
    if (ready) {
      // Sometimes it is looked at for a while.
      if (device.you >= 0 && !ready[device.you] && isBad(0.6)) this.say(device, { type: 'ready', number })
    }
    const move = !ready && device.view && (device.acted < number || wasRefused) ? device.brain(device.view, wasRefused) : null
    if (move) {
      const message = { type: 'action', number, action: move }
      device.acted = number
      this.say(device, message)
      if (isBad(weather.double)) this.say(device, message)
      if (isBad(weather.late)) this.in(this.luck() * 6_000, () => this.say(device, message))
    }
    // Whoever waits in a tournament looks into another round now and then, or into one that they may not see.
    const seen = device.view as unknown as Partial<TournamentView> | null
    if (seen?.pairs && isBad(seen.stage === 'waiting' ? 0.4 : 0.05)) {
      this.say(device, { type: 'watch', round: isBad(0.2) ? null : roundId(seen.round!, Math.floor(this.luck() * seen.pairs.length)) })
    }
    const others = this.devices.filter((other) => other !== device && !other.hasLeft && other.you >= 0)
    if (isBad(weather.leaves) && others.length > 0) {
      device.hasLeft = true
      return this.say(device, { type: 'leave' })
    }
    if (isBad(weather.cut)) this.cut(device)
    else if (isBad(weather.silent)) this.cut(device, true)
    this.in(200 + this.luck() * 2_500, again)
  }
  /** Plays a whole game with these devices. Gives up when it takes far too long. */
  play(check: () => void = () => {}, longest = 40_000) {
    for (const device of this.devices) this.in(this.luck() * 1000, () => this.live(device))
    const isOver = () => !this.room?.play || ONLINE[this.room.game].isOver(this.room.play.state)
    for (let i = 0; !isOver(); i++) {
      if (i > longest || !this.next()) throw new Error(`Stuck after ${i}: ${JSON.stringify(this.room?.seats.map(({ kind, link, lostAt }) => [kind, link, lostAt]))} ${JSON.stringify(this.room?.play?.thinking)}`)
      check()
    }
  }
}
