// How many tickets an hour of playing brings, and how long everything in the shop takes: npm run economy
//   npm run economy                       40 games of each kind against Normal computer players
//   npm run economy -- --games 200         more of them, and more exact
//   npm run economy -- --hours 2           two hours on every day instead of one (only matters for the bounties)
//   npm run economy -- --turn 12           somebody who thinks for 12 seconds about each turn
//   npm run economy -- --write             also writes docs/balance/economy.md
// Prices are only suggestions here. They stand in src/data/shop.json and src/data/name-colors.json.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

const root = join(import.meta.dirname, '..')
if (!isMainThread) {
  const { timedGame } = await import(join(workerData, 'economy.mjs'))
  parentPort.on('message', ({ kind, level, seed, players, settings }) => {
    try {
      parentPort.postMessage({ kind, level, game: timedGame(kind, level, seed, players, settings) })
    } catch (error) {
      parentPort.postMessage({ kind, level, wrong: String(error) })
    }
  })
} else {
  const { asked } = await import('./taroker/crew.mjs')
  const options = asked({ games: '40', hours: '1', days: '60', cores: '4', turn: '8', choice: '5', shown: '1.6', round: '12', game: '25', write: '' })
  const { build } = await import('vite')
  const out = join(tmpdir(), 'taroker-tools', 'economy')
  mkdirSync(out, { recursive: true })
  await build({ root, configFile: false, logLevel: 'error', build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { economy: join(root, 'src/profile/economy.ts') }, output: { entryFileNames: '[name].mjs' } } } })
  const { playDays, secondsOf } = await import(join(out, 'economy.mjs'))
  const pace = Object.fromEntries(['turn', 'choice', 'shown', 'round', 'game'].map((key) => [key, Number(options[key])]))

  // ---------- Playing ----------
  const KINDS = [['taroker', 'Taroker, four players', 4], ['warot', 'Warot, for two', 2], ['tournament', 'Warot, tournament of four', 4]]
  const LEVELS = ['normal', 'hard']
  const jobs = KINDS.flatMap(([kind, , players]) => LEVELS.flatMap((level) => Array.from({ length: Math.ceil(Number(options.games) / (kind === 'tournament' ? 2 : 1)) }, (_, i) => ({ kind, level, seed: 1000 + i * 7, players }))))
  const all = jobs.length
  const games = []
  const wrong = []
  await Promise.all(Array.from({ length: Number(options.cores) }, () => new Promise((done) => {
    const worker = new Worker(import.meta.filename, { workerData: out })
    const go = () => {
      const job = jobs.shift()
      if (job) return worker.postMessage(job)
      void worker.terminate().then(done)
    }
    worker.on('message', ({ game, wrong: error, ...of }) => {
      if (error) wrong.push(error)
      else games.push({ ...of, ...game })
      if (process.stderr.isTTY) process.stderr.write(`\r${games.length + wrong.length} of ${all} games`)
      go()
    })
    go()
  })))
  if (wrong.length > 0) console.error(`\n${wrong.length} games went wrong: ${wrong[0]}`)

  // ---------- Counting ----------
  const mean = (list, of) => list.reduce((sum, each) => sum + of(each), 0) / list.length
  const number = (value) => Math.round(value).toLocaleString('en-US')
  const lines = []
  const say = (line = '') => void lines.push(line)
  const table = (head, rows) => {
    say(`| ${head.join(' | ')} |`)
    say(`|${head.map((_, i) => (i ? '---:' : '---')).join('|')}|`)
    for (const row of rows) say(`| ${row.join(' | ')} |`)
    say()
  }
  const pool = (kind, level) => games.filter((game) => game.kind === kind && game.level === level)
  const rate = (list, won, hours = 1, days = Number(options.days)) => {
    const all = playDays(list, { days, hours, won, pace })
    return { plain: (all.tickets - all.bounties) / all.hours, full: all.tickets / all.hours, done: all.done / days }
  }
  say('# What playing brings')
  say()
  say(`Worked out by \`npm run economy\` from ${games.length} games between computer players. Somebody is taken to need ${pace.turn} seconds for a turn, ${pace.choice} for a choice that everybody makes at once, ${pace.round} between two rounds and ${pace.game} between two games. With \`--turn 12\` and the like it can be worked out for somebody slower.`)
  say()
  say('## How long a game takes')
  say()
  table(['Game', 'Against', 'Minutes', 'Rounds', 'Own turns', 'A Normal player wins'], KINDS.flatMap(([kind, name]) => LEVELS.map((level) => {
    const list = pool(kind, level)
    return [name, level === 'hard' ? 'Hard' : 'Normal', (mean(list, (game) => secondsOf(game, pace)) / 60).toFixed(1), mean(list, ({ rounds }) => rounds).toFixed(1), number(mean(list, ({ turns }) => turns)), `${number(100 * mean(list, ({ played }) => Number(played.end.won)))}%`]
  })))
  say('## Tickets for an hour of playing, without bounties')
  say()
  table(['Game', 'Against', 'Always losing', 'Winning half', 'Always winning'], KINDS.flatMap(([kind, name]) => LEVELS.map((level) => {
    const list = pool(kind, level)
    const has = (won) => list.some(({ played }) => played.end.won === won)
    return [name, level === 'hard' ? 'Hard, or people' : 'Normal', ...[0, 0.5, 1].map((won) => ((won < 1 && !has(false)) || (won > 0 && !has(true)) ? '?' : number(rate(list, won).plain)))]
  })))
  const both = [...pool('taroker', 'normal'), ...pool('warot', 'normal')]
  const mixed = Array.from({ length: both.length }, (_, i) => both[(i * 41) % both.length])
  say('## With bounties')
  say()
  say('Both games in turn, against Normal. There are six bounties a day, and the fewer hours somebody plays, the more they are worth for each of them.')
  say()
  table(['Hours a day', 'Always losing: tickets an hour', 'Bounties a day', 'Winning half: tickets an hour', 'Bounties a day'], [0.5, 1, 2, 4].map((hours) => {
    const [lost, half] = [0, 0.5].map((won) => rate(mixed, won, hours))
    return [hours, number(lost.full), lost.done.toFixed(1), number(half.full), half.done.toFixed(1)]
  }))

  // ---------- What it buys ----------
  const data = (name) => JSON.parse(readFileSync(join(root, `src/data/${name}.json`), 'utf8'))
  const hours = Number(options.hours)
  const [lost, half] = [0, 0.5].map((won) => rate(mixed, won, hours))
  const time = (price, speed) => {
    const needed = price / speed
    return needed < 1 ? `${number(needed * 60)} min` : `${needed.toFixed(1)} h`
  }
  say(`## How long everything in the shop takes (${hours} ${hours === 1 ? 'hour' : 'hours'} a day)`)
  say()
  const shop = data('shop')
  const things = [
    ...shop.packs.filter(({ soldOut }) => !soldOut).map(({ name, price, games: of }) => [`${name.replace('{Burden} Pack', 'Pack of the day’s Burden')} (${of.map((game) => (game === 'taroker' ? 'Taroker' : 'Warot')).join(', ')})`, price]),
    ...data('name-colors').colors.filter(({ price }) => price).map(({ name, price }) => [`Name color: ${name}`, price]),
  ]
  const prices = [...new Set(things.map(([, price]) => price))].sort((a, b) => a - b)
  const row = (name, price) => [name, number(price), time(price, lost.plain), time(price, half.plain), time(price, half.full)]
  table(['What', 'Tickets', 'Always losing, no bounties', 'Winning half, no bounties', 'Winning half, with bounties'], [
    ...prices.map((price) => row(things.filter(([, each]) => each === price).map(([name]) => name).join('<br>'), price)),
    row('All twelve name colors together', data('name-colors').colors.reduce((sum, { price }) => sum + (price ?? 0), 0)),
  ])
  const text = `${lines.join('\n').trimEnd()}\n`
  console.log(`\n${text}`)
  if (options.write) writeFileSync(join(root, 'docs/balance/economy.md'), text)
}
