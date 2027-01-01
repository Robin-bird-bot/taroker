// The balance test of Warot: npm run balance
// Without anything behind it, it measures everything until the numbers are exact enough, which takes some hours.
//   npm run balance -- --quick                                  everything, roughly
//   npm run balance -- --only "spell mindcontrol" "item icy"     only these
//   npm run balance -- --against "tarot temperance"              everything there is against this one, to find what stops it
//   npm run balance -- --rest --short                            all other Tarots and perks, for one round each instead of whole games
//   npm run balance -- --change "spell mindcontrol cost ww" --only "spell mindcontrol"     with other numbers
//   npm run balance -- --economy 400 100 50                      so many whole games for two, four and eight: what is sold, used and won
//   npm run balance -- --economy 400 --set gl=3                  the same with another setting, here three gems for the loser
// It never changes a rule or a number of the game. Results go to docs/balance/.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from 'vite'

const root = join(import.meta.dirname, '../..')
const out = join(root, 'node_modules/.cache/balance')
const options = { only: [], change: [], care: ['3'], cores: [String(Math.max(1, availableParallelism() - 1))], most: ['12000'], name: [], group: [], against: [], economy: [], set: [] }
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

if (options.economy.length > 0) {
  const settings = Object.fromEntries(options.set.map((text) => text.split('=')).map(([key, value]) => [key, Number(value)]))
  const all = {}
  const add = (to, news) => { for (const [key, value] of Object.entries(news)) to[key] = (to[key] ?? 0) + value }
  const jobs = [2, 4, 8].flatMap((players, i) => Array.from({ length: Math.ceil(Number(options.economy[i] ?? 0) / 2) }, (_, at) => ({ economy: players, from: at * 2, to: at * 2 + 2 })))
  await Promise.all(Array.from({ length: cores }, () => new Promise((resolve, reject) => {
    const worker = new Worker(join(out, 'worker.mjs'), { resourceLimits: { maxOldGenerationSizeMb: 700 } })
    let job
    const go = () => ((job = jobs.pop()) ? worker.postMessage({ ...job, things: [], care, changes: options.change, settings }) : worker.terminate().then(resolve))
    worker.on('message', (news) => { add((all[job.economy] ??= {}), news); go() })
    worker.on('error', reject)
    go()
  })))
  mkdirSync(join(root, 'docs/balance/results'), { recursive: true })
  writeFileSync(join(root, 'docs/balance/results', `${options.name[0] ?? 'economy'}.json`), JSON.stringify({ care, settings, all }, null, 1) + '\n')
  for (const [players, c] of Object.entries(all)) {
    const per = (a, b) => ((c[a] ?? 0) / (c[b] ?? 1)).toFixed(2)
    const part = (a, b) => `${((100 * (c[a] ?? 0)) / (c[b] || 1)).toFixed(0)}%`
    console.log(`\n${players} players, ${c.games} games: ${per('rounds of a game', 'games')} rounds, ${per('turns', 'rounds')} turns a round, whoever goes first wins ${part('rounds the first won', 'rounds')}`)
    for (const many of [1, 2, 3]) if (c[`won the first ${many}`]) console.log(`  won the first ${many}: wins the game ${part(`won the first ${many} and the game`, `won the first ${many}`)} of ${c[`won the first ${many}`]}`)
    for (const many of [0, 1, 2]) if (c[`won ${many} of 2`]) console.log(`  won ${many} of the first 2: wins it all ${part(`won ${many} of 2 and the game`, `won ${many} of 2`)}`)
    console.log(`  tomes ${per('tomes', 'dealt')} each, three empty slots ${part('dealt nothing', 'dealt')}, rounds with a Battlefield ${part('rounds with a Battlefield', 'rounds')}, with two ${part('rounds with two Battlefields', 'rounds')}, with a banner ${part('rounds with a banner', 'rounds')}`)
    const lots = ['won', 'tied', 'gone'].map((how) => c[`lots ${how}`] ?? 0)
    const offered = lots.reduce((sum, one) => sum + one, 0) || 1
    console.log(`  lots: won ${((100 * lots[0]) / offered).toFixed(0)}%, tied ${((100 * lots[1]) / offered).toFixed(0)}%, nobody wanted ${((100 * lots[2]) / offered).toFixed(0)}%, fought over ${((100 * (c['lots fought'] ?? 0)) / offered).toFixed(0)}%, paid ${per('lots paid', 'lots won')}, by the others for nothing ${per('lots paid by others', 'lots won')}, gems kept ${per('gems kept', 'bidders')}`)
  }
  process.exit()
}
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
    worker.postMessage({ things: left, from: next, to: (next += PIECE), care, changes: options.change, isShort: switches.has('short') })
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
