import { go, type Loose } from '../../feel/cards'
import { kick } from '../../feel/moves'
import { burst, WHITE } from '../../feel/particles'
import { drop, frames, mix, move, nap, prop, soft } from '../../feel/run'
import { darken } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { middle, stage, type Spot } from '../../feel/stage'
import { portrait, seatPlace } from './table'

/* Small steps that the shows of Tarots and of Rituals share. */

/** The Tarot goes, in a puff of its own colours. */
export async function leave({ box, at }: Loose, colors: string[]) {
  burst([at.x, at.y], { n: 26, colors, speed: 2.6, up: 0.8, life: 34, spread: at.wide * 0.8 })
  move(box, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.15 }], 170, { easing: 'steps(5)', fill: 'forwards' })
  await nap(175)
  drop(box)
}
/** A small square flies in a curve and leaves sparks behind. */
export async function flyMark([x, y]: Spot, [toX, toY]: Spot, color: string) {
  const mark = prop('fly-mark')
  mark.style.cssText = `left:${x}px;top:${y}px;background:${color}`
  const high = -14 * stage.u
  move(mark, frames((k) => {
    const m = soft(k)
    return { transform: `translate(${mix(0, toX - x, m)}px,${2 * m * (1 - m) * high + m * m * (toY - y)}px) rotate(${45 + k * 360}deg)` }
  }), 420, { fill: 'forwards' })
  for (let i = 0; i < 8; i++) {
    burst(middle(mark), { n: 2, colors: [color, WHITE], speed: 0.6, up: 0, life: 18 })
    await nap(50)
  }
  drop(mark)
}
/** The dark behind a show, with a way to end it slowly or at once. */
export function night(isThere = false) {
  const lighten = darken(isThere)
  return { light: lighten, off: () => drop(...[...document.querySelectorAll<HTMLElement>('.scene')]) }
}
/** A loose card goes to a player, and is gone. */
export async function toSeat(card: Loose, seat: number, delay = 0) {
  const { x, y, wide } = seatPlace(seat)
  await go(card, [x, y], { wide: wide * 0.6, ms: 340, arc: 3, delay })
  kick(portrait(seat), 1.08)
  sound.settle(1)
  drop(card.box)
}
