// Makes the secrets of the server and hands them over without ever showing them.
//   npm run secrets                 what the server does not have yet
//   npm run secrets -- --local      the same for trying things out on this computer, in .dev.vars, which git does not know
// One that is there is never replaced: every passcode was marked with it, and none would be right any more. docs/ONLINE.md
import { execFileSync } from 'node:child_process'
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const wrangler = (args, input) => execFileSync('npx', ['wrangler', ...args], { cwd: root, encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] })
/** What each is for, and how it is made. */
const SECRETS = {
  // Passcodes are marked and recovery codes are locked away with it.
  SAFE: () => randomBytes(32).toString('hex'),
  // Notifications are signed with it (VAPID). Three numbers: the first two are what every browser is told, the last one is the secret.
  PUSH: () => {
    const { x, y, d } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' })
    return [x, y, d].join('.')
  },
}

if (process.argv.includes('--local')) {
  const file = join(root, '.dev.vars')
  const before = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const missing = Object.keys(SECRETS).filter((name) => !before.split('\n').some((line) => line.startsWith(`${name}=`)))
  writeFileSync(file, before + missing.map((name) => `${name}=${SECRETS[name]()}\n`).join(''), { mode: 0o600 })
  say(missing)
} else {
  const there = JSON.parse(wrangler(['secret', 'list', '--format', 'json'])).map(({ name }) => name)
  const missing = Object.keys(SECRETS).filter((name) => !there.includes(name))
  for (const name of missing) wrangler(['secret', 'put', name], SECRETS[name]())
  say(missing)
}
function say(made) {
  console.log(made.length > 0 ? `Made and handed over: ${made.join(', ')}` : 'Everything is there already. Nothing was changed.')
}
