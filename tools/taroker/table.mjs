// Everyone against everyone, two at a time, and then all together at tables of four.
//   node tools/taroker/table.mjs --who "hard tactical" "hard gambler" "hard steady" --sets 100
//   --players 4 puts four of them, drawn by lot, at every table instead
import { join } from 'node:path'
import { asked, built, crew } from './crew.mjs'

const options = asked({ who: ['hard tactical', 'hard gambler', 'hard steady', 'hard hostile', 'hard builder'], sets: '100', cores: '3', first: '1', players: '2' })
const who = options.who.map((name) => (name.startsWith('{') ? JSON.parse(name) : name))
const nameOf = (each) => (typeof each === 'string' ? each : each.name)
const out = await built()
const { addStats, share } = await import(join(out, 'all.mjs'))
const { run, end } = crew(out, Number(options.cores))
const [sets, first, players] = [Number(options.sets), Number(options.first), Number(options.players)]

const jobs = []
const PIECE = players > 2 ? 2 : 5
if (players === 2) {
  for (let from = first; from < first + sets; from += PIECE)
    for (let a = 0; a < who.length; a++) for (let b = a + 1; b < who.length; b++) jobs.push({ id: jobs.length, who: [who[a], who[b]], from, to: Math.min(first + sets, from + PIECE) })
} else {
  // By lot, but everybody equally often: the list is turned on by one each time.
  for (let from = first, turn = 0; from < first + sets; from += PIECE, turn++) {
    const order = who.map((_, i) => who[(i * (turn % 2 ? 2 : 1) + turn) % who.length])
    const seats = [...new Set(order), ...who].filter((each, i, list) => list.indexOf(each) === i).slice(0, players)
    jobs.push({ id: jobs.length, who: seats, from, to: Math.min(first + sets, from + PIECE) })
  }
}
const all = {}
const pairs = {}
const began = Date.now()
let next = 0
const pairsOf = new Map(jobs.map((job) => [job.id, job.who.map(nameOf)]))
await run(() => jobs[next++] ?? null, ({ id, all: news }) => {
  const names = pairsOf.get(id)
  for (const [name, stats] of Object.entries(news)) {
    all[name] = addStats(all[name], stats)
    if (players === 2) {
      const key = `${name}|${names.find((other) => other !== name)}`
      pairs[key] = addStats(pairs[key], stats)
    }
  }
})
await end()
const names = who.map(nameOf)
const short = (name) => name.split(' ').at(-1).slice(0, 9)
if (players === 2) {
  console.log(`won against`.padEnd(20) + names.map((name) => short(name).padStart(11)).join(''))
  for (const a of names) console.log(a.padEnd(20) + names.map((b) => (a === b ? '–' : share(pairs[`${a}|${b}`]).percent.toFixed(1)).padStart(11)).join(''))
}
for (const name of names) {
  const stats = all[name]
  const { percent, error } = share(stats)
  const { rounds, points, games, clock, did, roundWins } = stats
  const per = (what) => ((did[what] ?? 0) / rounds).toFixed(2)
  console.log(`${name.padEnd(18)} ${percent.toFixed(1)}% ±${error.toFixed(1)} of ${games} | rounds ${(roundWins / rounds * 100).toFixed(1)}% | points ${(points / rounds).toFixed(1)} | discards ${per('discards')} (${(did.thrown / did.discards).toFixed(1)}) | Tarots ${per('tarots')}, at others ${per('attacks')} | Rituals ${per('rituals')}, of them Sigils ${per('sigils')}, thrown away ${per('swapped')} | ${(clock.total / clock.moves).toFixed(2)} ms, max ${clock.most.toFixed(0)}`)
  console.log('   ' + ['royal-flush', 'straight-flush', 'four-of-a-kind', 'full-house', 'flush', 'straight', 'three-of-a-kind', 'two-pair', 'pair', 'high-card'].map((hand) => `${hand} ${((did[hand] ?? 0) / did.plays * 100).toFixed(1)}`).join(', '))
}
console.log(`${Math.round((Date.now() - began) / 1000)} seconds`)
