// What goes well with something, and what stops it, out of the files of holdings.mjs:
//   node tools/warot/together.mjs <worths.json> <files…> -- "tarot lovers" "tarot temperance"
// worths.json comes from worths.mjs --json. For each pair it asks: is having both worth more than each by itself added up? And:
// is something worth less when the other one has this? In points of a hundred of the chance to win the game.
import { readFileSync } from 'node:fs'

const words = process.argv.slice(2)
const names = words.splice(words.indexOf('--')).slice(1)
const [known, ...files] = words
const worth = new Map(JSON.parse(readFileSync(known, 'utf8')).list.map(({ name, by }) => [name, by / 25]))
const kinds = /^(tarot|perk|spell|item|banner) /
const squash = (v) => 1 / (1 + Math.exp(-v))
const rows = []
for (const file of files) for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
  const { seed, owned } = JSON.parse(line)
  for (const { own, game } of owned) {
    const cards = own.map((one) => Object.entries(one).reduce((sum, [name, much]) => sum + (name.startsWith('card ') ? much : 0), 0))
    if (!cards[0] || !cards[1]) continue
    let v = (worth.get('log cards') ?? 0) * Math.log(cards[0] / cards[1]) + ((worth.get('all the cards') ?? 0) * (cards[0] - cards[1])) / 10
    for (const [side, sign] of [[0, 1], [1, -1]]) for (const [name, much] of Object.entries(own[side])) v += sign * much * (worth.get(name) ?? 0)
    rows.push({ seed, own, game, p: squash(v) })
  }
}
/** How much more or less it adds to have both, and to have one against the other. What the other thing is worth by itself is known from all games. */
function extra(some, x) {
  // Three numbers at once: the first thing itself, both in one hand, and one against the other.
  const A = [[1e-6, 0, 0], [0, 1e-6, 0], [0, 0, 1e-6]]
  const g = [0, 0, 0]
  const each = new Map()
  const n = [0, 0]
  for (const row of some) {
    const f = x(row.own)
    if (f[1]) n[0]++
    if (f[2]) n[1]++
    const q = row.p * (1 - row.p)
    const e = row.game - row.p
    for (let i = 0; i < 3; i++) { g[i] += e * f[i]; for (let j = 0; j < 3; j++) A[i][j] += q * f[i] * f[j] }
    if (f.some(Boolean)) { const s = each.get(row.seed) ?? [0, 0, 0]; for (let i = 0; i < 3; i++) s[i] += e * f[i]; each.set(row.seed, s) }
  }
  const [[a, b, c], [, d, e], [, , f]] = A
  const det = a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d)
  const middle = [(c * e - b * f) / det, (a * f - c * c) / det, (b * c - a * e) / det]
  const last = [(b * e - c * d) / det, (b * c - a * e) / det, (a * d - b * b) / det]
  return [middle, last].map((w, i) => {
    let v = 0
    for (const s of each.values()) v += (w[0] * s[0] + w[1] * s[1] + w[2] * s[2]) ** 2
    return { by: 25 * (w[0] * g[0] + w[1] * g[1] + w[2] * g[2]), give: 49 * Math.sqrt(v), n: n[i] }
  })
}
const all = [...worth.keys()].filter((name) => kinds.test(name))
for (const name of names) {
  const some = rows.filter(({ own }) => own[0][name] || own[1][name])
  const has = (one, what) => +!!one[what]
  const both = all.filter((other) => other !== name).map((other) => ({
    other,
    found: extra(some, ([one, two]) => [has(one, name) - has(two, name), has(one, name) * has(one, other) - has(two, name) * has(two, other), has(one, name) * has(two, other) - has(two, name) * has(one, other)]),
  }))
  const list = (i) => both.map(({ other, found }) => ({ other, ...found[i] })).filter(({ n }) => n >= 150).sort((a, b) => b.by / b.give - a.by / a.give)
  const [mine, theirs] = [list(0), list(1)]
  const text = (list) => list.map(({ other, by, give, n }) => `    ${other.padEnd(26)} ${by.toFixed(1).padStart(6)} ±${give.toFixed(1)}  (${n})`).join('\n')
  console.log(`\n${name}: worth ${(25 * (worth.get(name) ?? 0)).toFixed(1)}\n  goes best with\n${text(mine.slice(0, 6))}\n  goes worst with\n${text(mine.slice(-4).reverse())}\n  is stopped by, when the other one has it\n${text(theirs.slice(-7).reverse())}\n  is better against somebody with\n${text(theirs.slice(0, 3))}`)
}
