import type { Mine, No, OtherPage, Refusal } from '../../profile/signing'
import { isNobody } from './face'
import { addPlace, changePlace, forgetPlace, furnish, keepPass, me, passOf } from './here'
import { NotYours, post } from './server'
import { goOnSending } from './store'

/* Everything that has to do with usernames and passcodes: what is asked of the server, and what this device then knows. A passcode is never kept. */

/** `offline`: no answer at all. */
export type Trouble = Refusal | { no: 'offline' }
export const isTrouble = (reply: object): reply is Trouble => 'no' in reply
async function asks<Reply extends object>(path: string, body: object): Promise<Reply | Trouble> {
  try {
    return await post<Reply | Refusal>(path, body)
  } catch (error) {
    return { no: error instanceof NotYours ? 'closed' : 'offline' }
  }
}

export const isFree = (username: string) => asks<{ free?: true }>('/free', { username })
/** A username and a passcode for one that has none. A new profile is brought along first. */
export async function takeUsername(id: string, username: string, passcode: string) {
  const here = await asks<{ profiles: Mine[] }>('/here', { bring: [{ id }] })
  if (isTrouble(here)) return here
  const mine = here.profiles.find((each) => each.id === id)
  if (!mine) return { no: 'full' } as Trouble
  const reply = await asks<{ recovery: string }>('/username', { id, username, passcode })
  if (!isTrouble(reply)) addPlace({ ...mine, username })
  return reply
}

interface Came {
  profile: Mine
  pass: string | null
  recovery?: string
}
async function comesIn<Reply extends Came>(reply: Reply | Trouble) {
  if (!isTrouble(reply)) {
    if (reply.profile.id !== me() && isNobody()) {
      await asks('/here', { drop: me() })
      forgetPlace(me())
    }
    addPlace(reply.profile)
    furnish(reply.profile)
    keepPass(reply.profile.id, reply.pass)
  }
  return reply
}
export const signIn = async (username: string, passcode: string) => comesIn(await asks<Came>('/sign-in', { username, passcode }))
export const isRightCode = (username: string, code: string) => asks<object>('/recover', { username, code })
export const recover = async (username: string, code: string, passcode: string) => comesIn(await asks<Came & { recovery: string }>('/recover', { username, code, passcode }))

/** For who is always asked. */
export async function openWith(id: string, passcode: string) {
  const reply = await asks<{ pass: string }>('/open', { id, passcode })
  if (!isTrouble(reply)) {
    keepPass(id, reply.pass)
    goOnSending()
  }
  return reply
}
export async function changePasscode(id: string, passcode: string, old?: string) {
  const reply = await asks<{ pass: string | null }>('/passcode', { id, pass: passOf(id), passcode, old })
  if (!isTrouble(reply)) keepPass(id, reply.pass)
  return reply
}
export const recoveryOf = (id: string) => asks<{ recovery: string }>('/recovery', { id, pass: passOf(id) })
export async function askAlways(id: string, isOn: boolean) {
  const reply = await asks<{ pass: string | null }>('/always', { id, pass: passOf(id), isOn })
  if (isTrouble(reply)) return reply
  keepPass(id, reply.pass)
  changePlace(id, { isAlwaysAsked: isOn })
  return reply
}
export const pageOf = (username: string) => asks<OtherPage>('/page', { username })

/** Minutes and seconds, or hours when it is long. */
export function waitFor(until: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((until - now) / 1000))
  if (seconds >= 3600) return `${Math.ceil(seconds / 3600)} hours`
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
const WORDS: Record<Exclude<No, 'locked'> | 'offline', string> = {
  taken: 'Somebody has that one already',
  name: 'At least 3 letters',
  passcode: 'Six digits',
  wrong: 'That is not right',
  full: 'There is no room for another profile on this device',
  has: 'This profile has a username already',
  closed: 'This is not possible right now',
  offline: 'No connection right now. Try again in a moment.',
}
export const inWords = ({ no, ...rest }: Trouble, now: number) => (no === 'locked' ? `Too many wrong tries. Wait ${waitFor((rest as Refusal).until ?? now, now)}.` : WORDS[no])
