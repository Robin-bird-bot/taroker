import { parentPort } from 'node:worker_threads'
import type { ConstellationId } from '../constellations'
import type { OwnDeck } from '../decks'
import { THROWS } from '../bots/mind'
import { addStats, playSet, type Stats } from './match'
import type { Who } from './play'
import { ARCHETYPES, deciding, playUnder, playWith, position, type Came, type Item, type Under } from './trials'

/** One of several that play at the same time. It is told what to play, and sends back what it counted. */
export type Job = { id: number } & (
  /** Whole games between these, with the same cards once for every way to seat them. */
  | { who: Who[]; from: number; to: number; decks?: OwnDeck[] }
  /** One position, with and without each of these. */
  | { luck: number; seats: number; items: Item[]; against?: Item; isLast?: boolean }
  /** One position under each of these Constellations. */
  | { luck: number; seats: number; skies: ConstellationId[] }
)

function work(job: Job) {
  if ('who' in job) {
    const all: Record<string, Stats> = {}
    for (let luck = job.from; luck < job.to; luck++) for (const [name, stats] of Object.entries(playSet(job.who, luck * 7919 + 13, job.decks))) all[name] = addStats(all[name], stats)
    return { all }
  }
  const there = position(job.luck, job.seats)
  const before = 'items' in job && job.isLast ? deciding(there) : there
  const archetype = ARCHETYPES[Math.floor(job.luck / 3) % ARCHETYPES.length]
  if ('items' in job) {
    const base = playWith(before, job.luck, null, job.against)
    const bare = job.items.some((item) => item.startsWith('ritual')) ? playWith(before, job.luck, 'ritual none', job.against) : null
    return { archetype, base, bare, came: job.items.map((item): Came | null => playWith(before, job.luck, item, job.against)) }
  }
  const pair = job.seats === 2 ? ['hard tactical', 'easy tactical'] : undefined
  return { under: job.skies.map((sky): { even: Under; uneven: Under | null } => ({ even: playUnder(before, job.luck, sky), uneven: pair ? playUnder(before, job.luck, sky, pair) : null })) }
}

parentPort?.on('message', (job: Job) => {
  THROWS.on = true
  const began = performance.now()
  parentPort!.postMessage({ id: job.id, ...work(job), took: performance.now() - began })
})
