import { CHARACTERS, signOf } from '../../engine/people'
import { asset } from '../assets'
import { WHITE } from './particles'
import { drop, lasting, level, move, prop } from './run'
import { stage } from './stage'

/*
 * What a character does when they play a hand: they lean in to lay it down, and a little picture of their own pops up
 * beside them, rises and fades. As `emote` in design/feel/portraits.js, where all of these numbers come from.
 */

/** How far down they go, in pixels of their own picture. Each step takes `STEP` milliseconds. */
const LEAN = [1, 3, 5, 6, 6, 5, 3, 1, 0]
const STEP = 62
const STEPS = 29
/** The picture comes up a moment after they have begun to lean. */
const LATE = 3
/** On an upright phone it goes to the side of the character with more room: left or right, by character. */
const SIDES = 'lrllllrrlllllrrlrrllll'
/** Most of them sway. A dog and a sun hop, hearts beat, lightning jumps about, a star blinks. */
const WAYS: Record<number, 'hop' | 'beat' | 'zag' | 'blink'> = { 0: 'hop', 6: 'beat', 16: 'zag', 17: 'blink', 19: 'beat', 20: 'hop' }
const ZAG = [0, 2, -2, 1, -1, 2, 0, -2]
const EMBLEM = 21

/** How the little picture lies at each of its steps: how far up from 0 to 1, moved aside and down in its own pixels, how large, how solid. */
export function emblemAt(character: number, step: number) {
  const way = WAYS[character] ?? 'sway'
  const along = step / (STEPS - 4)
  return {
    up: 1 - (1 - along) ** 1.3,
    aside: way === 'zag' ? ZAG[step % 8] : way === 'hop' ? 0 : Math.round(Math.sin(step * 0.62) * 1.6),
    down: way === 'hop' ? -Math.round(Math.abs(Math.sin(step * 0.62)) * 3) : 0,
    big: step === 0 ? 0.4 : step === 1 ? 0.75 : step === 2 || (way === 'beat' && step % 8 < 3) ? 1.2 : 1,
    solid: along > 0.95 ? 0.25 : along > 0.88 ? 0.5 : along > 0.8 ? 0.75 : way === 'blink' && step % 4 === 3 ? 0.55 : 1,
  }
}

/** Every frame stands still until the next one. */
const still = { easing: 'step-end' }

export function leanIn(portrait: HTMLElement | null, color: string) {
  const folk = portrait?.querySelector<HTMLElement>('.folk')
  if (!level() || !portrait || !folk) return
  const character = signOf(Number(portrait.dataset.character))
  const ratio = window.devicePixelRatio || 1
  const whole = (pixels: number) => Math.round(pixels * ratio) / ratio
  const pixel = parseFloat(getComputedStyle(portrait).getPropertyValue('--pixel')) || 1
  move(folk, LEAN.map((by) => ({ translate: `0 ${whole(by * pixel)}px`, ...still })), LEAN.length * STEP)

  const { left, top, width, height } = portrait.getBoundingClientRect()
  /** One pixel of the little picture. */
  const dot = Math.max(1, Math.round(pixel * 1.5 * ratio)) / ratio
  const isRight = stage.shape === 'upright' && SIDES[character] === 'r'
  const x = left + width * (isRight ? 0.9 : stage.shape === 'upright' ? 0.1 : 0.04)
  const low = top + height * 0.8
  const high = Math.max(top - height * 0.1, 2) + (EMBLEM * dot) / 2
  const time = (STEPS - LATE) * STEP
  const count = STEPS - LATE

  const picture = prop('emblem')
  picture.style.backgroundImage = `url("${asset('art/portraits/emblem-sheet.png')}")`
  picture.style.backgroundPosition = `${(character / (CHARACTERS - 1)) * 100}% 0`
  const poses = Array.from({ length: count }, (_, step) => {
    const { up, aside, down, big, solid } = emblemAt(character, step)
    const wide = EMBLEM * Math.max(1, Math.round(dot * ratio * big)) / ratio
    return { width: `${wide}px`, height: `${wide}px`, left: `${whole(x + aside * dot - wide / 2)}px`, top: `${whole(low + (high - low) * up + down * dot - wide / 2)}px`, opacity: solid, ...still }
  })
  move(picture, poses, time, { delay: LATE * STEP, fill: 'both' })

  const bits = Array.from({ length: 7 }, (_, i) => {
    const bit = prop('emblem-bit')
    const wide = dot * (i % 3 ? 1 : 2)
    bit.style.cssText = `width:${wide}px;height:${wide}px;background:${i % 2 ? WHITE : color}`
    const [aside, up, life] = [(i - 3) * 3.1 + (i % 2 ? 2 : -1), 1.1 + ((i * 37) % 11) / 14, 9 + ((i * 5) % 9)]
    move(
      bit,
      Array.from({ length: count }, (_, step) => ({
        left: `${whole(x + aside * dot * Math.min(1, 0.35 + step / 7) * 1.4)}px`,
        top: `${whole(low - (up * step * 2.1 - step * step * 0.09) * dot)}px`,
        opacity: step < life ? 1 : 0,
        ...still,
      })),
      time,
      { delay: LATE * STEP, fill: 'both' },
    )
    return bit
  })
  setTimeout(() => drop(picture, ...bits), lasting(STEPS * STEP) + 40)
}
