/*
 * How much playing brings, worked out from whole games between computer players. Only `npm run economy` uses this.
 * Somebody sits on seat 0. The others are what a game alone has. Everything is paid by the same rules as in the real game.
 */
import type { Game } from '../data'
import type { Brain } from '../engine/brains'
import type { Seat } from '../engine/turns'
import { ONLINE } from '../online/games'
import { bountiesOf, sundayOf, weekliesOf } from './bounties'
import type { Level, Played } from './played'
import { asked, newProfile, type Profile } from './profile'
import { NO_TALLY, tallied, toReport } from './tally'

export type Kind = Game | 'tournament'
/** One finished game: what would be reported to a profile, and what happened in it that takes time. */
export interface Timed {
  kind: Kind
  played: Played
  /** Moves of somebody themselves: in a turn, and while everybody chooses at once (cards to put down, altar, auctions, picks). */
  turns: number
  choices: number
  /** What they have to watch: moves of the others in their round, and how many milliseconds these think. */
  watched: number
  thinking: number
  rounds: number
}

const MOST_STEPS = 60_000
/** Plays one game. `level`: how good the others are. The one it is about plays like a Normal one. */
export function timedGame(kind: Kind, level: Level, seed: number, players: number, settings?: unknown): Timed {
  const game: Game = kind === 'taroker' ? 'taroker' : 'warot'
  const play = ONLINE[game]
  const brainOf = (seat: Seat): Brain => ({ level: seat === 0 ? 'normal' : level, archetype: seat === 0 ? 'tactical' : ['offensive', 'gambler'][Number(game === 'taroker')] })
  let state = play.create(Array.from({ length: players }, (_, i) => `Player ${i + 1}`), seed, play.readSettings(settings ?? null))
  const memories = new Map<Seat, unknown>()
  const memoryOf = (seat: Seat) => memories.get(seat) ?? play.newMemory(state, seed + seat, brainOf(seat))
  let tally = NO_TALLY
  const time = { turns: 0, choices: 0, watched: 0, thinking: 0 }
  let luck = seed
  for (let step = 0; step < MOST_STEPS && !tally.end; step++) {
    tally = tallied(tally, state, 0, (seat) => (seat === 0 ? 'person' : brainOf(seat)))
    if (tally.end) break
    const meets = play.meets(state)
    const waiting = play.waitingFor(state)
    const next = waiting.length === 0 ? play.next(state) ?? meets?.then : null
    if (next) {
      const outcome = play.apply(state, next)
      if (!outcome.ok) throw new Error(`${kind} ${seed}: ${outcome.reason}`)
      state = outcome.state
      continue
    }
    if (waiting.length === 0) throw new Error(`${kind} ${seed}: nobody can do anything`)
    const mine = play.together(state, 0)
    for (const seat of waiting) {
      const noticed = play.notice(state, seat, memoryOf(seat))
      state = noticed.state
      memories.set(seat, noticed.memory)
      if (!play.waitingFor(state).includes(seat)) break
      const thought = play.thought(state, seat, noticed.memory, false)
      const isTurn = waiting.length === 1 || state.phase === 'playing'
      const { actions, memory } = play.moves(state, seat, noticed.memory, (luck = (luck * 48271) % 2147483647))
      memories.set(seat, memory)
      if (seat === 0) time[isTurn ? 'turns' : 'choices']++
      else if (mine.includes(seat) && isTurn) {
        time.watched++
        time.thinking += thought && !thought.isQuick ? thought.time(0.5) : 0
      }
      for (const action of actions) {
        const outcome = play.apply(state, action)
        if (!outcome.ok) break
        state = outcome.state
      }
      // One at a time: a move can change who is waited for.
      break
    }
  }
  const played = toReport(tally, game, 0)
  if (!played?.end) throw new Error(`${kind} ${seed}: the game did not finish`)
  return { kind, played, ...time, rounds: played.rounds.length }
}

/** How many seconds everything takes a person. Guesses, and easy to change. */
export interface Pace {
  turn: number
  choice: number
  /** What is shown after each move. */
  shown: number
  /** Between rounds: the end of one, the head to head, dealing. */
  round: number
  /** From one game to the next. */
  game: number
}
export const secondsOf = ({ turns, choices, watched, thinking, rounds }: Timed, pace: Pace) =>
  turns * (pace.turn + pace.shown) + choices * pace.choice + watched * pace.shown + thinking / 1000 + rounds * pace.round + pace.game

const DAY = 86_400_000
export interface Earned { hours: number; tickets: number; bounties: number; profile: Profile; done: number; offered: number }
/** Somebody who plays for so many hours on every one of these days. `won`: which share of the games they win. */
export function playDays(pool: readonly Timed[], { days, hours, won, pace, from = 20_000 }: { days: number; hours: number; won: number; pace: Pace; from?: number }): Earned {
  let profile: Profile = newProfile(from * DAY, from)
  const sorts = [true, false].map((isWon) => pool.filter(({ played }) => played.end!.won === isWon))
  const at = [0, 0]
  let [count, wins, seconds, bounties, done, offered] = [0, 0, 0, 0, 0, 0]
  for (let day = from; day < from + days; day++) {
    offered += bountiesOf(day).length + (day === sundayOf(day) ? weekliesOf(day).length : 0)
    for (const end = (day - from + 1) * hours * 3600; seconds < end; ) {
      // Exactly the share that was asked for, and evenly spread.
      const which = wins < won * (count + 1) - 0.5 || won === 1 ? 0 : 1
      const game = sorts[which][at[which]++ % sorts[which].length]
      count++
      wins += Number(which === 0)
      seconds += secondsOf(game, pace)
      profile = asked(profile, { do: 'played', played: { ...game.played, day } }, { now: day * DAY, chance: () => 0, from: 'room' })[0]
    }
    const before = profile.tickets
    for (const [since, all] of [[day, bountiesOf(day)], [sundayOf(day), weekliesOf(day)]] as const) for (const bounty of all) {
      const [next, { no }] = asked(profile, { do: 'collect', bounty: bounty.id, day: since }, { now: day * DAY, chance: () => 0, from: 'room' })
      if (!no) done++
      profile = next
    }
    bounties += profile.tickets - before
  }
  return { hours: seconds / 3600, tickets: profile.earned, bounties, profile, done, offered }
}
