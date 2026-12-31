import { useSyncExternalStore } from 'react'
import { anyCharacter, type Person } from '../../engine/people'
import { MOST_ALONE } from '../../games/warot/tournament'
import { anyOpponent, myPeople, read, write } from '../table/people'

/*
 * The computer players at the table for a new game of Warot on this device. They are somebody new each time the table is
 * opened. How many there are is remembered.
 */

export const MOST_OPPONENTS = MOST_ALONE - 1
const KEY = 'taroker.opponents'
const howMany = () => Math.min(MOST_OPPONENTS, Math.max(1, Math.floor(Number(read(KEY))) || 1))

let here: Person[] = []
const listeners = new Set<() => void>()
function set(next: Person[]) {
  here = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const opponents = () => here
export const useOpponents = () => useSyncExternalStore(subscribe, opponents, opponents)

const withOneMore = (those: Person[]) => [...those, anyOpponent([myPeople()[0], ...those])]

/** As many as last time, and all of them new. */
export function newOpponents() {
  let next: Person[] = []
  for (let i = howMany(); i > 0; i--) next = withOneMore(next)
  set(next)
}
/** Says who has come. */
export function addOpponent(): Person | null {
  if (here.length >= MOST_OPPONENTS) return null
  set(withOneMore(here))
  write(KEY, here.length)
  return here.at(-1)!
}
/** The last one stays. */
export function removeOpponent(at: number) {
  if (here.length < 2) return
  set(here.toSpliced(at, 1))
  write(KEY, here.length)
}
/** You may have become somebody else in the meantime. Whoever has your character or your colour now gets another one, and the others stay. */
export function keepOpponents() {
  if (here.length === 0) return newOpponents()
  const [you] = myPeople()
  set(
    here.map((person, i) => {
      const others = [you, ...here.toSpliced(i, 1)]
      const character = person.character === you.character ? anyCharacter(Math.random(), others.map((each) => each.character)) : person.character
      return { ...person, character, color: person.color === you.color ? anyOpponent(others).color : person.color }
    }),
  )
}
