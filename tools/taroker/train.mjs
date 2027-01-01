// A league of Taroker's computer players, to find out which ways to play there are and how good each can be.
//   nice -n 10 node tools/taroker/train.mjs --minutes 60 --cores 3
//   It saves every minute and goes on from there the next time. --fresh starts anew, --show only prints what there is.
//
// Every player is a set of likings (the traits in `bot-archetypes.json`). In each round of the league some new ones are
// bred out of the best, and everybody plays the same cards against the same opponents. Then they are sorted by how they
// played, not by their numbers: how often they discard, how often they attack, and what hands they make. Of every kind
// only the best stays. Some opponents are older winners, the simple player and one that does anything, so that nobody
// gets good only against its own kind.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { asked, built, crew } from './crew.mjs'

const options = asked({ minutes: '10', cores: '3', seed: '1', file: 'docs/balance/results/taroker-league.json', sets: '4', breed: '6' })
const file = options.file
const TRAITS = ['risk', 'discard', 'attackOthers', 'ownHand', 'rituals', 'protect', 'groups']
// A little less thought than Hard, so that many more games fit into an hour. Everybody gets the same.
const SKILL = { ahead: 9, guesses: 16, remembers: 1, slips: 0, rivals: 1, lean: 0.6, waits: true, thrift: 8, tries: 3, altar: false, looks: 6, picky: 7, point: 0.012 }
const START = {
  even: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], gambler: [0.95, 0.7, 0.35, 0.6, 0.5, 0.4, 0.5], steady: [0.3, 0.4, 0.5, 0.5, 0.5, 0.7, 0.5],
  hostile: [0.5, 0.5, 1, 0.2, 0.5, 0.4, 0.5], builder: [0.5, 0.5, 0.4, 0.7, 1, 0.5, 0.5],
}

const league = existsSync(file) && !options.fresh ? JSON.parse(readFileSync(file, 'utf8')) : { seed: Number(options.seed), turn: 0, born: 0, games: 0, kinds: {}, old: [] }
/** Chance from a seed kept in the file, so that the same start gives the same league. */
const luck = () => {
  league.seed = (league.seed + 0x6d2b79f5) | 0
  let t = Math.imul(league.seed ^ (league.seed >>> 15), 1 | league.seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const round = (x) => Math.round(Math.min(1, Math.max(0, x)) * 100) / 100
const some = (list) => list[Math.floor(luck() * list.length)]
const mindOf = ({ name, traits }) => ({ ...SKILL, name, traits: Object.fromEntries(TRAITS.map((trait, i) => [trait, traits[i]])) })
const born = (traits, from) => ({ name: `${from}-${++league.born}`, from, traits, won: 0, sets: 0, did: {}, rounds: 0, plays: 0 })

/** How somebody plays, from what it did. */
const waysOf = ({ did, rounds }) => ({
  discards: (did.discards ?? 0) / rounds,
  attacks: (did.attacks ?? 0) / rounds,
  tarots: (did.tarots ?? 0) / rounds,
  big: ['flush', 'straight', 'straight-flush', 'royal-flush', 'four-of-a-kind'].reduce((sum, hand) => sum + (did[hand] ?? 0), 0) / Math.max(1, did.plays ?? 1),
})
const LINES = { discards: [1.75, 2.0], attacks: [0.24, 0.36], big: [0.3, 0.36] }
const WORDS = { discards: ['holds on', 'discards', 'discards a lot'], attacks: ['leaves others alone', 'attacks', 'attacks a lot'], big: ['small hands', 'mixed hands', 'big hands'] }
const kindOf = (player) => {
  const ways = waysOf(player)
  return Object.entries(LINES).map(([what, [low, high]]) => WORDS[what][ways[what] < low ? 0 : ways[what] < high ? 1 : 2]).join(', ')
}
const shareOf = ({ won, sets }) => won / Math.max(1, sets)

function save() {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(league, null, 1))
}
function show() {
  const list = Object.entries(league.kinds).sort((a, b) => shareOf(b[1]) - shareOf(a[1]))
  console.log(`after ${league.turn} rounds of the league and ${league.games} games`)
  for (const [kind, player] of list) {
    const { discards, attacks, tarots, big } = waysOf(player)
    const error = 98 / Math.sqrt(player.sets * 2)
    console.log(`${(shareOf(player) * 100).toFixed(1).padStart(5)}% ±${error.toFixed(1)} ${kind.padEnd(46)} ${TRAITS.map((trait, i) => `${trait} ${player.traits[i]}`).join(', ')} | discards ${discards.toFixed(2)}, attacks ${attacks.toFixed(2)}, Tarots ${tarots.toFixed(2)}, big hands ${(big * 100).toFixed(0)}%`)
  }
}
if (options.show) {
  show()
  process.exit(0)
}

const out = await built()
const { run, end } = crew(out, Number(options.cores))
const stop = Date.now() + Number(options.minutes) * 60_000
let saved = Date.now()
const SETS = Number(options.sets)
if (league.turn === 0) league.newcomers = Object.entries(START).map(([from, traits]) => born(traits, from))

while (Date.now() < stop) {
  const elite = Object.values(league.kinds)
  const fresh = league.newcomers ?? []
  league.newcomers = []
  while (fresh.length < Number(options.breed)) {
    // Now and then somebody quite new. Otherwise a mix of two good ones, changed a little.
    if (elite.length < 2 || luck() < 0.15) {
      fresh.push(born(TRAITS.map(() => round(luck())), 'new'))
      continue
    }
    const [a, b] = [some(elite), some(elite)]
    fresh.push(born(a.traits.map((trait, i) => round((luck() < 0.7 ? trait : b.traits[i]) + (luck() < 0.5 ? (luck() - 0.5) * 0.5 : 0))), a.from))
  }
  const players = [...elite, ...fresh]
  const opponents = [mindOf(born(START.even, 'even')), some(players), some(players), some(players), ...(league.old.length > 0 ? [some(league.old), some(league.old)] : [])].map((each) => ('skill' in each || 'ahead' in each ? each : mindOf(each)))
  opponents.push('simple')
  if (league.turn % 5 === 0) opponents.push('random')
  const first = 1_000_000 + league.turn * 1000
  const jobs = []
  players.forEach((player, p) => opponents.forEach((other, o) => {
    const rival = typeof other === 'string' ? other : { ...other, name: 'rival' }
    jobs.push({ id: jobs.length, p, who: [{ ...mindOf(player), name: 'me' }, rival], from: first + o * 50, to: first + o * 50 + SETS })
  }))
  let next = 0
  await run(() => (next < jobs.length ? jobs[next++] : null), ({ id, all }) => {
    const player = players[jobs[id].p]
    const { me } = all
    player.won += me.sum
    player.sets += me.sets
    player.rounds += me.rounds
    league.games += me.games
    for (const [what, count] of Object.entries(me.did)) player.did[what] = (player.did[what] ?? 0) + count
  })
  // Sorted anew, since with more games it becomes clearer how somebody plays.
  league.kinds = {}
  for (const player of players) {
    const kind = kindOf(player)
    const there = league.kinds[kind]
    // Somebody who has proved itself over many games is not pushed out by a few lucky ones.
    const sure = (each) => shareOf(each) - 0.5 / Math.sqrt(each.sets * 2)
    if (!there || sure(player) > sure(there)) league.kinds[kind] = player
  }
  league.turn++
  if (league.turn % 6 === 0) league.old = [...league.old, { ...some(Object.values(league.kinds)), did: {} }].slice(-12)
  if (Date.now() - saved > 60_000) {
    save()
    saved = Date.now()
  }
}
await end()
save()
show()
