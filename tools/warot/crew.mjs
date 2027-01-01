// Plays many games of Warot at once. Shared by everything that trains its computer players.
import { basename, join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'vite'

const root = join(import.meta.dirname, '../..')
export const cores = Number(process.env.CORES ?? 4)

/** Makes one file of the computer players in a copy of the project, to play against: the `from` of a character. */
export async function older(copy, file) {
  await build({ root: copy, configFile: false, publicDir: false, logLevel: 'error', build: { ssr: true, outDir: join(file, '..'), emptyOutDir: false, minify: false, rollupOptions: { input: { older: join(copy, 'src/games/warot/training/older.ts') }, output: { entryFileNames: basename(file) } } } })
}

/** Every run gets a folder of its own, so that the code can be changed while something else is still playing. */
export async function crew(name) {
  const out = join(root, 'node_modules/.cache', `warot-${name}-${process.pid}`)
  await build({ root, configFile: false, publicDir: false, logLevel: 'error', build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { worker: join(root, 'src/games/warot/training/worker.ts') }, output: { entryFileNames: '[name].mjs' } } } })
  const workers = Array.from({ length: cores }, () => new Worker(join(out, 'worker.mjs'), { resourceLimits: { maxOldGenerationSizeMb: 600 } }))
  /** Plays all of these, and tells `onResult` about each. */
  const playAll = (jobs, onResult, size = 4) =>
    new Promise((resolve, reject) => {
      let next = 0
      let open = 0
      const give = (worker) => {
        const some = jobs.slice(next, next + size).map((job, i) => ({ ...job, id: next + i }))
        next += some.length
        if (some.length === 0) return open === 0 && resolve()
        open++
        worker.postMessage(some)
      }
      for (const worker of workers) {
        worker.removeAllListeners('message')
        worker.removeAllListeners('error')
        worker.on('error', reject)
        worker.on('message', (results) => {
          open--
          for (const result of results) onResult(jobs[result.id], result)
          give(worker)
        })
        give(worker)
      }
    })
  return { playAll, stop: () => Promise.all(workers.map((worker) => worker.terminate())) }
}
/** How often, in per cent, and how far off that can be. */
export const share = (won, all) => ({ percent: (100 * won) / all, off: 196 * Math.sqrt(Math.max(0.0001, (won / all) * (1 - won / all)) / all) })
export const say = ({ percent, off }) => `${percent.toFixed(1)}% ±${off.toFixed(1)}`
