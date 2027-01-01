// Builds the computer players of Taroker and lets several of them play at the same time.
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'vite'

export const root = join(import.meta.dirname, '../..')

/** Puts the code together and gives back the folder it is in. Each tool has a folder of its own, so that they can run side by side. */
export async function built(name = `${process.pid}`) {
  const out = join(tmpdir(), 'taroker-tools', name)
  mkdirSync(out, { recursive: true })
  const at = (file) => join(root, 'src/games/taroker/balance', file)
  await build({
    root, configFile: false, logLevel: 'error',
    build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { worker: at('worker.ts'), all: at('index.ts') }, output: { entryFileNames: '[name].mjs' } } },
  })
  return out
}

/** Several workers. `run` does all jobs and calls `done` after each. */
export function crew(out, cores) {
  const workers = Array.from({ length: cores }, () => new Worker(join(out, 'worker.mjs'), { resourceLimits: { maxOldGenerationSizeMb: 500 } }))
  return {
    /** `next` gives a job or null when there are no more. */
    run: (next, done) => Promise.all(workers.map((worker) => new Promise((resolve, reject) => {
      const go = () => {
        const job = next()
        if (job) return worker.postMessage(job)
        worker.off('message', got)
        worker.off('error', reject)
        resolve()
      }
      const got = (news) => { done(news); go() }
      worker.on('message', got)
      worker.on('error', reject)
      go()
    }))),
    end: () => Promise.all(workers.map((worker) => worker.terminate())),
  }
}
/** What was written behind the command: `--sets 200 --quick`. */
export function asked(usual) {
  const options = { ...usual }
  let last = null
  for (const word of process.argv.slice(2)) {
    if (word.startsWith('--')) { last = word.slice(2); options[last] = Array.isArray(usual[last]) ? [] : true }
    else if (Array.isArray(options[last])) options[last].push(word)
    else options[last] = word
  }
  return options
}
