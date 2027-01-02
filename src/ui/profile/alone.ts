import { useSyncExternalStore } from 'react'
import type { Game } from '../../data'
import type { Played, Who } from '../../profile/played'
import type { Answer } from '../../profile/profile'
import { NO_TALLY, tallied, toReport, type Tally } from '../../profile/tally'
import { today } from './day'
import { own } from './here'
import { setGoing, tellServer } from './store'

/*
 * Games somebody plays alone on this device. Each is counted while it goes on, and reported once: when it is over, or when
 * another one takes its place. What is counted stays on the device as long as the game does.
 */

/** Where a game is kept, see `saves.ts`. */
type Slot = Game | 'tournament'
const SLOTS: readonly Slot[] = ['taroker', 'warot', 'tournament']
const gameOf = (slot: Slot): Game => (slot === 'taroker' ? 'taroker' : 'warot')
/** With the day on which the rounds that were not reported yet were played. */
type Count = Tally & { day: number }

const KEY = own('taroker.tally')
function load(): Partial<Record<Slot, Count>> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Slot, Count>>
    return Object.fromEntries(Object.entries(saved).filter(([slot, count]) => SLOTS.includes(slot as Slot) && Array.isArray(count?.rounds) && Array.isArray(count.keys)))
  } catch {
    return {}
  }
}
let counts = load()
function keep(slot: Slot, count: Count | null) {
  const { [slot]: _, ...others } = counts
  counts = count ? { ...others, [slot]: count } : others
  try {
    localStorage.setItem(KEY, JSON.stringify(counts))
  } catch {
    // Not saved. It still counts until the page is closed.
  }
  show()
}
/** The rounds so far are seen in the stats and on the board at once. */
const show = () =>
  setGoing(
    SLOTS.flatMap((slot): Played[] => {
      const count = counts[slot]
      return (count && [toReport(count, gameOf(slot), count.day, true)].filter((each) => each !== null)) ?? []
    }),
  )

/** What was earned with the last game in each place. */
let earned: Partial<Record<Slot, Answer>> = {}
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
function earn(slot: Slot, answer: Answer | undefined) {
  if (earned[slot] === answer) return
  earned = { ...earned, [slot]: answer }
  listeners.forEach((listener) => listener())
}
export const useEarnedAlone = (slot: Slot): Answer | null => useSyncExternalStore(subscribe, () => earned[slot] ?? null, () => null)

/** Another game begins here, or there is none any more. The rounds of the last one still count, if it was never finished. */
export function startCount(slot: Slot) {
  const count = counts[slot]
  earn(slot, undefined)
  if (!count) return
  const rest = toReport(count, gameOf(slot), count.day, true)
  keep(slot, null)
  if (rest) tellServer({ do: 'played', played: rest })
}
/** The rounds of a game that still goes on are told at once, because something is asked for that depends on them. */
export function tellRounds() {
  for (const slot of SLOTS) {
    const count = counts[slot]
    const so = count && toReport(count, gameOf(slot), count.day, true)
    if (!so) continue
    keep(slot, { ...count, sent: count.rounds.length })
    tellServer({ do: 'played', played: so })
  }
}
/** Looks at the game after every change. */
export function countAlone(slot: Slot, state: unknown, you: number, who: Who) {
  let count: Count = counts[slot] ?? { ...NO_TALLY, day: today() }
  // What was played before midnight belongs to the day before.
  if (count.day !== today()) {
    const before = toReport(count, gameOf(slot), count.day, true)
    count = { ...count, sent: count.rounds.length, day: today() }
    keep(slot, count)
    if (before) tellServer({ do: 'played', played: before })
  }
  const next = tallied(count, state, you, who)
  if (next === count) return
  if (!next.end) return keep(slot, { ...next, day: count.day })
  // It is over. What is left of the count remembers that, as long as its table is there.
  const played = toReport(next, gameOf(slot), count.day)!
  keep(slot, { ...next, sent: next.rounds.length, day: count.day })
  earn(slot, tellServer({ do: 'played', played }))
}
show()
