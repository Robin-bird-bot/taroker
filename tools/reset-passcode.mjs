// Somebody has lost their passcode and their recovery code, and you are sure that it is them:
//   npm run reset-passcode -- moonfox       shows a code for them, good for one day and for one use
// They type it under "Forgot it?" and choose a new passcode. It uses the sign-in to Cloudflare of this computer. docs/ONLINE.md
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const where = process.argv.includes('--local') ? '--local' : '--remote'
const username = process.argv.slice(2).find((each) => !each.startsWith('--'))?.replace(/^@/, '').toLowerCase()
// Nothing but letters, numbers, dots and lines ever gets into the question.
if (!username || !/^[a-z0-9_.]{3,16}$/.test(username)) {
  console.log('Whose? For example: npm run reset-passcode -- moonfox')
  process.exit(1)
}
const ask = (question) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'taroker', where, '--json', '--command', question], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }))[0].results

if (ask(`SELECT 1 FROM people WHERE username = '${username}'`).length === 0) {
  console.log(`Nobody is called @${username}.`)
  process.exit(1)
}
const { build } = await import('vite')
const out = join(tmpdir(), 'taroker-tools', 'passcodes')
await build({ root, configFile: false, logLevel: 'error', build: { ssr: true, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: { recovery: join(root, 'src/profile/recovery.ts'), safe: join(root, 'src/profile/safe.ts') }, output: { entryFileNames: '[name].mjs' } } } })
const { newRecovery, readRecovery } = await import(join(out, 'recovery.mjs'))
const { lockOf } = await import(join(out, 'safe.mjs'))
const code = newRecovery(crypto.getRandomValues(new Uint32Array(3)))
ask(`INSERT INTO resets (username, code, until) VALUES ('${username}', '${await lockOf(`${username} ${readRecovery(code)}`)}', ${Date.now() + 864e5}) ON CONFLICT (username) DO UPDATE SET code = excluded.code, until = excluded.until`)
ask(`DELETE FROM tries WHERE what = 'recovery ${username}'`)
console.log(`\nFor @${username}, until this time tomorrow:\n\n    ${code}\n\nThey type their username, then "Forgot it?", then this code.\n`)
