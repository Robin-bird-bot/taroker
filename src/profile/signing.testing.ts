import { generateKeyPairSync } from 'node:crypto'
import type { Person } from '../engine/people'
import { newBase } from '../online/base.testing'
import { answered, newAccount, type Account } from './account'
import { dressed } from './colors'
import { pagesOf } from './page'
import { lockOf } from './safe'
import { newStreet } from './line.testing'
import { tellFriend, tellWeek, type PushTools } from './push'
import { lineOf, profilesAt, type Home, type Tools } from './signing'
import type { FromLobby } from '../online/messages'

/** Made anew for every test. */
const own = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' })
export const PUSH = [own.x, own.y, own.d].join('.')
/** The server's side of profiles with the same rules, kept only as long as a test runs. */
export function newOffice(now = () => Date.now(), chance: () => number = Math.random) {
  const base = newBase()
  /** The makers of browsers, and what arrives there. Whoever has moved away answers with 410. */
  const post = { sent: [] as { address: string; headers: Record<string, string> }[], gone: new Set<string>(), isDown: false, wakes: null as number | null }
  const pushTools = (): PushTools => ({
    db: base.db,
    secret: PUSH,
    now: now(),
    async fetch(address, letter) {
      if (post.isDown) throw new Error('No connection')
      post.sent.push({ address, headers: letter.headers as Record<string, string> })
      return { status: post.gone.has(address) ? 410 : 201 }
    },
  })
  /** What is still on its way. Nobody waits for it. */
  let onItsWay: Promise<void> = Promise.resolve()
  const street = newStreet(base.db, now, (to, username) => void (onItsWay = onItsWay.then(() => tellFriend(pushTools(), to, username))))
  /** The list of open tables: the password of each. */
  const tables = new Map<string, string>()
  const visit = async (room: string, password: unknown): Promise<FromLobby> => (!tables.has(room) ? { type: 'closed', why: 'gone' } : tables.get(room) && tables.get(room) !== password ? { type: 'closed', why: 'password' } : { type: 'enter', id: room })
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
    refreshed: () => street.at(id).lines.refreshed(),
    invited: (...what) => street.at(id).lines.invited(...what),
    roomNow: () => street.at(id).lines.roomNow(),
    signedOut: async (device) => street.at(id).lines.signedOut(device),
  })
  const secret: { now: string | undefined } = { now: 'a secret that only this test has' }
  const tools = (): Tools => ({ db: base.db, secret: secret.now, push: PUSH, wakeBy: async (time) => void (post.wakes = Math.min(time, post.wakes ?? Infinity)), home, visit, now: now() })
  const handle = (path: string, request: Request) => profilesAt(path, request, tools())
  /** An app opens its line. Null: this profile is not theirs. */
  const connect = async (request: Request) => {
    const who = await lineOf(request, tools())
    return who && street.connect(who.id, who.username, who.device)
  }
  /** The alarm of the list of tables. */
  const sunday = async () => void (post.wakes = await tellWeek(pushTools()))
  return { base, accounts, secret, street, tables, handle, connect, post, sunday, arrived: () => onItsWay }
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
