import type { PlayingCard } from '../../../engine/cards'
import { blowUp, heft, piecesOf } from '../../feel/blasts'
import { kick, shake } from '../../feel/moves'
import { burst, ring, scatter, WHITE } from '../../feel/particles'
import { dress, drop, frames, later, level, mix, move, nap, prop, soft } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle, stage, type Spot } from '../../feel/stage'
import { cardIn } from './telling'

/* Cards that leave their lanes: how they fly, turn over, hit each other and break. */

/** Where a card is while it is off its place: moved, grown, leaning, and tipped toward or away from you. */
interface Lift {
  x: number
  y: number
  grow: number
  lean: number
  tip: number
}
const FLAT: Lift = { x: 0, y: 0, grow: 1, lean: 0, tip: 0 }
const lifts = new WeakMap<Element, Lift>()
/** Moves a card through the air. It stays where it ends until `settle`. */
export function fly(element: HTMLElement, path: (k: number) => Partial<Lift>, ms: number, steps?: number) {
  const at = (k: number): Lift => ({ ...FLAT, ...path(k) })
  lifts.set(element, at(1))
  move(
    element,
    frames((k) => {
      const { x, y, grow, lean, tip } = at(k)
      return { transform: `translate(${x}px,${y}px) perspective(${70 * stage.u}px) rotateX(${tip}deg) rotateZ(${lean}deg) scale(${grow})` }
    }, steps),
    ms,
    { fill: 'forwards' },
  )
}
/** Half of a card turning over: closing, or opening again. */
export const flip = (lane: HTMLElement, isOpening: boolean) => {
  if (!level()) return
  const [from, to] = isOpening ? ['0 1.06', '1 1'] : ['1 1', '0 1.06']
  move(cardIn(lane), [{ scale: from }, { scale: to }], 130, { easing: 'ease-out', fill: isOpening ? 'none' : 'forwards' })
}
export const unflip = (lane: HTMLElement) => {
  for (const animation of cardIn(lane).getAnimations()) if (!(animation instanceof CSSAnimation)) animation.cancel()
}
/** Back into its lane. */
export const toBase = (lane: HTMLElement) => {
  const { x, y, grow, lean } = lifts.get(lane) ?? FLAT
  const far = Math.hypot(x, y) / stage.u
  if (!level() || (!x && !y && grow === 1)) return
  fly(
    lane,
    (k) => {
      const m = soft(k)
      const high = Math.sin(Math.PI * m)
      return { x: mix(x, 0, m), y: mix(y, 0, m) - high * far * 0.12 * stage.u, grow: mix(grow, 1, m) + high * 0.08, lean: mix(lean, 0, m) }
    },
    230,
  )
}
/** The winner drives through the other card as it breaks. */
export function driveOn(element: HTMLElement, force: number) {
  const now = lifts.get(element) ?? FLAT
  fly(element, (k) => ({ ...now, grow: now.grow + Math.sin(Math.PI * k) * (0.06 + 0.12 * force) }), 130)
}
/** The shadows of the last clash fade. */
export const clearShades = () => {
  for (const shade of document.querySelectorAll<HTMLElement>('.shade')) move(shade, [{ opacity: 0.4 }, { opacity: 0 }], 160, { fill: 'forwards' }).onfinish = () => drop(shade)
}

/** A card nobody may see moves like any other in the middle, so that its weight says nothing. */
export const weight = (card: PlayingCard | null) => (card ? heft(card) : 0.45)
/** A card breaks. Gives back its pieces, to be gathered on the pile. */
export function breakUp(card: PlayingCard | null, at: Spot, wide: number): number {
  if (card) {
    blowUp(card, at, wide)
    return piecesOf(card, at, wide)
  }
  sound.crack(2)
  shake(1.6)
  ring(at, WHITE, 30)
  burst(at, { n: 60, colors: [WHITE, '#5a5363', '#8fa9ff'], speed: 3, up: 1.2, life: 42, size: 3, spread: wide * 0.7 })
  return scatter(at, wide, 0.45, '#5a5363')
}

/**
 * The attacker draws back, arcs over the table and lands on the other card, which rises to meet it.
 * Light cards hop across quickly. Heavy ones hang high in the air and come down hard.
 * Gives back how hard it was, from 0 to 1.
 */
