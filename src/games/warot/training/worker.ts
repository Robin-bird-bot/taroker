import { parentPort } from 'node:worker_threads'
import { adviceOf, type Tried } from './advice'
import { holdingsOf, type Holding } from './holdings'
import { OLDER, play, type Character, type Result } from './play'
import { positionsOf } from './positions'
import { countReadings, type Counts } from './reading'

/** One of several that play at the same time. */
export interface Job {
  id: number
  seed: number
  all: Character[]
  isPlain?: boolean
  /** Only for what lies where, or for positions and what became of them. */
  reads?: boolean
  positions?: boolean
  /** Or for what both own at the beginning of each round. */
  holdings?: boolean
  /** Or for what becomes of following a piece of advice. */
  advice?: boolean
}
parentPort?.on('message', async (jobs: Job[]) => {
  for (const { from } of jobs.flatMap(({ all }) => all)) if (from) OLDER[from] ??= await import(/* @vite-ignore */ from)
  const answer = ({ id, seed, all, isPlain = false, reads, positions, holdings, advice }: Job): { id: number } & (Result | { counts: Counts } | { rows: number[][] } | { owned: Holding[] } | { tried: Tried[] }) => {
    if (advice) return { id, tried: adviceOf(seed, all) }
    if (holdings) return { id, owned: holdingsOf(seed, all) }
    if (positions) return { id, rows: positionsOf(seed, all, isPlain) }
    if (!reads) return { id, ...play(seed, all, isPlain) }
    const counts: Counts = {}
    countReadings(seed, all, isPlain, counts)
    return { id, counts }
  }
  parentPort!.postMessage(jobs.map(answer))
})
