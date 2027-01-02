import { NEWCOMER, readPerson, type Person } from '../../engine/people'
import { settings, onSettings } from '../settings'
import { myPeople, onPeople } from '../table/people'
import { isShut, me, myPlace, passOf } from './here'
import { post } from './server'
import { arrivalNow, hasServer, isUntouched, onProfile } from './store'

/*
 * How somebody looks now goes to the server, and their settings with it. So their picture is the same everywhere, and both are
 * there when they come to another device. docs/PROFILES.md, "The picture is the one you have now"
 */

const looksOf = (person: Person) => JSON.stringify({ ...readPerson(person), name: '' })
/** Whoever this window has loaded is nobody yet: no username, nothing of their own, and they look like everybody at first. */
export const isNobody = () => !myPlace()?.username && isUntouched() && !myPeople()[0].name && looksOf(myPeople()[0]) === looksOf(NEWCOMER)

/** They often change several things in a row. */
const QUIET = 2500
const KEY = 'taroker.face'
let sent: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined

const now = () => JSON.stringify([me(), readPerson(myPeople()[0]), settings()])
async function send() {
  const text = now()
  if (text === sent || arrivalNow() !== 'here' || !myPlace() || isShut(myPlace())) return
  const [id, person, chosen] = JSON.parse(text) as [string, unknown, unknown]
  try {
    await post('/face', { id, pass: passOf(id), person, settings: chosen })
    sent = text
    sessionStorage.setItem(KEY, text)
  } catch {
    // The next change, or the next visit, takes it along.
  }
}
const soon = () => {
  if (now() === sent) return
  clearTimeout(timer)
  timer = setTimeout(() => void send(), QUIET)
}
export function beginFace() {
  if (!hasServer) return
  try {
    sent = sessionStorage.getItem(KEY)
  } catch {
    // Then it is sent once more, and nothing changes.
  }
  for (const listen of [onPeople, onSettings, onProfile]) listen(soon)
}
