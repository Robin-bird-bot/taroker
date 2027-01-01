// Games between computer players with characters made up by chance, to learn what each trait does:
//   node tools/warot/league.mjs <file> <games> [first game] [level] [bends]
// Every line says who played how and who won. traits.mjs reads them.
import { createWriteStream } from 'node:fs'
import { crew } from './crew.mjs'

const TRAITS = ['attack', 'draw', 'build', 'holdBack', 'protect', 'hunt', 'risk', 'saveMana', 'spendGems', 'bluff', 'swords', 'cups', 'wands', 'pentagrams', 'spells', 'items', 'cards']
const [, , file, games, first = '0', level = 'normal', bends = '0.02'] = process.argv
const { playAll, stop } = await crew('league')
let s = 99_991 + +first * 7
const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647)
// Half of them are in the middle about most things, so that what one trait does by itself can be seen as well.
const some = () => Object.fromEntries(TRAITS.map((name) => [name, rnd() < 0.5 ? 0.5 : Math.round(rnd() * 20) / 20]))
const jobs = Array.from({ length: +games }, (_, i) => ({ seed: 31_000_033 + (+first + i) * 9973, all: [0, 1].map((seat) => ({ name: `${seat}`, level, traits: some(), mind: { bends: +bends } })) }))
const out = createWriteStream(file, { flags: 'a' })
let done = 0
await playAll(jobs, ({ seed, all }, { champion, wins, habits }) => {
  out.write(JSON.stringify({ seed, traits: all.map(({ traits }) => traits), champion, wins, habits }) + '\n')
  if (++done % 250 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'games')
})
await stop()
out.end()
