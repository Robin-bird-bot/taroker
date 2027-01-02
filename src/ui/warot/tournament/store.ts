import { useSyncExternalStore } from 'react'
import { MASTER } from '../../../engine/brains'
import { nameOf, type Person } from '../../../engine/people'
import type { Seat } from '../../../engine/turns'
import { withDecks } from '../../../games/warot/decks'
import { createTournament, tournament, watchedBy, type TournamentAction, type TournamentState, type TournamentView } from '../../../games/warot/tournament'
import { newMemory, type Memory } from '../../../games/warot/tournamentBots'
import { ONLINE, play, type OnlineGame } from '../../../online/games'
import { began, keptMove, moved, type History } from '../../../online/history'
import { momentIn } from '../../../online/reports'
import { lasting } from '../../feel/run'
import { forWarot } from '../../../profile/brings'
import { countAlone, startCount } from '../../profile/alone'
import { decksAlone } from '../../profile/store'
import { clearSave, readSave, writeSave } from '../../saves'
import { thinkAhead, thoughtUp } from '../../table/ahead'
import { settleBots, wordsFor } from '../../table/bots'
import { guestsHere, seatComputers, setBrains, sitAlone, sitDown } from '../../table/people'
import { feel } from '../../table/reacting'
import type { Rest } from '../Playing'
import { chosen } from '../setup/chosen'
import { leaveGame, newGame, YOU } from '../store'

/*
 * A tournament on this device alone: you against computer players, and the Reaper when there is an odd number of you. How
 * they think is the same as at a table with others. Here is only when they may: whoever is on your screen waits until
 * everything has been shown, and while something covers it. The others play on meanwhile.
 */

const rules: OnlineGame<TournamentState, Memory> = ONLINE.warot

/** What is kept on the device. Raise the version when any of it changes shape. */
interface Saved {
  state: TournamentState
  /** What the computer players remember, by seat, and the Reaper behind them. Never in the game, so no view can leak it. */
  memories: Memory[]
  /** How you keep your hand in this round, as card keys. Only how it is shown. */
  hand: { round: number; order: string[] }
  /** How it came to where it is, for a report. Tournaments from before there were reports begin with where they were then. */
  history?: History
}
const SAVE_VERSION = 1

export interface AloneTournament extends Saved {
  /** Another one gets another number. */
  id: number
  /** The round you look into while you wait. */
  watched: number | null
  view: TournamentView
  history: History
}

const saved = readSave<Saved>('tournament', SAVE_VERSION, ({ state, memories, hand }) => {
  tournament.viewFor(state, YOU)
  everyone(state).forEach((seat) => rules.notice(state, seat, memories[seat]))
  if (!Array.isArray(hand.order)) throw new Error('No order')
})
let table: AloneTournament | null = saved && { ...saved, id: 0, history: saved.history ?? began(saved.state), watched: null, view: tournament.viewFor(saved.state, YOU) }
/** What everybody was like is shown when it is over. Your own place and the Reaper's are left out. */
const reveal = (memories: Memory[]) => setBrains('warot', memories.slice(1, -1).map(({ duel }) => wordsFor('warot', duel.brain ?? MASTER)))
let games = 0
/** Whether it is on the screen. Nobody moves while it is not. */
let isOpen = false
let screen: Rest = { isBusy: true, isCovered: false }

/** All the computer players, and the Reaper while he is there. */
function everyone(state: TournamentState): Seat[] {
  return [...state.entrants.keys(), ...rules.extras(state)].filter((seat) => seat !== YOU)
}

if (table) reveal(table.memories)

const listeners = new Set<() => void>()
function tell() {
  // Everyone at the table, and which two of them are on it.
  if (isOpen) sitDown(table && guestsHere(), YOU, table?.view.seats)
  listeners.forEach((listener) => listener())
}
function set(next: Omit<AloneTournament, 'view'> | null) {
  table = next && { ...next, view: tournament.viewFor(next.state, YOU, next.watched) }
  if (!table || table.state.phase === 'over') clearSave('tournament')
  else writeSave('tournament', SAVE_VERSION, { state: table.state, memories: table.memories, hand: table.hand, history: table.history } satisfies Saved)
  if (table) countAlone('tournament', table.state, YOU, (seat) => table?.memories[seat]?.duel.brain ?? MASTER)
  else startCount('tournament')
  tell()
  think()
}

// ---------- The computer players ----------

const isMine = (state: TournamentState, seat: Seat) => rules.together(state, seat).includes(YOU)
const isWatched = ({ state, watched }: AloneTournament, seat: Seat) => watchedBy(state, YOU, watched)?.seats.includes(seat) === true
/** How long they take in a round that nobody sees. */
const UNSEEN = 250

