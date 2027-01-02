import type { Person } from '../engine/people'
import { newBase } from '../online/base.testing'
import { answered, newAccount, type Account } from './account'
import { dressed } from './colors'
import { pagesOf } from './page'
import { lockOf } from './safe'
import { profilesAt, type Home } from './signing'

/** The server's side of profiles with the same rules, kept only as long as a test runs. */
export function newOffice(now = () => Date.now(), chance: () => number = Math.random) {
  const base = newBase()
  const accounts = new Map<string, Account>()
  const day = () => Math.floor(now() / 864e5)
  const home = (id: string): Home => ({
    isNew: async () => !accounts.has(id),
    async isOpenedBy(secret) {
      const lock = await lockOf(secret)
      if (!accounts.has(id)) accounts.set(id, newAccount(lock, now(), day()))
      return accounts.get(id)!.lock === lock
    },
    async answer(letter, username) {
      const before = accounts.get(id) ?? newAccount('', now(), day())
      const [account, reply] = answered(username ? { ...before, username } : before, letter, now(), chance)
      accounts.set(id, account)
      return reply
    },
    page: async () => (accounts.has(id) ? pagesOf(accounts.get(id)!.profile, true) : null),
    dressed: async (person: Person) => dressed(person, accounts.get(id)?.profile ?? { colors: [], color: null }),
  })
  const secret: { now: string | undefined } = { now: 'a secret that only this test has' }
  const handle = (path: string, request: Request) => profilesAt(path, request, { db: base.db, secret: secret.now, home, now: now() })
  return { base, accounts, secret, handle }
}

/** A browser: it keeps its cookie, and nobody in it can read that. */
export function newDevice({ handle }: ReturnType<typeof newOffice>, address = '10.0.0.1') {
  const device = {
    cookie: '',
    /** The last answer as it came, with everything in it. */
    raw: '',
    status: 0,
    setCookie: '',
    async ask(path: string, body: unknown): Promise<Record<string, any>> {
      const answer = await handle(path, new Request(`https://taroker.test/api/profile${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': address, ...(device.cookie && { Cookie: `other=1; ${device.cookie}` }) } }))
      device.status = answer.status
      device.setCookie = answer.headers.get('Set-Cookie') ?? ''
      if (device.setCookie) device.cookie = device.setCookie.split(';')[0]
      device.raw = await answer.text()
      return answer.ok ? (JSON.parse(device.raw) as Record<string, any>) : {}
    },
  }
  return device
}
