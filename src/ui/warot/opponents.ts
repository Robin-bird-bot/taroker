import { useSyncExternalStore } from 'react'
import { BOT_CHARACTERS } from '../../data'
import { castBots, markDoubles } from '../../engine/cast'
import type { Person } from '../../engine/people'
import { MOST } from '../../games/warot/tournament'
import { chosenBots, forgetBot, onBots } from '../table/bots'
import { read, write } from '../table/kept'
import { anyOpponent, myPeople } from '../table/people'

/*
 * The computer players at the table for a new game of Warot on this device. They are somebody new each time the table is
 * opened. How many there are is remembered.
 */

export const MOST_OPPONENTS = MOST - 1
const KEY = 'taroker.opponents'
const howMany = () => Math.min(MOST_OPPONENTS, Math.max(1, Math.floor(Number(read(KEY))) || 1))

let here: Person[] = []
const listeners = new Set<() => void>()
/** Each has a character of its difficulty, which can have been changed meanwhile. */
function set(next: Person[]) {
  const levels = chosenBots('warot', next.length)
  const you = myPeople()[0]
  here = markDoubles([you, ...castBots([{ person: you }, ...next.map((person, i) => ({ person, level: levels[i].level }))], BOT_CHARACTERS, Math.random).slice(1)]).slice(1)
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const opponents = () => here
export const useOpponents = () => useSyncExternalStore(subscribe, opponents, opponents)

const withOneMore = (those: Person[]) => [...those, anyOpponent([myPeople()[0], ...those], chosenBots('warot', those.length + 1).at(-1)!.level)]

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
/** What was chosen for them goes too. The last one stays. */
export function removeOpponent(at: number) {
  if (here.length < 2) return
  here = here.toSpliced(at, 1)
  forgetBot('warot', at)
  write(KEY, here.length)
}
/** You may have become somebody else in the meantime. Whoever has your character or your colour now gets another one, and the others stay. */
export function keepOpponents() {
  if (here.length === 0) return newOpponents()
  const [you] = myPeople()
  set(here.map((person, i) => (person.color === you.color ? { ...person, color: anyOpponent([you, ...here.toSpliced(i, 1)], 'random').color } : person)))
}
onBots(() => here.length > 0 && set(here))