export async function strike(mover: HTMLElement, hit: HTMLElement, wa: number, wb: number): Promise<number> {
  const force = 0.35 * Math.min(wa, wb) + 0.65 * Math.max(wa, wb)
  if (!level()) {
    sound.clash(force)
    return force
  }
  const { u } = stage
  const high = mover.offsetHeight
  const [ax, ay] = middle(mover)
  const [bx, by] = middle(hit)
  const [dx, dy] = [bx - ax, by - ay]
  const long = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / long, dy / long]
  const ahead = dy < 0 ? 1 : -1
  dress(mover, { 'z-index': '19' })
  dress(hit, { 'z-index': '18' })

  const ms = 230 + 210 * wa
  const windUp = 0.16 + 0.2 * wa
  const back = high * (0.05 + 0.17 * wa)
  const meet = Math.min(long * 0.3, high * (0.12 + 0.2 * wb))
  const [tx, ty] = [dx - ux * (meet + high * 0.3), dy - uy * (meet + high * 0.3)]
  const lift = high * (0.16 + 0.62 * wa)
  const way = Math.abs(ux) < 0.3 ? 1 : Math.sign(dx)
  const side = way * high * (0.12 + 0.3 * wa)
  const lean = way * (5 + 9 * wa)
  /** How far it has drawn back, how far across it is, and how high. */
  const path = (k: number) => {
    if (k < windUp) return { m: soft(k / windUp), g: 0, h: 0 }
    const g = ((k - windUp) / (1 - windUp)) ** (1.15 + 0.75 * wa)
    return { m: 1, g, h: 4 * g * (1 - g) }
  }
  fly(
    mover,
    (k) => {
      const { m, g, h } = path(k)
      return {
        x: mix(-ux * back * m, tx, g) + side * h,
        y: mix(-uy * back * m, ty, g) - lift * h,
        grow: mix(1 + 0.1 * m, 1.1, g) + (0.14 + 0.62 * wa) * h,
        lean: -lean * 0.5 * m * (1 - g) + lean * g,
        tip: ahead * (1 - 2 * g) * h * (14 + 16 * wa),
      }
    },
    ms,
    26,
  )
  const shade = prop('shade', mover.parentElement)
  shade.style.cssText = `left:${mover.offsetLeft}px;top:${mover.offsetTop}px;width:${mover.offsetWidth}px;height:${high}px`
  move(
    shade,
    frames((k) => {
      const { m, g, h } = path(k)
      return { transform: `translate(${mix(-ux * back * m, tx, g)}px,${mix(-uy * back * m, ty, g) + high * (0.05 + 0.12 * h)}px) scale(${1 - 0.16 * h * wa})`, opacity: 0.5 - 0.24 * h }
    }, 26),
    ms,
    { fill: 'forwards' },
  )
  const rise = 130 + 90 * wb
  later(ms - rise, () =>
    fly(
      hit,
      (k) => {
        const crouch = k < 0.35 ? soft(k / 0.35) : 1 - soft((k - 0.35) / 0.65)
        const m = k < 0.35 ? 0 : ((k - 0.35) / 0.65) ** 1.6
        return {
          x: ux * high * 0.05 * crouch - ux * meet * m,
          y: uy * high * 0.05 * crouch - uy * meet * m,
          grow: 1 - 0.07 * crouch + (0.08 + 0.16 * wb) * m,
          lean: -lean * 0.55 * m,
          tip: -ahead * 10 * m,
        }
      },
      rise,
    ),
  )
  later(ms * windUp, () => sound.swing(wa))
  await nap(ms)

  const at: Spot = [ax + dx - ux * (meet + high * 0.42), ay + dy - uy * (meet + high * 0.42)]
  sound.clash(force)
  shake(0.7 + 6 * force)
  ring(at, WHITE, 14 + force * 52, 1 + force * 3)
  const colors = [WHITE, '#f2b632', ...(force > 0.6 ? ['#ff7f32'] : [])]
  burst(at, { n: 8 + force * 70, colors, speed: 2 + force * 3.4, up: 0.6 + force, life: 18 + force * 22, size: 1 + force * 3, spread: high * 0.4 })
  if (force > 0.6) {
    later(90, () => ring(at, '#f2b632', 40 + force * 60, 2))
    if (level() > 1 && stage.element) kick(stage.element, 1 + force * 0.028, 260)
    for (const other of stage.element?.querySelectorAll('.lane') ?? []) {
      if (other !== mover && other !== hit) move(other, [{ translate: '0 0' }, { translate: `0 ${-1.5 * force * u}px`, offset: 0.35 }, { translate: '0 0' }], 240, { easing: 'ease-out' })
    }
  }
  // They stay locked together, straining, longer for heavy cards.
  for (const card of [mover, hit]) {
    const strain = (0.5 + force * 1.5) * u
    const jolts = frames((k) => ({ translate: `${(Math.random() - 0.5) * (1 - k) * strain}px ${(Math.random() - 0.5) * (1 - k) * strain}px` }), 12)
    move(cardIn(card), [...jolts, { translate: '0 0' }], 110 + 130 * force)
  }
  await nap(60 + 100 * force)
  return force
}
