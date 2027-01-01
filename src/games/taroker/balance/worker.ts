import { parentPort } from 'node:worker_threads'
import { THROWS } from '../bots/mind'
import { addStats, playSet, type Stats } from './match'
import type { Who } from './play'

/** One of several that play at the same time. It is told who plays with which cards, and sends back what it counted. */
export interface Job {
  id: number
  who: Who[]
  from: number
  to: number
}
parentPort?.on('message', ({ id, who, from, to }: Job) => {
  THROWS.on = true
  const all: Record<string, Stats> = {}
  const began = performance.now()
  for (let luck = from; luck < to; luck++) for (const [name, stats] of Object.entries(playSet(who, luck * 7919 + 13))) all[name] = addStats(all[name], stats)
  parentPort!.postMessage({ id, all, took: performance.now() - began })
})
