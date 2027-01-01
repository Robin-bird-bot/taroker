// Keeps the computer players as they are now, to play against later: node tools/warot/keep.mjs <file.mjs> [copy of the project]
import { join, resolve } from 'node:path'
import { older } from './crew.mjs'

const [, , file, copy = join(import.meta.dirname, '../..')] = process.argv
await older(resolve(copy), resolve(file))
console.log('Kept as', resolve(file))
