// Everyone against everyone, two at a time, or many at one table. What was played is kept in a file, so it can be stopped and go on later:
//   node tools/warot/table.mjs <file> <pairs of games for each two> [players at a table, 2] <<< '{"rasher": {"level":"hard","traits":{…}}, …}'
//   node tools/warot/table.mjs <file>            only says what there is so far
// Names with a ? at the end are only being tried: they play against all the others, and not against each other.
// Every game for two is played twice with the same cards, once from each side.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { crew, say, share } from './crew.mjs'

const [, , file, pairs = '0', players = '2'] = process.argv
const lines = () => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [])
if (+pairs > 0) {
  const cast = JSON.parse(readFileSync(0, 'utf8'))
  const names = Object.keys(cast)
  const one = (name) => ({ name, ...cast[name] })
  const jobs = []
  const isTried = (name) => name.endsWith('?')
  const meet = (a, b) => !names.some(isTried) || isTried(a) !== isTried(b)
  for (let i = 0; i < +pairs; i++) {
    const seed = 3_000_017 + i * 7919
    if (+players === 2) {
      for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) if (meet(names[a], names[b])) for (const who of [[names[a], names[b]], [names[b], names[a]]]) jobs.push({ key: `${seed} ${who}`, seed, who, all: who.map(one) })
    } else {
      // Everybody equally often, and every time beside somebody else.
      const who = Array.from({ length: +players }, (_, seat) => names[(i + seat * (1 + (i % Math.max(1, names.length - 1)))) % names.length])
      jobs.push({ key: `${seed} ${who}`, seed, who, all: who.map(one) })
    }
  }
  const was = new Set(lines().map(({ key }) => key))
  const left = jobs.filter(({ key }) => !was.has(key))
  const { playAll, stop } = await crew('table')
  let done = 0
  await playAll(left, ({ key, who }, { champion, wins, habits }) => {
    appendFileSync(file, JSON.stringify({ key, who, champion, wins, habits }) + '\n')
    if (++done % 200 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'of', left.length)
  }, 2)
  await stop()
}

const all = {}
const two = {}
const add = (to, key, won, more = {}) => {
  const it = (to[key] ??= { games: 0, won: 0, habits: {} })
  it.games++
  it.won += won
  for (const [name, value] of Object.entries(more)) it.habits[name] = (it.habits[name] ?? 0) + value
}
let size = 2
for (const { who, champion, habits } of lines()) {
  size = who.length
  who.forEach((name, seat) => {
    const won = champion === null ? 1 / who.length : +(champion === seat)
    add(all, name, won, habits?.[seat])
    who.forEach((other, at) => at !== seat && add(two, `${name}|${other}`, won))
  })
}
const names = Object.keys(all).sort((a, b) => all[b].won / all[b].games - all[a].won / all[a].games)
if (size === 2) {
  console.log(''.padEnd(13) + names.map((name) => name.slice(0, 9).padStart(10)).join('') + '       all')
  for (const a of names) console.log(a.padEnd(13) + names.map((b) => (two[`${a}|${b}`] ? share(two[`${a}|${b}`].won, two[`${a}|${b}`].games).percent.toFixed(0) : '–').padStart(10)).join('') + `   ${say(share(all[a].won, all[a].games))}  of ${all[a].games}`)
  console.log('\n' + 'how they play'.padEnd(13) + ['attacks', 'blind', 'draws', 'plays', 'spells', 'turns', 'lost/won', 'lost/lost', 'mana', 'seen'].map((text) => text.padStart(10)).join(''))
  for (const a of names) {
    const h = all[a].habits
    console.log(a.padEnd(13) + [h.attacks / h.turns, h.blind / h.attacks, h.draws / h.rounds, h.plays / h.rounds, h.spells / h.rounds, h.length / h.rounds, h.paidWon / h.won, h.paidLost / (h.rounds - h.won), h.mana / h.turns, h.open / h.turns].map((value) => value.toFixed(2).padStart(10)).join(''))
  }
} else for (const a of names) console.log(a.padEnd(13), say(share(all[a].won, all[a].games)), 'of', all[a].games, `(${(100 / size).toFixed(1)} would be usual)`)
