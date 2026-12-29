import type { RitualId } from '../../../games/taroker/state'
import { burnUp, go } from '../../feel/cards'
import { pixel } from '../../feel/canvas'
import { kick, shake } from '../../feel/moves'
import { burst, ring, shot, WHITE } from '../../feel/particles'
import { dress, drop, level, mix, move, nap, prop, undress } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { COLORS } from '../colors'
import { circleLayout } from '../layouts/circlePlaces'
import type { TarokerScene } from '../tableData'
import { ritualName } from '../words'
import { glowOf, takeItem } from './items'
import { sizeNow, withPlayer, type SetScene } from './table'

/*
 * The ritual circle. It opens when you are ready and others are not. Each of them lights up as they get ready, and when
 * the last one is, everything they chose rises out of the portal, one after another, and goes to whoever chose it.
 */

const VIOLET = '#b48cff'
const seatAt = (seat: number) => find(`.circle [data-at="${seat}"]`)
const itemAt = (seat: number, id: RitualId) => find(`.circle [data-at="${seat}"] [data-item="${id}"]`)

/** The circle opens with a rumble, its portal swells, and the players step in one by one. */
export async function openCircle() {
  const [disc, portal] = ['ring', 'portal'].map((part) => find(`.circle-${part}`))
  if (!level() || !disc || !portal) return
  const { u } = stage
  sound.rumble()
  move(disc, [{ opacity: 0, scale: 0.55, filter: 'brightness(2.6)' }, { opacity: 1, scale: 1, filter: 'none' }], 620, { easing: 'steps(12)' })
  move(portal, [{ scale: 0, filter: 'brightness(3)' }, { scale: 0, filter: 'brightness(3)', offset: 0.35 }, { scale: 1.25, filter: 'none', offset: 0.8 }, { scale: 1, filter: 'none' }], 800)
  stage.element?.querySelectorAll<HTMLElement>('.circle li').forEach((seat, i) => {
    move(seat, [{ opacity: 0, transform: `translateY(${3 * u}px)` }, { opacity: 1, transform: 'none' }], 260, { delay: 180 + i * 80, fill: 'backwards', easing: 'steps(6)' })
  })
  await nap(420)
  sound.glow()
  await nap(560)
}

/** Someone is ready: their portrait lights up and a line of light in their colour runs into the circle. */
export async function readyUp(seat: number) {
  const portrait = seatAt(seat)?.querySelector('.portrait')
  const disc = find('.circle-ring')
  if (!portrait || !disc) return
  sound.pick(3)
  if (!level()) return
  const color = COLORS[seat]
  const from = middle(portrait)
  const to = middle(disc)
  kick(portrait, 1.2, 260)
  ring(from, color, portrait.getBoundingClientRect().width / pixel(), 3)
  shot(460, (cx, k) => {
    for (let i = 0; i < 16; i++) {
      const along = Math.max(0, Math.min(1, k * 1.5 - i * 0.03))
      const x = mix(from[0], to[0], along)
      const y = mix(from[1], to[1], along) - Math.sin(Math.PI * along) * 3 * stage.u
      dot(cx, ...onCanvas([x, y]), i < 4 ? 3 : 2, i < 3 ? '#ffffff' : color)
    }
  })
  await nap(460)
}

/** A Ritual comes up out of the portal as a white shape, takes its colours, shows its name, and goes to whoever chose it. */
export async function outOfPortal(from: TarokerScene, to: TarokerScene, set: SetScene, seat: number, id: RitualId, isHurried: boolean) {
  const portal = find('.circle-portal')
  if (!level() || !portal) {
    set(to)
    return nap(260)
  }
  const { u } = stage
  const { shown, circle } = circleLayout(sizeNow(), from.inRound.filter((other) => other !== from.you).length)
  const [x, y] = middle(portal)
  const wide = shown * u
  const color = glowOf(id)
  sound.magic()
  kick(portal, 1.4, 420)
  ring([x, y], color, (circle.wide * 0.32 * u) / pixel(), 3)
  burst([x, y], { n: 26, colors: [color, VIOLET, '#ffffff'], speed: 2.2, up: 1.2, life: 34, spread: portal.getBoundingClientRect().width * 0.5 })
  const top = y + wide * 0.2
  const item = takeItem(id, { x, y: top, wide: wide * 0.08 }, { x, y: top, wide }, true)
  item.box.style.zIndex = '95'
  const picture = item.box.querySelector('img')
  if (picture) move(picture, [{ filter: 'brightness(0) invert(1)' }, { filter: 'brightness(0) invert(1)', offset: 0.55 }, { filter: 'none' }], 520)
  await go(item, [x, top], { wide, ms: isHurried ? 300 : 430 })
  const name = prop('ritual-named')
  name.textContent = ritualName(id)
  name.style.cssText = `left:${x}px;top:${top + wide * 0.56}px;font-size:${wide * 0.145}px;z-index:96`
  sound.glow()
  await nap(isHurried ? 380 : 820)
  set(to)
  const goal = itemAt(seat, id)
  drop(name)
  item.box.querySelector('.ritual-glow')?.remove()
  if (!goal) return drop(item.box)
  dress(goal, { visibility: 'hidden' })
  sound.whoosh()
  const end = middle(goal)
  const width = goal.getBoundingClientRect().width
  try {
    await go(item, end, { wide: width, ms: 360, arc: 4 })
  } finally {
    undress(goal)
  }
  drop(item.box)
  sound.settle(2)
  kick(goal, 1.3, 240)
  ring(end, COLORS[seat], (width / pixel()) * 1.1, 2)
  burst(end, { n: 16, colors: [COLORS[seat], color, WHITE], speed: 2, up: 0.8, life: 24 })
}

/** Something they had in play from an earlier round was thrown away. */
export async function burnAtCircle(from: TarokerScene, set: SetScene, seat: number, id: RitualId): Promise<TarokerScene> {
  const place = itemAt(seat, id)
  const box = place?.getBoundingClientRect()
  const item = level() && box ? takeItem(id, { x: box.left + box.width / 2, y: box.top + box.height / 2, wide: box.width }) : null
  const scene = withPlayer(from, seat, ({ active }) => ({ active: active.filter((each) => each.id !== id) }))
  set(scene)
  if (item) await burnUp(item, [glowOf(id), '#ff7f32', WHITE])
  return scene
}

/** Everyone is ready: the circle flares, the portal shrinks and bursts, and the table is back. */
export async function closeCircle() {
  const [whole, disc, portal] = ['.circle', '.circle-ring', '.circle-portal'].map(find)
  if (!level() || !whole || !disc || !portal) return nap(700)
  await nap(520)
  const at = middle(portal)
  sound.omen()
  move(disc, [{ filter: 'none' }, { filter: 'brightness(2.4)' }], 380, { fill: 'forwards', easing: 'steps(6)' })
  move(portal, [{ scale: 1 }, { scale: 0.6, offset: 0.45 }, { scale: 1.7, offset: 0.75 }, { scale: 0 }], 560, { fill: 'forwards', easing: 'ease-in-out' })
  await nap(410)
  sound.slam(1)
  shake(2.4)
  ring(at, VIOLET, (disc.getBoundingClientRect().width * 0.62) / pixel(), 4)
  burst(at, { n: 70, colors: [VIOLET, '#ffffff', '#6a3ee0'], speed: 4.6, up: 1, life: 40, size: 3 })
  move(whole, [{ opacity: 1 }, { opacity: 0 }], 300, { fill: 'forwards', easing: 'steps(6)' })
  await nap(300)
}