/** They take in how things stand now. What takes no time is done at once: a pause would tell you that something was asked. */
function settle({ state, memories, history, ...rest }: AloneTournament): AloneTournament {
  for (;;) {
    for (const seat of everyone(state)) memories = memories.with(seat, rules.notice(state, seat, memories[seat]).memory)
    const now = { ...rest, state, memories, history }
    const quick = tournament.waitingFor(state).find((seat) => seat !== YOU && !isWatched(now, seat) && rules.thought(state, seat, memories[seat], !isMine(state, seat))?.isQuick)
    if (quick === undefined) return now
    const done = play(rules, state, quick, memories[quick], 0)
    ;({ state } = done)
    history = moved(history, done.actions)
    memories = memories.with(quick, done.memory)
  }
}
/** Whoever you can see may say something about what has just happened. */
function talk(before: TournamentState) {
  if (!table) return
  const now = table
  feel('warot', before, now.state, now.state.entrants.map((_, seat) => (seat !== YOU && (isMine(now.state, seat) || isWatched(now, seat)) ? now.memories[seat]?.duel.brain : null)))
}
/** One move of a computer player. If you cannot see any of it, it goes straight on. */
function move(seat: Seat) {
  timers.delete(seat)
  while (table && tournament.waitingFor(table.state).includes(seat)) {
    const { state, memories } = table
    const before = JSON.stringify(table.view)
    const isSeen = isMine(state, seat) || isWatched(table, seat)
    const done = play(rules, state, seat, memories[seat], 0, thoughtUp('many', 'warot', state, seat, memories[seat]))
    const linesIn = (one: TournamentState) => rules.viewFor(one, seat, null).log.length
    const history = moved(table.history, done.actions, isSeen ? { seat, memory: memories[seat], from: linesIn(state), to: linesIn(done.state) } : undefined)
    set(settle({ ...table, history, state: done.state, memories: memories.with(seat, done.memory) }))
    talk(state)
    if (!isSeen || JSON.stringify(table.view) !== before) return
  }
}

const timers = new Map<Seat, { about: string; timer: ReturnType<typeof setTimeout> }>()
function stop(seat: Seat) {
  clearTimeout(timers.get(seat)?.timer)
  timers.delete(seat)
}
/** Everybody who has something to do begins to think about it, and goes on with it as long as it stays the same. */
function think() {
  for (const seat of new Set([...timers.keys(), ...(table ? everyone(table.state) : [])])) {
    const wanted = isOpen && table ? thoughtOf(table, seat) : null
    if (timers.get(seat)?.about === wanted?.about) continue
    stop(seat)
    if (!wanted) continue
    thinkAhead('many', 'warot', table!.state, seat, table!.memories[seat])
    timers.set(seat, { about: wanted.about, timer: setTimeout(() => move(seat), lasting(wanted.time())) })
  }
}
function thoughtOf(now: AloneTournament, seat: Seat): { about: string; time(): number } | null {
  const { state } = now
  if (!tournament.waitingFor(state).includes(seat)) return null
  const isAlone = !isMine(state, seat)
  const isSeen = !isAlone || isWatched(now, seat)
  if (isSeen && (screen.isBusy || screen.isCovered)) return null
  const thought = rules.thought(state, seat, now.memories[seat], isAlone)
  return thought && { about: `${isSeen} ${thought.about}`, time: () => (isSeen ? thought.time(Math.random()) : Math.min(UNSEEN, thought.time(0))) }
}

// ---------- What the table does ----------

/** Starts a new game of Warot against these: a game for two, or a tournament. The one before it is over. */
export function beginAgainst(opponents: Person[], seed = Math.floor(Math.random() * 2 ** 32), isDecks = false) {
  if (opponents.length < 2) {
    set(null)
    return newGame(seed, opponents, isDecks)
  }
  leaveGame()
  seatComputers('warot', opponents)
  const brains = settleBots('warot', opponents.length, seed)
  const decks = isDecks ? decksAlone('warot', brains).map(forWarot) : undefined
  const state = createTournament(guestsHere().map(nameOf), seed, decks ? withDecks(chosen()) : chosen(), decks)
  const memories = Array.from({ length: state.entrants.length + 1 }, (_, seat) => newMemory((seed ^ 0x5eed) + seat, brains[seat - 1] ?? MASTER))
  reveal(memories)
  startCount('tournament')
  set(settle({ state, memories, history: began(state), hand: { round: 0, order: [] }, id: ++games, watched: null, view: tournament.viewFor(state, YOU) }))
}
/** It is on the screen now. */
export function openTournament() {
  if (isOpen) return
  isOpen = true
  screen = { isBusy: true, isCovered: false }
  sitAlone('warot')
  tell()
  think()
}
export function closeTournament() {
  if (!isOpen) return
  isOpen = false
  sitDown(null)
  think()
}
/** What is going on at the table. The computer players at it wait for that. */
export function report(now: Rest) {
  screen = now
  think()
}
/** Every move goes through the rules. A refused one changes nothing. */
export function act(action: { type: string }): boolean {
  if (!table) return false
  const move = { ...action, seat: YOU }
  const result = tournament.applyAction(table.state, move as TournamentAction)
  if (!result.ok) return false
  const before = table.state
  set(settle({ ...table, state: result.state, history: moved(table.history, [move]) }))
  talk(before)
  return true
}
export function lookInto(round: number | null) {
  if (table) set(settle({ ...table, watched: round }))
}
export function arrangeHand(order: string[]) {
  if (table) set({ ...table, hand: { round: table.state.round, order } })
}

/** For a report: what the computer players did last, the newest first, and how everything stands. `move`: which of these it is about. */
export const lastMoves = () => (table?.history.lately ?? []).map(keptMove).reverse()
export const momentNow = (move: number | null) => table && momentIn('warot', table.state, table.history, YOU, table.watched, table.history.lately.find(({ id }) => id === move) ?? null)
export const isTournamentOpen = () => isOpen

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useTournament = () => useSyncExternalStore(subscribe, () => table, () => table)
/** Whether there is one to go on with. */
export const useCanContinue = () => useSyncExternalStore(subscribe, isGoing, isGoing)
const isGoing = () => table !== null && table.state.phase !== 'over'
