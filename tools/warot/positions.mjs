// Gathers positions and what became of them: node tools/warot/positions.mjs <file> <games> [first game] [level]
import { createWriteStream, writeFileSync } from 'node:fs'
import { crew } from './crew.mjs'

const [, , file, games, first = '0', level = 'normal'] = process.argv
const { playAll, stop } = await crew('positions')
const styles = [{}, {}, {}, { attack: 0.9 }, { protect: 0.9 }, { holdBack: 0.9 }, { draw: 0.9 }, { hunt: 0.9 }, { build: 0.9 }]
const jobs = Array.from({ length: +games }, (_, i) => ({ seed: 9_000_011 + (+first + i) * 7919, positions: true, isPlain: i % 3 === 0, all: [0, 1].map((seat) => ({ name: `${seat}`, level, traits: styles[(i * (seat + 2) + seat) % styles.length], mind: { bends: 0.006, care: 4 } })) }))
const out = createWriteStream(file)
let [rows, width, done] = [0, 0, 0]
await playAll(jobs, (_, { rows: some }) => {
  if (some.length === 0) return
  width = some[0].length
  rows += some.length
  out.write(Buffer.from(Float32Array.from(some.flat()).buffer))
  if (++done % 200 === 0) console.log(new Date().toTimeString().slice(0, 5), done, 'games', rows, 'positions')
})
await stop()
out.end()
writeFileSync(`${file}.json`, JSON.stringify({ width, rows }))
console.log(rows, 'positions', width, 'numbers each')
