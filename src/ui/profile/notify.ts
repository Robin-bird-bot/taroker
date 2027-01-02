import { useSyncExternalStore } from 'react'
import { onlineNow } from '../online'
import { go, parseRoute } from '../router'
import { me, own, passOf, readText, writeText } from './here'
import { post } from './server'
import { arrivalNow, hasServer, onProfile } from './store'

/*
 * Notifications on this device, for the profile that plays here. Nothing is asked of the browser before somebody picks Notify.
 * What is sent, and when, is settled by the server: src/profile/push.ts. What is shown: public/sw.js
 */

interface Wanted {
  week: boolean
  friends: boolean
  /** What the server was last told, so that it is only told again when something is different. */
  told?: string
}
export type Kind = 'week' | 'friends'
const KEY = own('taroker.notify')
/** `home`: an iPhone or iPad where the game is not on the Home Screen yet, or its system is older than 16.4. */
export type Possible = 'yes' | 'home' | 'no'
export function possible(): Possible {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'yes'
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  return isApple ? 'home' : 'no'
}
/** Somebody has said no once. Only they can change that, in the browser. */
export const isRefused = () => possible() === 'yes' && Notification.permission === 'denied'

function load(): Wanted {
  try {
    const { week, friends, told } = (JSON.parse(readText('localStorage', KEY) ?? '{}') ?? {}) as Partial<Wanted>
    return { week: week === true, friends: friends === true, ...(typeof told === 'string' && { told }) }
  } catch {
    return { week: false, friends: false }
  }
}
let wanted = load()
let shown = wanted
const listeners = new Set<() => void>()
function change(next: Wanted) {
  wanted = next
  writeText('localStorage', KEY, JSON.stringify(wanted))
  tell()
}
/** Without the permission nothing comes, whatever was picked once. */
function tell() {
  const may = possible() === 'yes' && Notification.permission === 'granted'
  shown = { week: may && wanted.week, friends: may && wanted.friends }
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useNotify = () => useSyncExternalStore(subscribe, () => shown, () => shown)

/** How long the browser may take. Some never answer, for example when their maker cannot be reached. */
const SLOW = 20_000
const inTime = <Thing>(work: Promise<Thing>) => Promise.race([work, new Promise<never>((_, fail) => setTimeout(() => fail(new Error('The browser did not answer.')), SLOW))])

async function subscription(): Promise<PushSubscription> {
  const at = await navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { scope: './' })
  await navigator.serviceWorker.ready
  const { key } = await post<{ key: string }>('/push/key', {})
  const there = await at.pushManager.getSubscription()
  const bytes = Uint8Array.from(atob(key.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
  if (there) {
    const known = there.options.applicationServerKey
    if (known && String(new Uint8Array(known)) === String(bytes)) return there
    // Made with another key, which nobody has any more.
    await there.unsubscribe()
  }
  return at.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
}
/** Tells the server what this device wants for this profile, if it does not know yet. */
async function send(): Promise<void> {
  const { week, friends } = wanted
  const address = week || friends ? (await inTime(subscription())).endpoint : null
  const zone = new Date().getTimezoneOffset()
  const told = JSON.stringify([week, friends, address, zone])
  if (told === wanted.told) return
  await post('/push/set', { id: me(), pass: passOf(me()), address, week, friends, zone })
  change({ ...wanted, told })
}

/** `refused`: the browser does not allow it. `failed`: it did not work this time. */
export type Outcome = 'done' | 'refused' | 'home' | 'no' | 'failed'
/** Called from a tap, because only then may a page ask for the permission. */
export async function notify(kind: Kind, isOn: boolean): Promise<Outcome> {
  const before = wanted
  if (isOn) {
    const can = possible()
    if (can !== 'yes') return can
    if ((await Notification.requestPermission()) !== 'granted') {
      tell()
      return 'refused'
    }
  } else if (!before[kind]) return 'done'
  change({ ...wanted, [kind]: isOn })
  try {
    await send()
    return 'done'
  } catch {
    // What is switched off stays off here, and the server hears of it at the next visit.
    if (isOn) change(before)
    return isOn ? 'failed' : 'done'
  }
}

/** Once, when the app begins. */
export function beginNotify() {
  if (!hasServer || possible() !== 'yes') return
  tell()
  // A tap on a notification, while the game is open.
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    const to = (data as { to?: unknown } | null)?.to
    // Nobody leaves a game with others by mistake.
    if (typeof to === 'string' && !onlineNow()?.news?.isPlaying) go(parseRoute(to))
  })
  // The address of a device can change, and so can the time zone.
  let isDone = false
  const check = () => {
    if (isDone || arrivalNow() !== 'here') return
    isDone = true
    if (wanted.told !== undefined || shown.week || shown.friends) void send().catch(() => {})
  }
  onProfile(check)
  check()
}
