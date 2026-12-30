import { useSyncExternalStore } from 'react'
import { COMPUTERS, nameOf, NEWCOMER, readPerson, withColor, type Person } from '../../engine/people'

/*
 * The people at the table, by seat. On this device alone that is you and the computer players, as you chose them. In a
 * room it is whoever sits there. Colours, names and portraits on the table all come from here.
 */

/** For names, frames and hands, in the order of `COLOR_NAMES`. */
export const COLORS = ['#5b9bff', '#ff5648', '#f2b632', '#63c83e', '#a583ff', '#cfcfd8']

/** Somebody at a table in a room. */
export interface Guest extends Person {
  /** Their connection is gone, or it was gone so long that the computer plays on for them. */
  away: 'lost' | 'played' | null
}

const KEY = 'taroker.people'

/** Reads who was chosen: you first. Colours that two of them share are as they were at the start. */
export function parsePeople(saved: string | null): Person[] {
  const standard = [NEWCOMER, ...COMPUTERS]
  let from: unknown = null
  try {
    from = JSON.parse(saved ?? 'null')
  } catch {
    // Damaged. Everyone is as normal.
  }
  const people = standard.map((person, i) => ({ ...readPerson(Array.isArray(from) ? from[i] : null, person), ...(i > 0 && { name: person.name }) }))
  return new Set(people.map(({ color }) => color)).size === people.length ? people : people.map((person, i) => ({ ...person, color: standard[i].color }))
}
function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let mine = parsePeople(read())
let guests: Guest[] | null = null
/** Your seat in the room. Alone you have the first one. */
let seatOfMine = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** You, and then the computer players of this device. */
export const myPeople = () => mine
export const useMyPeople = () => useSyncExternalStore(subscribe, myPeople, myPeople)
export function changePerson(index: number, change: Partial<Person>) {
  const { color, ...others } = change
  mine = mine.map((person, i) => (i === index ? { ...person, ...others } : person))
  if (color !== undefined) mine = withColor(mine, index, color)
  try {
    localStorage.setItem(KEY, JSON.stringify(mine))
  } catch {
    // Not saved. It still counts until the page is closed.
  }
  tell()
}

/** The people of a room sit down at the table, by seat. Null: they have left, and it is this device's own again. */
export function sitDown(people: Guest[] | null, you = 0) {
  if (you === seatOfMine && JSON.stringify(people) === JSON.stringify(guests)) return
  guests = people
  seatOfMine = you
  tell()
}
const atTable = (): (Person & { away?: Guest['away'] })[] => guests ?? mine
export const useAtTable = () => useSyncExternalStore(subscribe, atTable, atTable)

export const mySeat = () => seatOfMine
export const personAt = (seat: number): Person => atTable()[seat] ?? NEWCOMER
export const awayAt = (seat: number): Guest['away'] => atTable()[seat]?.away ?? null
export const colorOf = (seat: number) => COLORS[personAt(seat).color]

/** What a player sees, with everyone's name as they read it: their own is "You". */
export const withNames = <View extends { you: number; players: { name: string }[] }>(view: View): View => ({
  ...view,
  players: view.players.map((player, seat) => ({ ...player, name: seat === view.you ? 'You' : nameOf(personAt(seat)) })),
})
