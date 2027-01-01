import { parentPort } from 'node:worker_threads'
import { change } from './data'
import { addCounts, playEconomy, type Counts } from './economy'
import { STANDARD, type WarotSettings } from '../settings'
import { samplesFrom, type Sample } from './measure'
import { count, none, type Tally } from './tally'
import type { Counter, Pair, Thing } from './things'

/** One of several that play at the same time. It is told which things to try in which situations, and sends back what it counted. */
export interface Job {
  things: (Thing | Pair | Counter)[]
  from: number
  to: number
  care: number
  changes: string[]
  /** Or whole games with so many players, to count what is sold and used. */
  economy?: number
  /** With other settings than usual, like one gem more or less for the loser. */
  settings?: Partial<WarotSettings>
  /** Tarots and perks for one round only. */
  isShort?: boolean
}
let isChanged = false
parentPort?.on('message', ({ things, from, to, care, changes, economy, settings, isShort }: Job) => {
  if (!isChanged) changes.forEach(change)
  isChanged = true
  if (economy) {
    let counts: Counts = {}
    for (let i = from; i < to; i++) counts = addCounts(counts, playEconomy(economy, 60_000_001 + i * 7919 + economy, care, { ...STANDARD, ...settings }))
    return parentPort!.postMessage(counts)
  }
  const tallies: Record<string, Tally> = {}
  for (let i = from; i < to; i++) {
    for (const sample of samplesFrom(i, things, care, isShort) as Sample[]) tallies[sample.name] = count(tallies[sample.name] ?? none(sample.round !== null), sample)
  }
  parentPort!.postMessage(tallies)
})
