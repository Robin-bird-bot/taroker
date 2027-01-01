// Writes down what both players own at the beginning of each round, in whole games, and who won:
//   node tools/warot/holdings.mjs <file> <games> [first game] [level] [care]
import { createWriteStream } from 'node:fs'
import { crew } from './crew.mjs'

const [, , file, games, first = '0', level = 'hard', care = '3'] = process.argv
const { playAll, stop } = await crew('holdings')
const jobs = Array.from({ length: +games }, (_, i) => ({ seed: 77_000_003 + (+first + i) * 6271, holdings: true, all: [0, 1].map((seat) => ({ name: `${seat}`, level, mind: { care: +care } })) }))
const out = createWriteStream(file, { flags: 'a' })
let done = 0
await playAll(jobs, ({ seed }, { owned }) => {
  out.write(JSON.stringify({ seed, owned }) + '\n')
  if (++done % 250 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'games')
})
await stop()
out.end()
