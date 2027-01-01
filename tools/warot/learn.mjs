// Learns what a position is worth from what became of it: node tools/warot/learn.mjs <round|game> <hidden> <rounds of learning> <out.json> <files…>
// Files come from positions.mjs. Every tenth game or so is kept aside to see how well it does on positions it has never seen.
import { readFileSync, writeFileSync } from 'node:fs'

const [, , what, hidden, times, out, ...files] = process.argv
const H = +hidden
const EXTRA = 9
const parts = files.map((file) => {
  const { width, rows } = JSON.parse(readFileSync(`${file}.json`, 'utf8'))
  const bytes = readFileSync(file)
  return { width, rows, data: new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)) }
})
const width = parts[0].width
const total = parts.reduce((sum, { rows }) => sum + rows, 0)
const LOOKS = (width - EXTRA) / 2
const squash = (value) => 1 / (1 + Math.exp(-value))
/** What each side looks at: the position, and with "game" also how many cards it still has in all. */
const more = what === 'game' ? (cards, deck) => [cards / 20, Math.log(cards + 1), deck / 20, Math.log(deck + 1)] : () => []
const N = LOOKS + more(1, 1).length
const R = 2 * N + 1
const D = new Float32Array(total * R)
const seemed = new Float32Array(total)
const games = []
const raw = (part, r, i) => part.data[r * width + i]
// First how the cards that are left decide a game.
for (const part of parts) for (let r = 0; r < part.rows; r++) {
  const e = width - EXTRA
  const [a, b, y] = [raw(part, r, e + 6), raw(part, r, e + 7), raw(part, r, e + 8)]
  if (a > 0 && b > 0) games.push([Math.log(a / b), (a - b) / 10, y])
}
let weights = [0.8, 0.7]
for (let i = 0; i < 30; i++) {
  let [g0, g1, a, b, c] = [0, 0, 1, 0, 1]
  for (const [x0, x1, y] of games) { const p = squash(x0 * weights[0] + x1 * weights[1]), e = y - p, q = p * (1 - p); g0 += e * x0; g1 += e * x1; a += q * x0 * x0; b += q * x0 * x1; c += q * x1 * x1 }
  const det = a * c - b * b
  weights = [weights[0] + (c * g0 - b * g1) / det, weights[1] + (a * g1 - b * g0) / det]
}
console.log('game', weights.map((one) => one.toFixed(3)).join(' '))
const gameChance = (a, b) => (a === 0 || b === 0 ? (a === b ? 0.5 : a === 0 ? 0 : 1) : squash(weights[0] * Math.log(a / b) + (weights[1] * (a - b)) / 10))
let at = 0
for (const part of parts) for (let r = 0; r < part.rows; r++, at++) {
  const e = width - EXTRA
  const own = [0, 1].map((side) => more(raw(part, r, e + 1 + side), raw(part, r, e + 3 + side)))
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < LOOKS; i++) D[at * R + side * N + i] = raw(part, r, side * LOOKS + i)
    own[side].forEach((value, i) => (D[at * R + side * N + LOOKS + i] = value))
  }
  D[at * R + 2 * N] = what === 'game' ? gameChance(raw(part, r, e + 6), raw(part, r, e + 7)) : raw(part, r, e + 5)
  seemed[at] = raw(part, r, e)
}
const nTrain = Math.floor(total * 0.9)
let s = 12345
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
const OUT = H * (2 * N + 1)
const P = OUT + H
const [w, m, v, g] = Array.from({ length: 4 }, () => new Float64Array(P))
for (let i = 0; i < P; i++) w[i] = (rnd() - 0.5) * 0.3
const [h1, h2] = [new Float64Array(H), new Float64Array(H)]
function run(r) {
  const o = r * R
  let sum = 0
  for (let h = 0; h < H; h++) {
    const b = h * (2 * N + 1)
    let [a, c] = [w[b + 2 * N], w[b + 2 * N]]
    for (let i = 0; i < N; i++) { const x = D[o + i], y = D[o + N + i]; if (x) { a += w[b + i] * x; c += w[b + N + i] * x } if (y) { a += w[b + N + i] * y; c += w[b + i] * y } }
    h1[h] = Math.tanh(a); h2[h] = Math.tanh(c)
    sum += w[OUT + h] * (h1[h] - h2[h])
  }
  return sum
}
const loss = (from, to, guess) => { let l = 0; for (let r = from; r < to; r++) { const y = D[r * R + 2 * N], p = Math.min(0.9999, Math.max(0.0001, guess(r))); l -= y * Math.log(p) + (1 - y) * Math.log(1 - p) } return l / (to - from) }
console.log(total, 'positions. What it knew before:', loss(nTrain, total, (r) => seemed[r]).toFixed(4), 'the least there can be:', loss(nTrain, total, (r) => D[r * R + 2 * N]).toFixed(4))
const order = Int32Array.from({ length: nTrain }, (_, i) => i)
let [t, best, kept] = [0, Infinity, w.slice()]
for (let e = 0; e < +times; e++) {
  for (let i = nTrain - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const rate = 0.003 * (1 - e / +times) + 0.0002
  for (let from = 0; from < nTrain; from += 64) {
    g.fill(0)
    const to = Math.min(nTrain, from + 64)
    for (let k = from; k < to; k++) {
      const r = order[k], o = r * R, err = squash(run(r)) - D[o + 2 * N]
      for (let h = 0; h < H; h++) {
        const b = h * (2 * N + 1)
        g[OUT + h] += err * (h1[h] - h2[h])
        const d1 = err * w[OUT + h] * (1 - h1[h] * h1[h]), d2 = -err * w[OUT + h] * (1 - h2[h] * h2[h])
        for (let i = 0; i < N; i++) { const x = D[o + i], y = D[o + N + i]; if (x) { g[b + i] += d1 * x; g[b + N + i] += d2 * x } if (y) { g[b + N + i] += d1 * y; g[b + i] += d2 * y } }
        g[b + 2 * N] += d1 + d2
      }
    }
    t++
    const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t
    for (let i = 0; i < P; i++) { const q = g[i] / 64 + 0.00003 * w[i]; m[i] = 0.9 * m[i] + 0.1 * q; v[i] = 0.999 * v[i] + 0.001 * q * q; w[i] -= (rate * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + 1e-8) }
  }
  const now = loss(nTrain, total, (r) => squash(run(r)))
  if (now < best) { best = now; kept = w.slice() }
  console.log('after', e + 1, 'seen', loss(0, Math.min(nTrain, 20000), (r) => squash(run(r))).toFixed(4), 'never seen', now.toFixed(4))
}
w.set(kept)
const round = (x) => +x.toFixed(3)
writeFileSync(out, JSON.stringify({ hidden: Array.from({ length: H }, (_, h) => Array.from(w.slice(h * (2 * N + 1), (h + 1) * (2 * N + 1)), round)), out: Array.from(w.slice(OUT), round), game: weights.map(round) }))
