// Lets computer players of Taroker play against each other.
//   node tools/taroker/match.mjs --who "hard tactical" simple --sets 300
//   node tools/taroker/match.mjs --who "hard tactical" "normal tactical" --sets 300 --cores 3
// A set is the same cards once for every way to seat them.
import { join } from 'node:path'
import { asked, built, crew } from './crew.mjs'

const options = asked({ who: ['hard tactical', 'simple'], sets: '200', cores: '3', first: '1' })
const who = options.who.map((name) => (name.startsWith('{') ? JSON.parse(name) : name))
const out = await built()
const { addStats, share } = await import(join(out, 'all.mjs'))
const { run, end } = crew(out, Number(options.cores))
const all = {}
const PIECE = 5
let at = Number(options.first)
const last = at + Number(options.sets)
const began = Date.now()
await run(() => (at >= last ? null : { id: at, who, from: at, to: Math.min(last, (at += PIECE)) }), ({ all: news }) => {
  for (const [name, stats] of Object.entries(news)) all[name] = addStats(all[name], stats)
})
await end()
for (const stats of Object.values(all)) {
  const { percent, error } = share(stats)
  const { rounds, points, games, clock, did, roundWins } = stats
  const per = (what) => ((did[what] ?? 0) / rounds).toFixed(2)
  console.log(`${stats.name.padEnd(20)} ${percent.toFixed(1)}% ±${error.toFixed(1)} of ${games} games, ${(roundWins / rounds * 100).toFixed(1)}% of rounds, ${(points / rounds).toFixed(1)} points a round; per round: discards ${per('discards')} (${(did.thrown / did.discards).toFixed(1)} cards), Tarots ${per('tarots')} (at others ${per('attacks')}), Rituals ${per('rituals')}${clock.moves ? `; ${(clock.total / clock.moves).toFixed(2)} ms a move, at most ${clock.most.toFixed(0)}` : ''}`)
  if (options.hands) console.log('   ' + ['royal-flush', 'straight-flush', 'four-of-a-kind', 'full-house', 'flush', 'straight', 'three-of-a-kind', 'two-pair', 'pair', 'high-card'].map((hand) => `${hand} ${((did[hand] ?? 0) / did.plays * 100).toFixed(1)}%`).join(', '))
}
console.log(`${Math.round((Date.now() - began) / 1000)} seconds`)
