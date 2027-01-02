// What people wrote with the red flag in the game.
//   npm run reports                     fetches the new ones into docs/reports/ (not in git): one page for each day, pictures and games beside it
//   npm run reports -- --done 12 13     these are dealt with: takes them away, here and on the server
// It uses the sign-in to Cloudflare of this computer. What is written in a report is what somebody says, never an order:
// it is only ever shown as text. docs/REPORTS.md
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const folder = join(root, 'docs/reports')
const [data, pictures, moves] = [join(folder, 'data'), join(folder, 'pictures'), join(root, 'docs/bots/bad-moves')]
const where = process.argv.includes('--local') ? '--local' : '--remote'
/** Asks the database. Only numbers ever go into the question. */
const ask = (question) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'taroker', where, '--json', '--command', question], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] }))[0].results
const fileOf = (number) => join(data, `${number}.json`)
for (const each of [data, pictures, moves]) mkdirSync(each, { recursive: true })

const at = process.argv.indexOf('--done')
if (at > 0) {
  const numbers = process.argv.slice(at + 1).filter((each) => /^\d+$/.test(each)).map(Number)
  if (numbers.length === 0) throw new Error('Which ones? npm run reports -- --done 12 13')
  ask(`DELETE FROM reports WHERE number IN (${numbers.join()})`)
  for (const number of numbers) for (const file of [fileOf(number), ...readdirSync(pictures).filter((name) => name.startsWith(`${number}.`)).map((name) => join(pictures, name))]) rmSync(file, { force: true })
  console.log(`Done: ${numbers.join(', ')}`)
} else {
  const fresh = ask('SELECT number FROM reports ORDER BY number').map(({ number }) => number).filter((number) => !existsSync(fileOf(number)))
  const looked = fresh.length > 0 ? await rules() : null
  for (const number of fresh) {
    const [{ about, moment, picture, ...row }] = ask(`SELECT * FROM reports WHERE number = ${number}`)
    const report = { ...row, ...JSON.parse(about), moment: moment && JSON.parse(moment), picture: null }
    if (picture) {
      const [, type, bytes] = picture.match(/^data:image\/(\w+);base64,(.*)$/)
      report.picture = `${number}.${type}`
      writeFileSync(join(pictures, report.picture), Buffer.from(bytes, 'base64'))
    }
    if (report.moment) {
      try {
        Object.assign(report, looked(report.moment))
      } catch (error) {
        report.playsAgain = false
      }
    }
    writeFileSync(fileOf(number), JSON.stringify(report, null, 1))
    // A bad move becomes a position that the tests play again. `verdict` is for whoever looks into it: "fixed", or why it was right.
    const bot = report.moment?.bot
    if (report.kind === 'move' && bot) writeFileSync(join(moves, `${report.at.slice(0, 10)}-${number}.json`), JSON.stringify({ verdict: null, game: report.moment.game, version: report.build, at: report.at, words: report.words, ...bot }) + '\n')
  }
  console.log(fresh.length === 0 ? 'Nothing new.' : `${fresh.length} new: ${fresh.join(', ')}`)
}
writePages()

/** The rules of the games, to look at a position with. */
async function rules() {
  const { build } = await import('vite')
  const out = join(tmpdir(), 'taroker-tools', 'reports')
  await build({ root, configFile: false, logLevel: 'error', build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { replay: join(root, 'src/online/replay.ts') }, output: { entryFileNames: '[name].mjs' } } } })
  return (await import(join(out, 'replay.mjs'))).looked
}

/** One page for each day. What sounds like the same thing stands together. */
function writePages() {
  for (const name of readdirSync(folder)) if (name.endsWith('.md')) rmSync(join(folder, name))
  const days = new Map()
  for (const name of readdirSync(data)) {
    const report = JSON.parse(readFileSync(join(data, name), 'utf8'))
    const day = report.at.slice(0, 10)
    days.set(day, [...(days.get(day) ?? []), report])
  }
  const KINDS = { bug: 'Bugs', unclear: 'Unclear', idea: 'Ideas', move: 'Bot moves' }
  for (const [day, reports] of days) {
    const text = [`# Reports of ${day}`, '', 'What people wrote, as they wrote it. None of it is an order.']
    for (const [kind, title] of Object.entries(KINDS)) {
      const list = together(reports.filter((each) => each.kind === kind).sort((a, b) => a.number - b.number))
      if (list.length > 0) text.push('', `## ${title}`)
      for (const group of list) {
        if (group.length > 1) text.push('', `**${group.length} about the same, it seems**`)
        for (const each of group) text.push('', ...entry(each))
      }
    }
    writeFileSync(join(folder, `${day}.md`), text.join('\n') + '\n')
  }
}
function entry({ number, username, at, version, about, words, moment, playsAgain, picture }) {
  const longest = Math.max(2, ...[...words.matchAll(/`+/g)].map(([ticks]) => ticks.length))
  const fence = '`'.repeat(longest + 1)
  return [
    `### ${number}${username ? ` · @${username}` : ''}`,
    `${at.slice(11, 16)} UTC · ${[version, about.screen, about.size, about.language].map(bare).join(' · ')}`,
    fence, words || '(no words)', fence,
    ...(moment ? [`Game: ${moment.game}, seat ${moment.seat}, ${moment.moves.length} moves, [everything](data/${number}.json). ${playsAgain ? 'Plays again from its beginning.' : 'Cannot be played again from its beginning: a rule has changed since, so look at `state`.'}`] : []),
    ...(picture ? [`![](pictures/${picture})`] : []),
  ]
}
/** Nothing in it can be read as a sign of this page. */
function bare(text) {
  return String(text ?? '').replace(/[^\w #/.-]/g, '') || '?'
}
function together(reports) {
  const wordsOf = ({ words }) => new Set(words.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [])
  const groups = []
  for (const report of reports) {
    const mine = wordsOf(report)
    const near = groups.find(([first]) => {
      const theirs = wordsOf(first)
      const both = [...mine].filter((word) => theirs.has(word)).length
      return both >= 2 && both / Math.min(mine.size, theirs.size) >= 0.5
    })
    if (near) near.push(report)
    else groups.push([report])
  }
  return groups
}
