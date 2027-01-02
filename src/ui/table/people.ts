import { useSyncExternalStore } from 'react'
import { BOT_CHARACTERS, type Game } from '../../data'
import { castBots, markDoubles, newBot, NOBODY } from '../../engine/cast'
import { dressed } from '../../profile/colors'
import type { Worn } from '../../profile/profile'
import { dyeOf } from '../feel/dyes/dyes'
import { onProfile, profile } from '../profile/store'
import { chosenBots, onBots } from './bots'
import { COLORS } from './colors'
import { read, write } from './kept'
import { COLOR_NAMES, COMPUTER_COLORS, computerPlayer, freeColor, nameOf, NEWCOMER, readPerson, REAPER, withColor, type Person } from '../../engine/people'

/*
 * The people at the table, by seat. On this device alone that is you and the computer players. In a room it is whoever
 * sits there. Colours, names and portraits on the table all come from here.
 */

export { COLORS }

export type BrainWords = readonly [level: string, archetype: string]
/** Somebody at a table in a room. */
export interface Guest extends Person {
  /** Their connection is gone, or it was gone so long that the computer plays on for them. */
  away: 'lost' | 'played' | null
  isComputer?: boolean
  /** Which look each of their cards wears. */
  worn?: Worn
  /** What kind of computer player it is, in words: "Hard", "Defensive". Only shown once the game is over, and a room does not tell it before. */
  brain?: BrainWords
}
/** You, or one of Taroker's computer players. `isChosen`: you picked this character. Everyone else is somebody new in every game. */
export interface Local extends Person {
  isChosen: boolean
}

const KEY = 'taroker.people'
const KEY_SEATED = 'taroker.seated'
const parse = (saved: string | null): unknown => {
  try {
    return JSON.parse(saved ?? 'null')
  } catch {
    // Damaged. Everyone is as normal.
    return null
  }
}

/** The computer players of Taroker's settings each have a character of their difficulty. With `isNew`, all those nobody has chosen one for are somebody else. */
function cast(people: Local[], isNew = false): Local[] {
  const levels = chosenBots('taroker', people.length - 1)
  const those = castBots(
    people.map((person, i) => (i === 0 ? { person } : { person: isNew && !person.isChosen ? { ...person, character: NOBODY } : person, level: levels[i - 1].level, isChosen: person.isChosen })),
    BOT_CHARACTERS,
    Math.random,
  )
  // Whoever had to become somebody else is not the one that was chosen any more.
  return those.map((person, i) => ({ ...person, isChosen: people[i].isChosen && person.character === people[i].character }))
}
const standard = (): Local[] => [NEWCOMER, ...COMPUTER_COLORS.map((color) => computerPlayer(0, color))].map((person, i) => ({ ...person, isChosen: i === 0 }))
/** Computer players make room for your colour. */
function settle<Someone extends Person>(people: Someone[]): Someone[] {
  const taken: number[] = []
  return people.map((person) => {
    const color = freeColor(person.color, taken)
    taken.push(color)
    return color === person.color ? person : { ...person, color }
  })
}

/** Reads who was chosen: you first. */
export function parsePeople(saved: string | null): Local[] {
  const from = parse(saved)
  const people = standard().map((person, i): Local => {
    const each = Array.isArray(from) ? from[i] : null
    const was = readPerson(each, person)
    if (i === 0) return { ...was, isChosen: true }
    // Before phase 10b the computer players had names of their own, and nobody had asked for their characters.
    const known = (each as Partial<Local> | null)?.isChosen
    return typeof known === 'boolean' ? { ...was, isBot: true, isChosen: known } : person
  })
  return settle(cast(people, true))
}

