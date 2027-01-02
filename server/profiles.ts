import { DurableObject } from 'cloudflare:workers'
import type { Game } from '../src/data'
import type { Person } from '../src/engine/people'
import { answered, newAccount, reported, upToDate, type Account, type Reply } from '../src/profile/account'
import { bringsOf, type Brings } from '../src/profile/brings'
import { dressed } from '../src/profile/colors'
import { pagesOf } from '../src/profile/page'
import type { Answer, Ask } from '../src/profile/profile'
import { lockOf } from '../src/profile/safe'
import type { Home } from '../src/profile/signing'
import type { Base } from '../src/online/base'

/*
 * Profiles, as far as they belong to Cloudflare: each is a Durable Object of its own, found by a long random number. It stores
 * everything in one piece, so that a purchase is kept with all its cards or not at all. What happens in it is in `src/profile/`,
 * and who may use it is decided before anybody comes here: `src/profile/signing.ts`.
 */

export interface ProfileEnv {
  PROFILE: DurableObjectNamespace<Profile>
  CODE: DurableObjectNamespace<Code>
  DB: Base
  /** Made by `npm run secrets`, and known to nobody. */
  SAFE?: string
}

/** From 0 up to, but not including, 1, from real luck. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
const today = (now: number) => Math.floor(now / 864e5)

export class Profile extends DurableObject<ProfileEnv> implements Home {
  private account: Account | null = null

  constructor(ctx: DurableObjectState, env: ProfileEnv) {
    super(ctx, env)
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<Account>('account')
      this.account = stored ? upToDate(stored) : null
    })
  }
  /** Nothing that came of it is told to anybody before it is stored: Cloudflare holds every answer back until then. */
  private keep(account: Account) {
    if (account === this.account) return
    this.account = account
    void this.ctx.storage.put('account', account)
  }

  async isNew(): Promise<boolean> {
    return this.account === null
  }
  async isOpenedBy(secret: string): Promise<boolean> {
    const lock = await lockOf(secret)
    if (!this.account) this.keep(newAccount(lock, Date.now(), today(Date.now())))
    return this.account!.lock === lock
  }
  /** What a device asks for that may use this profile. */
  async answer(letter: Parameters<Home['answer']>[0], username: string | null): Promise<Reply> {
    if (!this.account) this.keep(newAccount('', Date.now(), today(Date.now())))
    if (username && this.account!.username !== username) this.keep({ ...this.account!, username })
    const [next, reply] = answered(this.account!, letter, Date.now(), chance)
    this.keep(next)
    return reply
  }
  async page() {
    return this.account && pagesOf(this.account.profile, true)
  }
  async dressed(person: Person): Promise<Person> {
    return dressed(person, this.account?.profile ?? { colors: [], color: null })
  }

  /** From a room: a game somebody has played there. Null if there is no such profile, so that the room can forget it. */
  async report(report: string, ask: Ask): Promise<{ answer: Answer } | null> {
    if (!this.account) return null
    const [next, answer] = reported(this.account, report, ask, Date.now())
    this.keep(next)
    return { answer }
  }
  /** From a room: the deck somebody plays with, if it is ready, and the looks of their cards. Null if there is no such profile. */
  async brings(game: Game): Promise<Brings | null> {
    return this.account && { ...bringsOf(this.account.profile, game), ...(this.account.username && { username: this.account.username }) }
  }
}

/** Codes for another device, from before A 1.0. None is made any more, and Cloudflare would throw away more than these with the class. */
export class Code extends DurableObject<ProfileEnv> {
  async alarm() {
    await this.ctx.storage.deleteAll()
  }
}
