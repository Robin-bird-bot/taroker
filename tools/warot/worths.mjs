// Tells what everything is worth out of the files of holdings.mjs: node tools/warot/worths.mjs <files…> [--json <out.json>] [--into src/data/warot-measured.json]
// With --into, computer players go by it from then on. With --who it also tells what is worth more or less to one archetype than to the others.
// Every belonging gets a number: how much it adds to the chance to win the game, in points of a hundred, for somebody who is
// exactly as well off as the other one. All of them are found at once, so nothing is counted twice.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const words = process.argv.slice(2)
const given = (name) => (words.includes(name) ? words.splice(words.indexOf(name), 2)[1] : null)
const [out, into] = [given('--json'), given('--into')]
const byWho = words.includes('--who') && words.splice(words.indexOf('--who'), 1).length > 0
const games = words.flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)))
const rows = []
const count = new Map()
const SUM = 'all the cards'
for (const { seed, owned, who } of games) for (const { own, game, round } of owned) {
  const x = new Map()
  const cards = own.map((one) => Object.entries(one).reduce((sum, [name, much]) => sum + (name.startsWith('card ') ? much : 0), 0))
  if (!cards[0] || !cards[1]) continue
  x.set('log cards', Math.log(cards[0] / cards[1]))
  x.set(SUM, (cards[0] - cards[1]) / 10)
  for (const [side, sign] of [[0, 1], [1, -1]]) for (const [name, much] of Object.entries(own[side])) {
    // A card counts next to the average card, which is in the sum already.
    x.set(name, (x.get(name) ?? 0) + sign * much)
    if (byWho && who && /^(tarot|perk|spell|item|banner) /.test(name)) { const own = `with ${who[side]}: ${name}`; x.set(own, (x.get(own) ?? 0) + sign * much) }
  }
  for (const name of x.keys()) count.set(name, (count.get(name) ?? 0) + 1)
  rows.push({ seed, x, y: game, round })
}
const names = [...count].filter(([name, n]) => n >= 60 && name !== 'card 8').map(([name]) => name)
const index = new Map(names.map((name, i) => [name, i]))
const K = names.length
for (const row of rows) row.f = [...row.x].flatMap(([name, much]) => (index.has(name) && much ? [[index.get(name), much]] : []))
// Perks, spells and so on are usually about as good as the others of their kind: each is drawn towards the middle of its group.
const groupOf = (name) => name.split(' ')[0]
const spread = { card: 0.06, tarot: 0.3, perk: 0.2, spare: 0.2, spell: 0.15, item: 0.15, banner: 0.2, spoil: 0.15, with: 0.1 }
const groups = new Map()
names.forEach((name, i) => { const g = groupOf(name); if (g in spread) groups.set(g, [...(groups.get(g) ?? []), i]) })
const squash = (v) => 1 / (1 + Math.exp(-v))
let w = new Float64Array(K)
function solve(A, b) {
  const n = b.length
  const L = A.map((r) => Float64Array.from(r))
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) L[j][j] -= L[j][k] ** 2
    L[j][j] = Math.sqrt(L[j][j])
    for (let i = j + 1; i < n; i++) { let s = L[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = s / L[j][j] }
  }
  const solveOne = (v) => {
    const y = Float64Array.from(v)
    for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) y[i] -= L[i][k] * y[k]; y[i] /= L[i][i] }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) y[i] -= L[k][i] * y[k]; y[i] /= L[i][i] }
    return y
  }
  return solveOne
}
let H
let solveOne
for (let step = 0; step < 8; step++) {
  H = Array.from({ length: K }, () => new Float64Array(K))
  const g = new Float64Array(K)
  for (const { f, y } of rows) {
    let v = 0
    for (const [i, x] of f) v += w[i] * x
    const p = squash(v)
    for (const [i, x] of f) { g[i] += (y - p) * x; for (const [j, z] of f) H[i][j] += p * (1 - p) * x * z }
  }
  for (const [g0, list] of groups) {
    const middle = list.reduce((sum, i) => sum + w[i], 0) / list.length
    const pull = 1 / spread[g0] ** 2
    for (const i of list) { g[i] -= pull * (w[i] - middle); for (const j of list) H[i][j] += pull * ((i === j ? 1 : 0) - 1 / list.length) }
  }
  for (let i = 0; i < K; i++) H[i][i] += 1e-6
  solveOne = solve(H, g)
  const d = solveOne(g)
  for (let i = 0; i < K; i++) w[i] += d[i]
}
// How sure: rounds of one game belong together.
const byGame = new Map()
for (const { seed, f, y } of rows) {
  let v = 0
  for (const [i, x] of f) v += w[i] * x
  const e = y - squash(v)
  const s = byGame.get(seed) ?? new Map()
  for (const [i, x] of f) s.set(i, (s.get(i) ?? 0) + e * x)
  byGame.set(seed, s)
}
const M = Array.from({ length: K }, () => new Float64Array(K))
for (const s of byGame.values()) for (const [i, a] of s) for (const [j, b] of s) M[i][j] += a * b
const off = names.map((_, i) => { const unit = new Float64Array(K); unit[i] = 1; const h = solveOne(unit); let v = 0; for (let a = 0; a < K; a++) { let t = 0; for (let b = 0; b < K; b++) t += M[a][b] * h[b]; v += h[a] * t } return Math.sqrt(v) })
console.log(games.length, 'games', rows.length, 'rounds', K, 'things')
const list = names.map((name, i) => ({ name, by: 25 * w[i], give: 49 * off[i], n: count.get(name) }))
for (const g of ['log', 'all', 'gems', 'card', 'tarot', 'perk', 'spare', 'spell', 'item', 'banner', 'spoil', 'with']) {
  const some = list.filter(({ name, by, give }) => groupOf(name) === g && (g !== 'with' || Math.abs(by) > 0.6 * give)).sort((a, b) => b.by - a.by)
  if (some.length > 0) console.log(`\n${g}\n` + some.map(({ name, by, give, n }) => `  ${name.padEnd(28)} ${by.toFixed(1).padStart(6)} ±${give.toFixed(1)}  (${n})`).join('\n'))
}
/**
 * Whole games say little about something that is rare. The balance test knows much better what it does in one round. So
 * what goes with a round like that, for things of its kind, counts as well: the more, the less sure the whole games are.
 */
