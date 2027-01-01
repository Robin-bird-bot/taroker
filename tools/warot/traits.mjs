// What each trait does for winning and for the way somebody plays, out of the files of league.mjs: node tools/warot/traits.mjs <files…>
import { readFileSync } from 'node:fs'

const games = process.argv.slice(2).flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)))
const names = Object.keys(games[0].traits[0])
const lean = (value) => 2 * value - 1
// Each trait straight, and bent: being far from the middle, whichever way.
const columns = [...names.map((name) => [name, (traits) => lean(traits[name])]), ...names.map((name) => [`${name}²`, (traits) => lean(traits[name]) ** 2])]
function regress(rows, K) {
  const A = Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => (i === j ? 2 : 0)))
  const b = Array(K).fill(0)
  for (const { x, y } of rows) for (let i = 0; i < K; i++) { b[i] += x[i] * y; for (let j = 0; j < K; j++) A[i][j] += x[i] * x[j] }
  const inv = A.map((row, i) => [...row, ...row.map((_, j) => +(i === j))])
  for (let i = 0; i < K; i++) { const p = inv[i][i]; inv[i] = inv[i].map((v) => v / p); for (let k = 0; k < K; k++) if (k !== i) { const f = inv[k][i]; if (f) inv[k] = inv[k].map((v, j) => v - f * inv[i][j]) } }
  const w = b.map((_, i) => inv[i].slice(K).reduce((sum, v, j) => sum + v * b[j], 0))
  const noise = rows.reduce((sum, { x, y }) => sum + (y - x.reduce((t, v, i) => t + v * w[i], 0)) ** 2, 0) / rows.length
  return w.map((value, i) => ({ value, off: 1.96 * Math.sqrt(noise * inv[i][K + i]) }))
}
const win = regress(games.map(({ traits, champion }) => ({ x: columns.map(([, of]) => of(traits[0]) - of(traits[1])), y: champion === null ? 0 : champion === 0 ? 0.5 : -0.5 })), columns.length)
const habits = {
  attacks: (h) => h.attacks / h.turns, blind: (h) => h.blind / Math.max(1, h.attacks), draws: (h) => h.draws / h.turns, plays: (h) => h.plays / h.turns, spells: (h) => h.spells / h.rounds,
  length: (h) => h.length / h.rounds, paid: (h) => (h.paidWon + h.paidLost) / h.rounds, mana: (h) => h.mana / h.turns, open: (h) => h.open / h.turns,
}
const ways = Object.fromEntries(Object.entries(habits).map(([name, of]) => {
  const rows = games.flatMap(({ traits, habits }) => [0, 1].filter((seat) => habits[seat].turns > 0 && habits[seat].rounds > 0).map((seat) => ({ x: [1, ...names.map((one) => lean(traits[seat][one]))], y: of(habits[seat]) })))
  return [name, regress(rows, names.length + 1)]
}))
console.log(games.length, 'games. Points of a hundred more games won, all the way from the middle to the end of a trait')
console.log('trait'.padEnd(12), 'high'.padStart(12), 'low'.padStart(8), Object.keys(habits).map((name) => name.padStart(9)).join(''))
console.log('usually'.padEnd(34), Object.values(ways).map((w) => w[0].value.toFixed(2).padStart(9)).join(''))
for (const [i, name] of names.entries()) {
  const [straight, bent] = [win[i], win[names.length + i]]
  const pct = (v) => (100 * v).toFixed(1)
  console.log(name.padEnd(12), `${pct(straight.value + bent.value)} ±${pct(Math.hypot(straight.off, bent.off))}`.padStart(12), pct(bent.value - straight.value).padStart(8), ' ', Object.values(ways).map((w) => `${w[i + 1].value >= 0 ? '+' : ''}${w[i + 1].value.toFixed(2)}${Math.abs(w[i + 1].value) > w[i + 1].off ? '*' : ' '}`.padStart(9)).join(''))
}
