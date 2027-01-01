// How strong everything in Taroker is: every Tarot, Ritual, Burden and Constellation, measured with computer players.
//   nice -n 10 node tools/taroker/balance.mjs --minutes 60 --cores 3
//   --what tarot ritual burden sky   only these
//   --items "ritual 54" "tarot star"   only these, for a closer look
//   --against "tarot judgement"   seat 1 holds this as well, to see whether it is an answer (with --into and a name)
//   --from 20000   begins at this position. What was picked out of one run has to be checked on positions it did not see
//   --seats 2   only tables of two (or 4), for a closer look at two cards against each other. Otherwise both in turn
//   --last   in a deciding round, where nobody saves a Tarot for later (with --into and a name)
//   --show   prints what was measured so far; --fresh starts anew
// It saves every minute to docs/balance/results/taroker-*.json and goes on from there the next time. It never changes a
// rule or a number. How it measures is explained in docs/balance/taroker-2027-01.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { asked, built, crew, root } from './crew.mjs'

const options = asked({ minutes: '10', cores: '3', what: ['tarot', 'ritual', 'burden', 'sky'], items: [], against: [], into: '', from: '0', seats: '', positions: '100000' })
const folder = join(root, 'docs/balance/results')
const fileOf = (what) => join(folder, `taroker-${what}${options.into ? `-${options.into}` : ''}.json`)
const wanted = options.items.length > 0 ? [...new Set(options.items.map((item) => item.split(' ')[0]))] : options.what
const books = Object.fromEntries(wanted.map((what) => [what, existsSync(fileOf(what)) && !options.fresh ? JSON.parse(readFileSync(fileOf(what), 'utf8')) : { next: Number(options.from), rows: {} }]))

/** Keeps a sum and the sum of squares, so that the error can be told later. */
const add = (row, key, value) => {
  const [count, sum, squares] = row[key] ?? [0, 0, 0]
  row[key] = [count + 1, sum + value, squares + value * value]
}
const tell = ([count, sum, squares] = [0, 0, 0]) => {
  const mean = count ? sum / count : 0
  return { count, mean, error: count > 1 ? 1.96 * Math.sqrt(Math.max(0, squares / count - mean * mean) / (count - 1)) : NaN }
}
const save = () => {
  mkdirSync(folder, { recursive: true })
  for (const [what, book] of Object.entries(books)) writeFileSync(fileOf(what), JSON.stringify(book) + '\n')
}
const show = () => {
  const f = (x, digits = 1) => (x >= 0 ? '+' : '') + x.toFixed(digits)
  for (const [what, { rows }] of Object.entries(books)) {
    console.log(`\n${what}`)
    const list = Object.entries(rows)
    if (what === 'sky') {
      for (const [name, row] of list) {
        const [turns, points, leader, skill] = ['turns', 'points', 'leader', 'skill'].map((key) => tell(row[key]))
        console.log(`${name.padEnd(24)} turns ${turns.mean.toFixed(1)}, points ${points.mean.toFixed(0)}, leader wins ${(leader.mean * 100).toFixed(0)}% ±${(leader.error * 100).toFixed(0)}, Hard beats Easy ${(skill.mean * 100).toFixed(0)}% ±${(skill.error * 100).toFixed(0)} | ${Object.keys(row).filter((key) => key.startsWith('by ')).map((key) => `${key.slice(3)} ${f(tell(row[key]).mean * 100, 0)}`).join(', ')}`)
      }
      continue
    }
    for (const [name, row] of list.sort((a, b) => tell(b[1].won).mean - tell(a[1].won).mean)) {
      const [won, points, game, used, instead] = ['won', 'points', 'game', 'used', 'instead'].map((key) => tell(row[key]))
      console.log(`${name.padEnd(28)} round ${f(won.mean * 100)}% ±${(won.error * 100).toFixed(1)}, game ${f(game.mean * 100)}%, points ${f(points.mean)} ±${points.error.toFixed(1)}, used ${(used.mean * 100).toFixed(0)}%${row.instead ? `, instead of the usual choice ${f(instead.mean * 100)}%` : ''}, 2 players ${f(tell(row.won2).mean * 100, 0)}, 4 players ${f(tell(row.won4).mean * 100, 0)} | ${Object.keys(row).filter((key) => key.startsWith('by ')).map((key) => `${key.slice(3)} ${f(tell(row[key]).mean, 0)}`).join(', ')} (${won.count})`)
    }
  }
}
if (options.show) {
  show()
  process.exit(0)
}

const out = await built()
const { ITEMS, SKIES } = await import(join(out, 'all.mjs'))
const { run, end } = crew(out, Number(options.cores))
const stop = Date.now() + Number(options.minutes) * 60_000
const last = Number(options.positions)
/** Positions, each with a seed of its own. Every other one has four players. */
const PIECE = 16
const placeOf = (nth) => ({ luck: 70_000 + nth * 37, seats: Number(options.seats) || (nth % 2 ? 4 : 2) })
const queue = []
let id = 0
let turn = 0
function next() {
  if (Date.now() > stop) return null
  if (queue.length === 0) {
    // In turn, a position for everything of one kind.
    const open = wanted.filter((what) => books[what].next < last)
    if (open.length === 0) return null
    const what = open[turn++ % open.length]
    const place = placeOf(books[what].next++)
    const all = what === 'sky' ? SKIES : options.items.length > 0 ? options.items.filter((item) => item.startsWith(what)) : ITEMS.filter((item) => item.startsWith(what))
    for (let at = 0; at < all.length; at += PIECE) queue.push({ what, ...place, ...(options.against.length > 0 && { against: options.against.join(' ') }), ...(options.last && { isLast: true }), [what === 'sky' ? 'skies' : 'items']: all.slice(at, at + PIECE) })
  }
  const { what, ...job } = queue.shift()
  jobs.set(++id, { what, ...job })
  return { id, ...job }
}
const jobs = new Map()
let saved = Date.now()
await run(next, (news) => {
  const job = jobs.get(news.id)
  jobs.delete(news.id)
  const { rows } = books[job.what]
  if (job.skies) {
    job.skies.forEach((sky, i) => {
      const row = (rows[sky] ??= {})
      const { even, uneven } = news.under[i]
      add(row, 'turns', even.turns)
      add(row, 'points', even.points)
      if (even.leaderWon !== null) add(row, 'leader', even.leaderWon)
      const names = Object.keys(even.shares)
      // More or less than an equal part of the round.
      for (const [name, share] of Object.entries(even.shares)) if (names.length > 1) add(row, `by ${name.split(' ')[1]}`, share - 1 / names.length)
      if (uneven) add(row, 'skill', uneven.shares['hard tactical'])
    })
  } else {
    job.items.forEach((item, i) => {
      const came = news.came[i]
      const isRitual = job.what === 'ritual'
      const without = isRitual ? news.bare : news.base
      if (!came || !without) return
      const row = (rows[item.slice(job.what.length + 1)] ??= {})
      add(row, 'won', came.won - without.won)
      add(row, 'points', came.points - without.points)
      add(row, 'game', came.game - without.game)
      add(row, 'used', came.used ? 1 : 0)
      add(row, `won${job.seats}`, came.won - without.won)
      add(row, `by ${news.archetype}`, came.points - without.points)
      if (isRitual) add(row, 'instead', came.won - news.base.won)
    })
  }
  if (Date.now() - saved > 60_000) {
    saved = Date.now()
    save()
  }
})
await end()
save()
show()
