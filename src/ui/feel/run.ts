import { settings } from '../settings'

/*
 * The clock every effect runs on. Effects are decoration: the game has already moved on when they start, so any
 * of them can be cut short at any moment. Stopping ends everything at once and leaves nothing behind.
 */

/** Whether the device asks for less movement. */
export const wantsStillness = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 2 is everything, 1 is calm, 0 is none: results appear at once. */
export const level = (): 0 | 1 | 2 => (wantsStillness() ? 0 : ({ full: 2, calm: 1, off: 0 } as const)[settings().effects])
let hurried = 1
/** The game has gone on in the meantime, so what is shown has to catch up. */
export const hurry = (on: boolean) => void (hurried = on ? 1.8 : 1)
export const speed = () => ({ slow: 0.7, normal: 1, fast: 1.6 })[settings().speed] * hurried

/** What a wait throws when its show has been stopped. */
export const STOPPED = Symbol('stopped')

/** Goes up each time everything is stopped, so older effects know they are over. */
let run = 0
let skipping = false
const waiting = new Set<() => void>()
const cleanups = new Set<() => void>()
/** Things put on screen only for an effect. */
const props = new Set<HTMLElement>()

export const isSkipping = () => skipping
/** How long something lasts, in milliseconds, at the chosen speed. */
export const lasting = (ms: number) => ms / speed()

/** Waits. Ends early when the player skips, and throws `STOPPED` when the show is stopped. */
export function nap(ms: number): Promise<void> {
  const mine = run
  return new Promise((done, stop) => {
    const end = () => {
      clearTimeout(timer)
      waiting.delete(end)
      if (mine === run) done()
      else stop(STOPPED)
    }
    const timer = setTimeout(end, skipping ? 0 : lasting(ms))
    waiting.add(end)
  })
}

/** Something is being shown that makes no sound: see `inSecret` in sound.ts. */
let silent = 0
export const isSilent = () => silent > 0
/** Runs something without a sound, until it is done or until what it gives back has ended. */
export async function silently<Out>(act: () => Out | Promise<Out>): Promise<Out> {
  silent++
  try {
    return await act()
  } finally {
    silent--
  }
}

/** Does something a little later, unless everything has been stopped by then. Whatever belongs to something silent is silent too. */
export function later(ms: number, act: () => void) {
  const mine = run
  const wasSilent = isSilent()
  const due = () => {
    if (mine !== run) return
    if (!wasSilent) return act()
    silent++
    try {
      act()
    } finally {
      silent--
    }
  }
  setTimeout(due, skipping ? 0 : lasting(ms))
}
/** Whether the show this was made in is still going. */
export function alive() {
  const mine = run
  return () => mine === run
}

/** Starts something without waiting for it. */
export const begin = (show: Promise<unknown>) =>
  void show.catch((error: unknown) => {
    if (error !== STOPPED) console.error(error)
  })

/** An element that only exists for an effect. It goes when the effect is stopped. */
export function prop(className: string, parent: HTMLElement | null = document.body, tag = 'div'): HTMLElement {
  const element = document.createElement(tag)
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  return hold(element, parent)
}
export function hold<T extends HTMLElement>(element: T, parent: HTMLElement | null = document.body): T {
  props.add(element)
  parent?.append(element)
  return element
}
export function drop(...elements: HTMLElement[]) {
  for (const element of elements) {
    props.delete(element)
    element.remove()
  }
}

// ---------- Changes to things React draws ----------

const dressed = new Map<HTMLElement, Record<string, string>>()
/** Changes how something on the table looks for as long as an effect lasts. Only use styles React does not set on it. */
export function dress(element: HTMLElement, styles: Record<string, string>) {
  const before = dressed.get(element) ?? {}
  for (const [name, value] of Object.entries(styles)) {
    before[name] ??= element.style.getPropertyValue(name)
    element.style.setProperty(name, value)
  }
  dressed.set(element, before)
}
export function undress(...elements: HTMLElement[]) {
  for (const element of elements) {
    for (const [name, value] of Object.entries(dressed.get(element) ?? {})) element.style.setProperty(name, value)
    dressed.delete(element)
  }
}
/** Puts everything inside something back as React drew it: no effect still holds it anywhere else. */
export function settle(root: Element | null) {
  undress(...[...dressed.keys()].filter((element) => !root || !element.isConnected || root.contains(element)))
  const ownsItself = (target: Element | null) => target !== null && [...props].some((element) => element.contains(target))
  for (const animation of root?.getAnimations({ subtree: true }) ?? []) {
    if (animation instanceof CSSAnimation || animation instanceof CSSTransition) continue
    // Something that is only there for an effect tidies itself up when it is done.
    if (!ownsItself((animation.effect as KeyframeEffect).target)) animation.cancel()
  }
}

/** Runs when everything is stopped. For the drawing code to clear its own lists. */
export const onStop = (cleanup: () => void) => void cleanups.add(cleanup)

/** Runs when the player skips to the end. For what cannot jump there by itself. */
const skips = new Set<() => void>()
export const onSkip = (cleanup: () => void) => void skips.add(cleanup)

/** Ends every effect: leaving, turning the phone, a new game. */
export function stopShows() {
  run++
  skipping = false
  for (const end of [...waiting]) end()
  drop(...props)
  for (const cleanup of cleanups) cleanup()
}

/** Jumps to the end of what is playing. The show itself says when that is over. */
export function skipShow() {
  if (skipping) return
  skipping = true
  for (const cleanup of skips) cleanup()
  for (const end of [...waiting]) end()
  for (const element of props) {
    for (const animation of element.getAnimations({ subtree: true })) {
      // One that repeats for ever has no end to jump to.
      if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish()
    }
  }
}
export const skipDone = () => void (skipping = false)

/** Lets a press anywhere jump to the end, for as long as `show` runs. */
export async function skippable<T>(show: () => Promise<T>): Promise<T> {
  const key = (event: KeyboardEvent) => {
    if (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Escape') return
    skipShow()
    // The space bar then does nothing else, unless it presses a button.
    if (event.key === ' ' && !(event.target instanceof Element && event.target.closest('button'))) event.preventDefault()
  }
  // The press that started it is over once the next frame is drawn.
  const listen = setTimeout(() => {
    window.addEventListener('pointerdown', skipShow, true)
    window.addEventListener('keydown', key, true)
  }, 30)
  try {
    return await show()
  } finally {
    clearTimeout(listen)
    window.removeEventListener('pointerdown', skipShow, true)
    window.removeEventListener('keydown', key, true)
    skipDone()
  }
}

/** An animation at the chosen speed. */
export const move = (element: Element, frames: Keyframe[] | PropertyIndexedKeyframes, ms: number, { delay = 0, ...more }: KeyframeAnimationOptions = {}) =>
  element.animate(frames, { duration: lasting(ms), delay: lasting(Number(delay)), ...more })
/** One frame for each step from 0 to 1. */
export const frames = (at: (k: number) => Keyframe, steps = 18): Keyframe[] => Array.from({ length: steps + 1 }, (_, i) => at(i / steps))
export const mix = (from: number, to: number, k: number) => from + (to - from) * k
/** Starts and ends gently. */
export const soft = (k: number) => k * k * (3 - 2 * k)
/** Along a curve from one number to another that bends toward a third. */
export const bend = (from: number, by: number, to: number, k: number) => (1 - k) * (1 - k) * from + 2 * k * (1 - k) * by + k * k * to
