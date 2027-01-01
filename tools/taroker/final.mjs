// The final comparison of Taroker's computer players: levels against each other, archetypes against each other, and
// everybody against the old player, with two and with four players.
//   nice -n 10 node tools/taroker/final.mjs --sets 100 --cores 3
// It plays with cards that no training has seen (`--first`: the league uses those from 1,000,000 on), saves after every few games to
// docs/balance/results/taroker-final.json, and goes on from there the next time. --fresh starts anew, --show prints.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { asked, built, crew, root } from './crew.mjs'

const options = asked({ sets: '100', cores: '3', first: '5000000', minutes: '60', what: ['levels', 'archetypes', 'four'], file: join(root, 'docs/balance/results/taroker-final.json') })
const kinds = JSON.parse(readFileSync(join(root, 'src/data/bot-archetypes.json'), 'utf8')).taroker
const archetypes = kinds.archetypes.map(({ id }) => id)
const levels = kinds.levels.map(({ id }) => id)
const TACTICAL = (level) => `${level} tactical`
const sets = Number(options.sets)
const first = Number(options.first)

/** Every table that is played, each with its own cards. `part` of the sets, since big tables take longer. */
const tables = []
if (options.what.includes('levels')) {
  for (let a = levels.length - 1; a > 0; a--) tables.push({ group: 'levels', who: [TACTICAL(levels[a]), TACTICAL(levels[a - 1])], part: 1.5 })
  tables.push({ group: 'levels', who: [TACTICAL(levels.at(-1)), TACTICAL(levels[0])], part: 0.5 })
  for (const level of levels) tables.push({ group: 'levels', who: [TACTICAL(level), 'simple'], part: 1 })
}
if (options.what.includes('archetypes')) {
  for (let a = 0; a < archetypes.length; a++) for (let b = a + 1; b < archetypes.length; b++) tables.push({ group: 'archetypes', who: [`hard ${archetypes[a]}`, `hard ${archetypes[b]}`], part: 1 })
}
if (options.what.includes('four')) {
  tables.push({ group: 'levels at four', who: [...levels.map(TACTICAL), 'simple'], part: 0.5 })
  // Everyone sits out equally often.
  archetypes.forEach((out) => tables.push({ group: 'archetypes at four', who: archetypes.filter((each) => each !== out).slice(0, 4).map((each) => `hard ${each}`), part: 0.2 }))
}

const book = existsSync(options.file) && !options.fresh ? JSON.parse(readFileSync(options.file, 'utf8')) : {}
const save = () => { mkdirSync(dirname(options.file), { recursive: true }); writeFileSync(options.file, JSON.stringify(book) + '\n') }
const keyOf = ({ group, who }) => `${group}: ${who.join(' | ')}`
const out = await built()
const { addStats, share } = await import(join(out, 'all.mjs'))

function show() {
  const tell = (stats) => { const { percent, error } = share(stats); return `${percent.toFixed(1)}% ±${error.toFixed(1)}` }
  const all = {}
  for (const { group, who } of tables) {
    const entry = book[keyOf({ group, who })]
    if (!entry) continue
    if (group !== 'archetypes') console.log(`${group.padEnd(20)} ${who.map((name) => `${name} ${tell(entry.all[name])}`).join(', ')} (${entry.all[who[0]].games} games)`)
    if (!group.startsWith('archetypes')) continue
    const totals = (all[group] ??= {})
    for (const name of who) totals[name] = addStats(totals[name], entry.all[name])
    if (group === 'archetypes') console.log(`${group.padEnd(20)} ${who.join(' against ')}: ${tell(entry.all[who[0]])} (${entry.all[who[0]].games} games)`)
  }
  for (const [group, totals] of Object.entries(all)) {
    for (const [name, stats] of Object.entries(totals)) {
      const { did, rounds } = stats
      const hands = (...those) => `${(those.reduce((sum, hand) => sum + (did[hand] ?? 0), 0) / did.plays * 100).toFixed(0)}%`
      console.log(`${group.padEnd(20)} ${name.padEnd(16)} ${tell(stats)} of ${stats.games} | discards ${(did.discards / rounds).toFixed(2)}, Tarots ${(did.tarots / rounds).toFixed(2)}, on others ${((did.attacks ?? 0) / rounds).toFixed(2)}, Rituals placed ${(did.rituals / rounds).toFixed(2)}, of them Sigils ${((did.sigils ?? 0) / rounds).toFixed(2)}, thrown away ${((did.swapped ?? 0) / rounds).toFixed(2)}, flushes and straights ${hands('flush', 'straight', 'straight-flush', 'royal-flush')}, groups of three and more ${hands('three-of-a-kind', 'full-house', 'four-of-a-kind')}, pairs ${hands('pair', 'two-pair')}, one card ${hands('high-card')}`)
    }
  }
}
if (options.show) { show(); process.exit(0) }

const PIECE = 2
const stop = Date.now() + Number(options.minutes) * 60_000
const { run, end } = crew(out, Number(options.cores))
const running = new Map()
let id = 0
let turn = 0
const next = () => {
  if (Date.now() > stop) return null
  // In turn, so that a run that is broken off has some of everything.
  for (let tried = 0; tried < tables.length; tried++) {
    const at = turn++ % tables.length
    const table = tables[at]
    const entry = (book[keyOf(table)] ??= { next: 0, all: {} })
    if (entry.next >= Math.round(sets * table.part)) continue
    const from = first + at * 10_000 + entry.next
    entry.next += PIECE
    running.set(++id, entry)
    return { id, who: table.who, from, to: from + PIECE }
  }
  return null
}
let saved = Date.now()
await run(next, (news) => {
  const entry = running.get(news.id)
  running.delete(news.id)
  for (const [name, stats] of Object.entries(news.all)) entry.all[name] = addStats(entry.all[name], stats)
  if (Date.now() - saved > 30_000) { saved = Date.now(); save() }
})
await end()
save()
show()
