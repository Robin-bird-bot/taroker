import type { RitualId } from '../../../games/taroker/state'
import { burnUp, go } from '../../feel/cards'
import { pixel } from '../../feel/canvas'
import { kick, shake } from '../../feel/moves'
import { burst, ring, shot, WHITE } from '../../feel/particles'
import { begin, dress, drop, level, mix, move, nap, prop, undress } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { colorOf } from '../../table/people'
import { circleLayout } from '../layouts/circlePlaces'
import type { TarokerScene } from '../tableData'
import { ritualName } from '../words'
import { glowOf, takeItem } from './items'
import { sizeNow, withPlayer, type SetScene } from './table'

/*
 * The ritual circle. It opens when you are ready. While others are not, you wait here, and each of them lights up as
 * they get ready. When everyone is, it shows what each player picked, one player after another.
 */

const VIOLET = '#b48cff'
/** A size of letters, in pixels. */
const shownAt = (size: number) => size * parseFloat(stage.element?.style.getPropertyValue('--f') || '10')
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
  const color = colorOf(seat)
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

/** The longest row of Rituals in the middle. More than that stand in two rows. */
const ROW = 6
/** Where they stand in the middle of the circle, and how wide each of them is, in pixels. */
function inTheMiddle(count: number, others: number): { spots: Spot[]; wide: number; top: number } {
  const { u } = stage
  const { shown, circle } = circleLayout(sizeNow(), others)
  const [x, y] = middle(find('.circle-ring')!)
  const rows = Math.ceil(count / ROW)
  const across = Math.ceil(count / rows)
  const wide = Math.min(shown / (rows > 1 ? 1.5 : 1), (circle.wide * 0.88) / across) * u
  const spots = Array.from({ length: count }, (_, i): Spot => {
    const row = Math.floor(i / across)
    const inRow = Math.min(across, count - row * across)
    return [x + (i - row * across - (inRow - 1) / 2) * wide * 1.12, y + wide * 0.1 + (row - (rows - 1) / 2) * wide * 1.55]
  })
  return { spots, wide, top: spots[0][1] - wide * 0.96 }
}

/** Before it is shown what everyone picked, the portal draws back and everyone waits for their turn. */
export function drawBack() {
  const portal = find('.circle-portal')
  if (portal && level()) move(portal, [{ scale: 1, opacity: 1 }, { scale: 0.5, opacity: 0.25 }], 220, { fill: 'forwards', easing: 'steps(5)' })
}

/**
 * What one player picked: their name shows, and their Rituals fly to the middle and then beside them. Yours come from
 * where you are and go back. Nobody has seen what the others picked, so theirs rise out of the portal as white shapes
 * and take their colours.
 */
export async function showPicked(from: TarokerScene, to: TarokerScene, set: SetScene, seat: number, ids: RitualId[]) {
  const portal = find('.circle-portal')
  const isYou = seat === from.you
  if (!level() || !portal) {
    set(to)
    return nap(700)
  }
  const { u } = stage
  const { spots, wide, top } = inTheMiddle(ids.length, from.inRound.filter((other) => other !== from.you).length)
  const color = colorOf(seat)
  const name = prop('circle-who')
  name.textContent = to.players[seat].name
  name.style.cssText = `--c:${color};left:${middle(find('.circle-ring')!)[0]}px;top:${top}px;font-size:${shownAt(stage.shape === 'computer' ? 3.6 : 2.8)}px`
  sound.pick(3)
  if (!isYou) {
    const at = middle(portal)
    sound.magic()
    ring(at, VIOLET, (wide * 1.2) / pixel(), 3)
    burst(at, { n: 26, colors: [...ids.map(glowOf), VIOLET, WHITE], speed: 2.2, up: 1.2, life: 34, spread: 5 * u })
  }
  const lying = isYou ? ids.map((id) => itemAt(seat, id)) : []
  const flown = ids.map((id, i) => {
    const [x, y] = spots[i]
    const own = lying[i]
    const start = own ? middle(own) : middle(portal)
    const item = takeItem(id, { x: start[0], y: start[1], wide: own?.getBoundingClientRect().width ?? wide * 0.08 }, { x, y, wide }, true)
    item.box.style.zIndex = '96'
    if (own) dress(own, { visibility: 'hidden' })
    else {
      const picture = item.box.querySelector('img')
      if (picture) move(picture, [{ filter: 'brightness(0) invert(1)' }, { filter: 'brightness(0) invert(1)', offset: 0.55 }, { filter: 'none' }], 560, { delay: i * 50, fill: 'backwards' })
    }
    begin(go(item, [x, y], { wide, ms: isYou ? 240 : 380, delay: i * 50, arc: isYou ? 3 : 0 }))
    return item
  })
  sound.whoosh()
  await nap((isYou ? 260 : 400) + ids.length * 50)

  const names = ids.map((id, i) => {
    const [x, y] = spots[i]
    ring([x, y], glowOf(id), (wide / pixel()) * 0.8, 2)
    burst([x, y], { n: 12, colors: [glowOf(id), color, '#fbf1de'], speed: 2, up: 0.8, life: 24 })
    const label = prop('ritual-named')
    label.textContent = ritualName(id)
    // Next to each other they each keep to their own place.
    const size = Math.max(wide * 0.145, shownAt(1.5))
    label.style.cssText = `left:${x}px;top:${y + wide * 0.54}px;font-size:${size}px;z-index:97${ids.length > 1 ? `;width:${wide * 1.08}px;white-space:normal;text-align:center` : ''}`
    return label
  })
  sound.glow()
  // Yours you know already.
  await nap((isYou ? 560 : 820) + ids.length * 110)

  drop(name, ...names)
  set(to)
  const goals = ids.map((id) => itemAt(seat, id))
  sound.whoosh()
  try {
    for (const goal of goals) if (goal) dress(goal, { visibility: 'hidden' })
    flown.forEach((item, i) => {
      item.box.querySelector('.ritual-glow')?.remove()
      const goal = goals[i]
      if (goal) begin(go(item, middle(goal), { wide: goal.getBoundingClientRect().width, ms: 260, delay: i * 30, arc: isYou ? 0 : 3 }))
    })
    await nap(280 + ids.length * 30)
  } finally {
    undress(...goals.filter((goal) => goal !== null))
  }
  drop(...flown.map(({ box }) => box))
  if (isYou) return
  sound.settle(2)
  goals.forEach((goal, i) => {
    if (!goal) return
    kick(goal, 1.3, 240)
    ring(middle(goal), color, (goal.getBoundingClientRect().width / pixel()) * 1.1, 2)
    burst(middle(goal), { n: 12, colors: [color, glowOf(ids[i]), WHITE], speed: 2, up: 0.8, life: 24 })
  })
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
  move(portal, [{ scale: 0.5, opacity: 0.25 }, { scale: 0.6, opacity: 1, offset: 0.45 }, { scale: 1.7, offset: 0.75 }, { scale: 0 }], 560, { fill: 'forwards', easing: 'ease-in-out' })
  await nap(410)
  sound.slam(1)
  shake(2.4)
  ring(at, VIOLET, (disc.getBoundingClientRect().width * 0.62) / pixel(), 4)
  burst(at, { n: 70, colors: [VIOLET, '#ffffff', '#6a3ee0'], speed: 4.6, up: 1, life: 40, size: 3 })
  move(whole, [{ opacity: 1 }, { opacity: 0 }], 300, { fill: 'forwards', easing: 'steps(6)' })
  await nap(300)
}