function withRounds(list) {
  const file = join(import.meta.dirname, '../../docs/balance/results/warot-one-round.json')
  if (!existsSync(file)) return list
  const inRound = new Map()
  for (const { name, game } of JSON.parse(readFileSync(file, 'utf8')).results) {
    // A Battlefield goes to the side where it is good.
    const thing = name.replace(/ (own|rival)$/, '')
    if (game && !name.includes('+') && (inRound.get(thing)?.by ?? -Infinity) < game.by) inRound.set(thing, game)
  }
  const better = new Map()
  for (const kind of ['perk', 'spell', 'item']) {
    const both = list.filter(({ name }) => groupOf(name) === kind && inRound.has(name)).map((one) => ({ ...one, x: inRound.get(one.name).by, off: one.give / 1.96 }))
    if (both.length < 8) continue
    const fit = (own) => {
      const weigh = (value) => both.reduce((sum, one) => sum + value(one) / (one.off ** 2 + own ** 2), 0)
      const [n, x, y] = [weigh(() => 1), weigh((one) => one.x), weigh((one) => one.by)]
      const slope = Math.max(0, (weigh((one) => one.x * one.by) - (x * y) / n) / (weigh((one) => one.x ** 2) - x ** 2 / n))
      return { slope, start: (y - slope * x) / n, n }
    }
    // How far things of this kind really are from that line, apart from luck.
    let own = 2
    for (let i = 0; i < 20; i++) {
      const { slope, start } = fit(own)
      const extra = both.reduce((sum, one) => sum + ((one.by - start - slope * one.x) ** 2 - one.off ** 2), 0) / both.length
      own = Math.max(0.5, Math.sqrt(Math.max(0, (own ** 2 + extra) / 2)))
    }
    const { slope, start } = fit(own)
    console.log(`\n${kind}: in a whole game ${start.toFixed(1)} and ${slope.toFixed(1)} times what it does in one round, give or take ${own.toFixed(1)}`)
    for (const one of both) better.set(one.name, ((start + slope * one.x) / own ** 2 + one.by / one.off ** 2) / (1 / own ** 2 + 1 / one.off ** 2))
  }
  return list.map((one) => (better.has(one.name) ? { ...one, by: better.get(one.name) } : one))
}
if (into) {
  const by = (name) => Math.round(100 * (list.find((one) => one.name === name)?.by ?? 0)) / 100
  // What is measured as good as nothing can still be off by as much as it says, so everything stays close to the others of its kind.
  const worth = Object.fromEntries(withRounds(list).filter(({ name }) => ['card', 'tarot', 'perk', 'spell', 'item'].includes(groupOf(name))).sort((a, b) => (a.name < b.name ? -1 : 1)).map(({ name, by: points }) => [name, Math.round(100 * points) / 100]))
  // What Tarots do in a single round comes from the balance test (npm run balance -- --rest --short) and stays as it is.
  const { round = {} } = JSON.parse(readFileSync(into, 'utf8'))
  writeFileSync(into, JSON.stringify({ games: games.length, gems: by('gems'), cards: [by('log cards'), Math.round(10 * by(SUM)) / 100], worth, round }, null, 1) + '\n')
}
if (out) writeFileSync(out, JSON.stringify({ games: games.length, list }, null, 1))
