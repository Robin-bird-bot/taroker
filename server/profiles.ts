import { DurableObject } from 'cloudflare:workers'
import { answered, isKey, LONGEST_LETTER, newAccount, readLetter, reported, upToDate, type Account } from '../src/profile/account'
import { CODE_LENGTH, CODE_TIME, mayTry, newCode, readCode, tried, worthOf, type Worth } from '../src/profile/move'
import type { Answer, Ask } from '../src/profile/profile'
import type { Deck } from '../src/profile/decks'
import type { Game } from '../src/data'

/*
 * Profiles, as far as they belong to Cloudflare: each is a Durable Object of its own, found by a long random number. It stores
 * everything in one piece, so that a purchase is kept with all its cards or not at all. What happens in it is in `src/profile/`.
 */

export interface ProfileEnv {
  PROFILE: DurableObjectNamespace<Profile>
  CODE: DurableObjectNamespace<Code>
}

const says = (status: number, text: string) => new Response(text, { status })
/** From 0 up to, but not including, 1, from real luck. */
const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
const today = (now: number) => Math.floor(now / 864e5)
/** Nobody can find out a secret from this. */
async function lockOf(secret: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export class Profile extends DurableObject<ProfileEnv> {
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
  /** The account, if the secret is right. It is made by the first one who comes. */
  private open(lock: string): Account | null {
    this.account ??= newAccount(lock, Date.now(), today(Date.now()))
    return this.account.lock === lock ? this.account : null
  }

  /** What a device asks for. Null if it has no business here. */
  async answer(letter: NonNullable<ReturnType<typeof readLetter>>) {
    const lock = await lockOf(letter.secret)
    const isNew = this.account === null
    const account = this.open(lock)
    if (!account) return null
    const [next, reply] = answered(account, letter, Date.now(), chance)
    if (isNew && next === account) void this.ctx.storage.put('account', account)
    this.keep(next)
    return reply
  }

  /** From a room: a game somebody has played there. Null if there is no such profile, so that the room can forget it. */
  async report(report: string, ask: Ask): Promise<{ answer: Answer } | null> {
    if (!this.account) return null
    const [next, answer] = reported(this.account, report, ask, Date.now())
    this.keep(next)
    return { answer }
  }

  /** From a room: the deck somebody plays with, and how many copies of each card they have beyond the first ones. */
  async deck(game: Game): Promise<{ deck: Deck | null; cards: Account['profile']['cards'] } | null> {
    if (!this.account) return null
    const { decks, cards } = this.account.profile
    const box = decks[game]
    return { deck: box?.decks[box.at] ?? null, cards }
  }

  // ---------- Another device ----------

  async isOpenedBy(secret: string): Promise<boolean> {
    return this.open(await lockOf(secret)) !== null
  }
  async worth(): Promise<Worth | null> {
    return this.account && worthOf(this.account.profile)
  }
  /** Until when this one has to wait before it can type a code. 0: it can. */
  async pausedUntil(): Promise<number> {
    return this.account && !mayTry(this.account.tries, Date.now()) ? this.account.tries.until : 0
  }
  async tried(isRight: boolean): Promise<number> {
    if (!this.account) return 0
    const tries = tried(this.account.tries, isRight, Date.now())
    this.keep({ ...this.account, tries })
    return tries.until
  }
}

/** What a code stands for. */
interface Ticket {
  id: string
  secret: string
  /** Name, character and colours, which only live on devices. */
  person: unknown
  until: number
}
/** A code for another device. It is gone after ten minutes, or once it was used. */
export class Code extends DurableObject<ProfileEnv> {
  private async now(): Promise<Ticket | null> {
    const ticket = await this.ctx.storage.get<Ticket>('ticket')
    return ticket && ticket.until > Date.now() ? ticket : null
  }
  /** False if somebody else has this code just now. */
  async make(ticket: Ticket): Promise<boolean> {
    if (await this.now()) return false
    await this.ctx.storage.put('ticket', ticket)
    await this.ctx.storage.setAlarm(ticket.until)
    return true
  }
  async look(): Promise<{ id: string } | null> {
    const ticket = await this.now()
    return ticket && { id: ticket.id }
  }
  async take(): Promise<Ticket | null> {
    const ticket = await this.now()
    if (ticket) await this.forget()
    return ticket
  }
  private async forget() {
    await this.ctx.storage.deleteAll()
    await this.ctx.storage.deleteAlarm()
  }
  alarm = () => this.forget()
}

const LONGEST_PERSON = 4000
/** Everything under /api/profile. */
export async function profiles(path: string, request: Request, env: ProfileEnv): Promise<Response> {
  const text = await request.text()
  let from: Record<string, unknown> | null = null
  try {
    if (text.length <= LONGEST_LETTER) from = JSON.parse(text)
  } catch {
    // Not something the game would send.
  }
  if (typeof from !== 'object' || from === null) return says(400, 'Not a letter')
  if (path === '') {
    const letter = readLetter(from)
    if (!letter) return says(400, 'Not a letter')
    const reply = await env.PROFILE.getByName(letter.id).answer(letter)
    return reply ? Response.json(reply) : says(403, 'Not yours')
  }
  const { id, secret } = from
  if (!isKey(id) || !isKey(secret) || !(await env.PROFILE.getByName(id).isOpenedBy(secret))) return says(403, 'Not yours')
  if (path === '/code') return makeCode(id, secret, from.person, env)
  if (path === '/join') return useCode(id, from.code, from.take === true, env)
  return says(404, 'Not found')
}
async function makeCode(id: string, secret: string, person: unknown, env: ProfileEnv): Promise<Response> {
  const until = Date.now() + CODE_TIME
  const known = JSON.stringify(person ?? null).length <= LONGEST_PERSON ? person : null
  for (let i = 0; i < 3; i++) {
    const code = newCode(crypto.getRandomValues(new Uint32Array(CODE_LENGTH)))
    if (await env.CODE.getByName(code).make({ id, secret, person: known, until })) return Response.json({ code, until })
  }
  return says(503, 'No code is free')
}
/** First it is only looked up, to say what is lost and what is there. With `take` it is used. */
async function useCode(id: string, typed: unknown, isTaken: boolean, env: ProfileEnv): Promise<Response> {
  const own = env.PROFILE.getByName(id)
  const until = await own.pausedUntil()
  if (until > 0) return Response.json({ no: 'pause', until })
  const code = readCode(typed)
  const found = code && (await env.CODE.getByName(code).look())
  if (!found) {
    const pause = await own.tried(false)
    return Response.json(pause > 0 ? { no: 'pause', until: pause } : { no: 'wrong' })
  }
  if (found.id === id) return Response.json({ no: 'same' })
  if (!isTaken) {
    await own.tried(true)
    return Response.json({ yours: await own.worth(), theirs: await env.PROFILE.getByName(found.id).worth() })
  }
  const ticket = await env.CODE.getByName(code!).take()
  return Response.json(ticket ? { id: ticket.id, secret: ticket.secret, person: ticket.person } : { no: 'wrong' })
}
