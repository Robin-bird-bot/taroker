import { parentPort } from 'node:worker_threads'
import { change } from './data'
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
}
let isChanged = false
parentPort?.on('message', ({ things, from, to, care, changes }: Job) => {
  if (!isChanged) changes.forEach(change)
  isChanged = true
  const tallies: Record<string, Tally> = {}
  for (let i = from; i < to; i++) {
    for (const sample of samplesFrom(i, things, care) as Sample[]) tallies[sample.name] = count(tallies[sample.name] ?? none(sample.round !== null), sample)
  }
  parentPort!.postMessage(tallies)
})
