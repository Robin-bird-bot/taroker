// The balance test of Warot: npm run balance
// Without anything behind it, it measures everything until the numbers are exact enough, which takes some hours.
//   npm run balance -- --quick                                  everything, roughly
//   npm run balance -- --only "spell mindcontrol" "item icy"     only these
//   npm run balance -- --against "tarot temperance"              everything there is against this one, to find what stops it
//   npm run balance -- --change "spell mindcontrol cost ww" --only "spell mindcontrol"     with other numbers
// It never changes a rule or a number of the game. Results go to docs/balance/.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'vite'

const root = join(import.meta.dirname, '../..')
const out = join(root, 'node_modules/.cache/balance')
const options = { only: [], change: [], care: ['3'], cores: [String(Math.max(1, availableParallelism() - 1))], most: ['12000'], name: [], group: [], against: [] }
const switches = new Set()
let last = null
for (const word of process.argv.slice(2)) {
  if (!word.startsWith('--')) { options[last].push(word); continue }
  last = word.slice(2)
  if (last in options) options[last] = []
  else switches.add(last)
}

await build({
  root, configFile: false, logLevel: 'error',
  build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { worker: join(root, 'src/games/warot/balance/worker.ts'), all: join(root, 'src/games/warot/balance/index.ts') }, output: { entryFileNames: '[name].mjs' } } },
})
const { addUp, counters, everyThing, theRest, pairs, none, resultOf, isExact, nameOf, tablesOf } = await import(join(out, 'all.mjs'))

let things = switches.has('rest') ? theRest() : switches.has('pairs') ? pairs() : everyThing()
if (options.only.length > 0) things = [...everyThing(), ...theRest(), ...pairs()].filter((thing) => options.only.some((name) => nameOf(thing) === name || nameOf(thing).startsWith(`${name} `)))
if (options.against.length > 0) {
  const all = [...everyThing(), ...theRest()]
  things = all.filter((thing) => options.against.includes(nameOf(thing))).flatMap((strong) => counters(strong, options.only.length > 0 ? things : all))
}
if (options.group.length > 0) things = things.filter((thing) => options.group.includes((thing.against ?? thing).kind))
const times = switches.has('quick') ? 2.5 : 1
const [care, cores, most] = [Number(options.care[0]), Number(options.cores[0]), Number(options.most[0])]
/** So many situations in one go. Small, so that no core waits long for the others. */
const PIECE = 12

const tallies = new Map()
const results = () => things.flatMap((thing) => (tallies.has(nameOf(thing)) ? [resultOf(nameOf(thing), tallies.get(nameOf(thing)))] : []))
const isDone = (thing) => { const tally = tallies.get(nameOf(thing)); return tally && tally.n >= 200 && isExact(resultOf(nameOf(thing), tally), times) }
const name = options.name[0] ?? 'latest'
const folder = join(root, 'docs/balance/results')
mkdirSync(folder, { recursive: true })
const file = join(folder, `${name}.json`)
const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
const save = (isOver) => writeFileSync(file, JSON.stringify({ on: new Date().toISOString().slice(0, 10), care, changes: options.change, isOver, results: results().map(rounded) }, null, 1) + '\n')
const rounded = (value) => JSON.parse(JSON.stringify(value, (_, one) => (typeof one === 'number' ? Math.round(one * 100) / 100 : one)))

const began = Date.now()
let next = 0
let told = 0
await Promise.all(Array.from({ length: cores }, () => new Promise((resolve, reject) => {
  const worker = new Worker(join(out, 'worker.mjs'), { resourceLimits: { maxOldGenerationSizeMb: 500 } })
  const go = () => {
    const left = things.filter((thing) => !isDone(thing))
    if (left.length === 0 || next >= most) return worker.terminate().then(resolve)
    worker.postMessage({ things: left, from: next, to: (next += PIECE), care, changes: options.change })
  }
  worker.on('message', (news) => {
    for (const [key, tally] of Object.entries(news)) tallies.set(key, addUp(tallies.get(key) ?? none(tally.round !== null), tally))
    if (Date.now() - told > 60_000) {
      told = Date.now()
      console.log(`${Math.round((Date.now() - began) / 60_000)} min: ${next} situations, ${things.filter(isDone).length} of ${things.length} things are exact enough`)
      save(false)
    }
    go()
  })
  worker.on('error', reject)
  go()
})))
save(true)
console.log(tablesOf(results(), before?.results ?? []))
console.log(`It took ${Math.round((Date.now() - began) / 1000)} seconds.`)
