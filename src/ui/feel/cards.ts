import { asItem, type AnyCard } from '../cards/catalogue'
import { deckNow } from '../cards/looks'
import type { PlayingCard } from '../../engine/cards'
import { loose, topOf } from './moves'
import { burst } from './particles'
import { begin, drop, frames, isSkipping, level, mix, move, nap, soft } from './run'
import { sound } from './sound'
import { middle, stage } from './stage'

/* Cards that have left the table for a show: they fly, turn over, burn, and end up somewhere on the table again. */

const picture = (src: string) => {
  const image = document.createElement('img')
  Object.assign(image, { src, alt: '', className: 'card' })
  return image
}
/** Pictures of cards to use in a show, in the look that was chosen. */
export const faceOfCard = (card: PlayingCard) => picture(deckNow().front('taroker', card))
export const backOfCard = () => picture(deckNow().back('taroker'))
export const backOfTarot = () => {
  const image = picture(deckNow().tarotBack('taroker'))
  image.classList.add('card-tall')
  return image
}
export const itemOf = (card: PlayingCard): AnyCard => asItem(card)

export interface Place {
  x: number
  y: number
  wide: number
  lean: number
}
export interface Loose {
  box: HTMLElement
  /** Where it is now. */
  at: Place
  /** Where it was made. Everything is moved from there. */
  home: Place
}

/** How high each kind of card is for its width. */
const TALL = { card: 1.4, tarot: 1.65 }

/** Puts a picture of a card on the screen, loose. */
export function takeOut(face: HTMLElement, { x, y, wide, lean = 0 }: Omit<Place, 'lean'> & { lean?: number }, home: Omit<Place, 'lean'> = { x, y, wide }): Loose {
  const isTarot = face.classList.contains('card-tall')
  const box = loose(face, { ...home, lean: 0, tall: isTarot ? TALL.tarot : TALL.card }, 'fly loose')
  const card: Loose = { box, at: { x, y, wide, lean }, home: { ...home, lean: 0 } }
  box.style.transform = place(card, card.at)
  return card
}
const place = ({ home }: Loose, { x, y, wide, lean }: Place) => `translate(${x - home.x}px,${y - home.y}px) rotate(${lean}deg) scale(${wide / home.wide})`

interface Trip {
  wide?: number
  lean?: number
  ms?: number
  /** How high it arcs, in units. */
  arc?: number
  delay?: number
  /** Extra turning on the way, in degrees. */
  spin?: number
}
/** Moves a loose card somewhere. Resolves when it is there. */
export function go(card: Loose, [x, y]: readonly [number, number], { wide = card.at.wide, lean = 0, ms = 340, arc = 0, delay = 0, spin = 0 }: Trip = {}): Promise<void> {
  const from = card.at
  const to = { x, y, wide, lean }
  card.at = to
  const { u } = stage
  card.box.style.transform = place(card, to)
  move(
    card.box,
    frames((k) => {
      const m = soft(k)
      return {
        transform: place(card, {
          x: mix(from.x, x, m),
          y: mix(from.y, y, m) - Math.sin(Math.PI * k) * arc * u,
          wide: mix(from.wide, wide, m),
          lean: mix(from.lean, lean + spin, m),
        }),
      }
    }),
    ms,
    { delay, fill: 'backwards' },
  )
  return nap(ms + delay)
}

/** Turns a loose card over, so that it shows something else. */
export async function turnUp({ box }: Loose, face: HTMLElement) {
  move(box, [{ scale: '1 1' }, { scale: '0 1.05' }], 90, { fill: 'forwards', easing: 'ease-in' })
  await nap(92)
  box.replaceChildren(face)
  sound.flick(0.9)
  move(box, [{ scale: '0 1.05' }, { scale: '1 1' }], 110, { fill: 'forwards', easing: 'ease-out' })
  await nap(100)
}

/** A loose card goes into the fan, where the real one is already waiting unseen. */
export async function intoFan(card: Loose, real: HTMLElement | null, i = 3) {
  if (!real) return drop(card.box)
  const shown = real.style.visibility
  const { transition } = real.style
  // The rest of the hand slides over. It is measured where it will end up.
  real.style.transition = 'none'
  const [x, y] = middle(real)
  const { a, b } = new DOMMatrix(getComputedStyle(real).transform)
  real.getBoundingClientRect()
  real.style.transition = transition
  real.style.visibility = 'hidden'
  try {
    sound.whoosh()
    await go(card, [x, y], { wide: real.offsetWidth * Math.hypot(a, b), lean: (Math.atan2(b, a) * 180) / Math.PI, ms: 320, arc: 3 })
  } finally {
    real.style.visibility = shown
  }
  drop(card.box)
  sound.settle(i)
}

/** A loose card goes onto a pile, spinning once if it is thrown. */
export async function ontoPile(card: Loose, pile: Element | null, i = 0, isThrown = true) {
  const top = topOf(pile)
  if (top) await go(card, top.middle, { wide: top.wide, spin: isThrown ? -360 : 0, ms: isThrown ? 400 : 360, arc: isThrown ? 9 : 5 })
  sound.settle(i)
  drop(card.box)
}

/** A loose card goes up in flames. */
export async function burnUp({ box }: Loose, colors: string[], i = 0) {
  sound.burnt(i)
  const { width } = box.getBoundingClientRect()
  burst(middle(box), { n: 26, colors, speed: 2, up: 1.8, g: -0.02, life: 44, size: 5, spread: width * 0.9 })
  move(
    box,
    [
      { filter: 'none', opacity: 1 },
      { filter: 'brightness(1.8) sepia(1) saturate(5) hue-rotate(-40deg)', opacity: 1, offset: 0.35 },
      { filter: 'brightness(.3)', opacity: 0 },
    ],
    360,
    { fill: 'forwards', easing: 'steps(7)' },
  )
  await nap(330)
  drop(box)
}

/** Does something with every card at once, without holding anything up. */
export const eachAtOnce = <T>(list: T[], act: (item: T, i: number) => Promise<unknown>) => Promise.all(list.map(act))
export const isShowing = () => level() > 0 && !isSkipping()
export const beginAll = (shows: Promise<unknown>[]) => shows.forEach(begin)