let mine = parsePeople(read(KEY))
/** The same, and you with the special colour of your name. It is kept in the profile, never here. */
const wearing = (): Local[] => [dressed(mine[0], profile()), ...mine.slice(1)]
let shown = wearing()
let guests: Guest[] | null = null
/** In a tournament the table only knows the two who play each other: these seats, as its players 0 and 1. */
let pair: readonly [number, number] | null = null
let facing: Guest[] | null = null
/** Your seat in the room. Alone you have the first one. */
let seatOfMine = 0
const listeners = new Set<() => void>()
const tell = () => {
  shown = wearing()
  alone = atHome()
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const onPeople = subscribe
/** You, and then the computer players for the next game of Taroker. */
export const myPeople = () => shown
export const useMyPeople = () => useSyncExternalStore(subscribe, myPeople, myPeople)
function setMine(next: Local[]) {
  mine = next
  write(KEY, mine)
  tell()
}
export function changePerson(index: number, { color, ...change }: Partial<Person>) {
  let next = mine.map((person, i) => (i === index ? { ...person, ...change, isChosen: person.isChosen || change.character !== undefined } : person))
  if (color !== undefined) next = withColor(next, index, color)
  setMine(cast(next))
}
/** Somebody new sits on every seat you have not chosen a character for. */
export const rollComputers = () => setMine(cast(mine, true))
/** All computer players are random again, and called after their Tarot. You stay who you are. */
export const resetComputers = () => setMine(settle(cast([mine[0], ...standard().slice(1)], true)))
onBots(() => setMine(cast(mine)))

// ---------- A game on this device ----------

/** The computer players of the game that is going on, which stay the same until it is over. */
const seated: Partial<Record<Game, Person[]>> = (() => {
  const from = parse(read(KEY_SEATED)) as Partial<Record<Game, unknown>> | null
  const those = (game: Game) => {
    const people = from?.[game]
    return Array.isArray(people) && people.length > 0 ? people.map((each): Person => ({ ...readPerson(each), isBot: true })) : undefined
  }
  return { taroker: those('taroker'), warot: those('warot') }
})()
let game: Game = 'taroker'
function seat(which: Game, people: Person[]) {
  seated[which] = people
  write(KEY_SEATED, seated)
}
/** Somebody new to play against, with a character of this difficulty and a colour that none of these have. */
export function anyOpponent(taken: readonly Person[], level: string): Person {
  const colors = COLOR_NAMES.map((_, color) => color).filter((color) => !taken.some((each) => each.color === color))
  return newBot(taken.map((person) => ({ person })), level, colors[Math.floor(Math.random() * colors.length)], BOT_CHARACTERS, Math.random)
}
/** Who plays against you in a new game: in Taroker so many of the computer players of the setup, in Warot those at the table, or one who is new. */
export function seatComputers(which: Game, those?: Person[] | number) {
  game = which
  if (which === 'taroker') seat(which, mine.slice(1, typeof those === 'number' ? 1 + those : undefined).map(({ isChosen, ...person }) => person))
  else seat(which, typeof those === 'object' ? those : [anyOpponent([mine[0], ...(seated.warot ?? []).slice(0, 1)], chosenBots('warot', 1)[0].level)])
  tell()
}
/** This game is on the table now. */
export function sitAlone(which: Game) {
  game = which
  if (!seated[which]) seatComputers(which)
  alone = atHome()
}
/** What the computer players of the games on this device are like. The games keep it, beside what those remember. */
const brainsHere: Partial<Record<Game, BrainWords[]>> = {}
export function setBrains(which: Game, brains: BrainWords[]) {
  brainsHere[which] = brains
  tell()
}
const atHome = (): (Person & { brain?: BrainWords })[] => markDoubles(settle([shown[0], ...(seated[game] ?? mine.slice(1)).map((person, i) => ({ ...person, brain: brainsHere[game]?.[i] }))]))
let alone = atHome()
onProfile(() => {
  if (JSON.stringify(wearing()[0]) !== JSON.stringify(shown[0])) tell()
})
/** You and the computer players of the game on this device, as guests at a table. */
export const guestsHere = (): Guest[] => alone.map((person, i) => ({ ...person, away: null, isComputer: i > 0 }))

/** In a tournament, on the seat behind everybody else's. */
export const THE_REAPER: Guest = { ...REAPER, away: null, isComputer: true }
/** The people of a room sit down at the table, by seat. Null: they have left, and it is this device's own again. With `two`, only those are at your table. */
export function sitDown(people: Guest[] | null, you = 0, two: readonly [number, number] | null = null) {
  if (you === seatOfMine && JSON.stringify([people, two]) === JSON.stringify([guests, pair])) return
  guests = people
  seatOfMine = you
  pair = two
  facing = people && two && two.map((seat) => people[seat] ?? THE_REAPER)
  tell()
}
type Someone = Person & Partial<Pick<Guest, 'away' | 'brain' | 'worn'>>
const everyone = (): Someone[] => guests ?? alone
/** Everybody in the room, also those who play each other at another table. */
export const useEveryone = () => useSyncExternalStore(subscribe, everyone, everyone)
const atTable = () => facing ?? everyone()
export const useAtTable = () => useSyncExternalStore(subscribe, atTable, atTable)

/** The side of the table that is seen from here. Whoever only watches sees it from the first player's. */
export const mySeat = () => Math.max(0, pair ? pair.indexOf(seatOfMine) : seatOfMine)
/** Whether this is your own seat. Who only watches has none. */
export const isMine = (seat: number) => (guests ? (pair ? pair[seat] : seat) === seatOfMine : seat === 0)
export const personAt = (seat: number): Person => atTable()[seat] ?? NEWCOMER
/** Whether the computer plays there, also for somebody who has been gone for too long. */
export const isComputerAt = (seat: number): boolean => (guests ? (facing ?? guests)[seat]?.isComputer === true || awayAt(seat) === 'played' : seat !== 0)
export const awayAt = (seat: number): Guest['away'] => atTable()[seat]?.away ?? null
export const colorOf = (seat: number) => COLORS[personAt(seat).color]
/** The special colour of their name, if they have one. */
export const dyeAt = (seat: number) => dyeOf(personAt(seat))

/** What a player sees, with everyone's name as they read it: their own is "You". To whoever only watches, nobody is. */
export const withNames = <View extends { you: number; watching?: true; players: { name: string }[] }>(view: View): View => ({
  ...view,
  players: view.players.map((player, seat) => ({ ...player, name: seat === view.you && !view.watching ? 'You' : nameOf(personAt(seat)) })),
})
