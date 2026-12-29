import { activeFrom, onAltar } from '../../../games/taroker/laying'
import { RITUALS } from '../../../games/taroker/rituals'
import type { RitualId } from '../../../games/taroker/state'
import { burnUp, go } from '../../feel/cards'
import { kick, shake } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, drop, frames, later, level, mix, move, nap, prop, soft, undress } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { altarLayout, openPlaces } from '../layouts/altarPlaces'
import { ritualArt } from '../layouts/Rituals'
import { placesFor, type TarokerScene } from '../tableData'
import { ritualCard, ritualName } from '../words'
import { enter } from './entrances'
import { flareOf, glowOf, squareOf, squarePlace, takeItem } from './items'
import type { Entry } from './strike'
import { seatPlace, sizeNow, toPage, withPlayer, type SetScene } from './table'

/*
 * The altar rising out of the table, Rituals being laid on it, and coming into play once Begin is pressed.
 * What another player plays is shown for a moment beside their portrait.
 */

const DUST = ['#5c6d9e', '#303b61', '#a9b7dd']
const FIRE = ['#ffb42e', '#fff2a8']
/** How far below its place the stone waits, in units. */
const DEPTH = 70

const all = (selector: string) => [...(stage.element?.querySelectorAll<HTMLElement>(selector) ?? [])]
const stoneParts = () => all('.altar :is(.altar-stone, .candle, .altar-place, .altar-sky, .altar-begin)')

/** Where the Rituals on the altar stand, by which of the three places are open. */
const openNow = (scene: TarokerScene) => openPlaces(placesFor(scene))

/** The lock on a place shakes, snaps and bursts. */
async function breakLock(lock: HTMLElement) {
  sound.click(1)
  move(lock, [{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '-5deg' }, { rotate: '0deg' }], 240)
  await nap(250)
  const at = middle(lock)
  const { width } = lock.getBoundingClientRect()
  sound.stone()
  shake(2.4)
  ring(at, '#ffe08a', 34, 3)
  burst(at, { n: 40, colors: ['#ffe08a', '#c08a2c', '#b4bed2', '#4c5670'], speed: 3.6, up: 1.1, life: 38, size: 3, spread: width * 0.7 })
  drop(lock)
}

/**
 * The stone comes up with a rumble and lands with dust. Then your new Rituals drop in, one by one, and a place that
 * opens in this round loses its lock.
 */
export async function rise(opens: number | null) {
  const stone = find('.altar-stone')
  if (!stone || !level()) return
  const { u } = stage
  sound.rumble()
  shake(1.6)
  const opening = opens === null ? null : find(`[data-place="${opens}"]`)
  const lock = opening && lockOn(opening)
  for (const part of [...stoneParts(), ...(lock ? [lock] : [])]) {
    move(part, frames((k) => ({ translate: `${k < 0.9 ? (Math.random() - 0.5) * 0.35 * u : 0}px ${(1 - soft(k)) * DEPTH * u}px` }), 16), 560, { fill: 'backwards' })
  }
  // Those you had already are simply there.
  const held = all('.altar-held > .closed')
  held.forEach((each, i) => {
    move(each, [{ translate: `0 ${-40 * u}px`, opacity: 0 }, { translate: '0 1%', opacity: 1, offset: 0.8 }, { translate: '0 0', opacity: 1 }], 300, { delay: 380 + i * 110, fill: 'backwards', easing: 'ease-out' })
    later(380 + i * 110, () => sound.draw(i))
  })
  await nap(560)
  sound.land(1)
  const { left, right, bottom } = stone.getBoundingClientRect()
  burst([(left + right) / 2, bottom], { n: 40, colors: DUST, speed: 2.4, up: 0.7, life: 34, spread: right - left })
  if (lock) {
    await nap(260)
    await breakLock(lock)
  }
  await nap(Math.max(0, 380 + (held.length - 1) * 110 + 300 - 560))
}

/** A lock like the one that was there until now. */
function lockOn(place: HTMLElement): HTMLElement {
  const { left, bottom, width } = place.getBoundingClientRect()
  const lock = prop('altar-lock-breaks', document.body, 'img') as HTMLImageElement
  Object.assign(lock, { src: ritualArt('lock'), alt: '' })
  lock.style.cssText = `left:${left + width * 0.12}px;top:${bottom - width * 0.78}px;width:${width * 0.76}px`
  return lock
}

/** Where a Ritual lies at the altar right now. */
function itemAt(selector: string) {
  const item = find(`${selector} .ritual-item`)
  if (!item) return null
  const [x, y] = middle(item)
  return { x, y, wide: item.getBoundingClientRect().width }
}
/** Something was laid on the altar, taken back or thrown away. Nobody has to wait for this: the next click works at once. */
export async function altarMoved(from: TarokerScene, to: TarokerScene, set: SetScene) {
  const old = to.players[to.you].active.length
  const placed = to.altar.length > from.altar.length ? to.altar.at(-1)! : null
  const start = placed && itemAt(`[data-held="${placed.via ?? placed.id}"]`)
  const gone = from.rituals.find((id) => !to.rituals.includes(id))
  const spots = openNow(to)
  const goneOld = from.players[to.you].active.findIndex(({ id }) => !to.players[to.you].active.some((active) => active.id === id))
  const away = gone !== undefined ? { id: gone, at: itemAt(`[data-held="${gone}"]`) } : goneOld >= 0 ? { id: from.players[to.you].active[goneOld].id, at: itemAt(`[data-place="${openNow(from)[goneOld]}"]`) } : null
  const wrapped = to.altar.findIndex((each, i) => each.wrapped && from.altar[i] && !from.altar[i].wrapped)
  set(to)
  if (!level()) return
  if (away?.at) begin(burnUp(takeItem(away.id, away.at), [glowOf(away.id), '#ff7f32', WHITE]))
  if (wrapped >= 0) {
    sound.page(1)
    kick(find(`[data-place="${spots[old + wrapped]}"]`), 1.12, 220)
  }
  const index = spots[old + to.altar.length - 1]
  const place = placed && find(`[data-place="${index}"]`)
  if (!place || !start) return
  const { left, width, bottom } = place.getBoundingClientRect()
  const [x, y] = middle(place)
  const { u } = stage
  move(place, frames((k) => {
    const m = soft(k)
    return { transform: `translate(${mix(start.x - x, 0, m)}px,${mix(start.y - y, 0, m) - Math.sin(Math.PI * k) * 4 * u}px) scale(${mix(start.wide / width, 1, m)})` }
  }), 260)
  later(250, () => {
    sound.thud(index, 0.5)
    burst([left + width / 2, bottom], { n: 10, colors: ['#5c6d9e', '#a9b7dd'], speed: 1.5, up: 0.5, life: 18, spread: width })
    const flame = all('.altar .candle')[index + 1]
    if (flame) burst(middle(flame), { n: 9, colors: FIRE, speed: 1.3, up: 1.2, life: 20 })
  })
}

/**
 * Begin was pressed. Everything on the altar comes into play in turn and flies to its square card, and the stone sinks.
 * The others are told when everyone is ready, and only then does any of it start to work. Gives back what the table then shows.
 */
export async function leaveAltar(from: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const { you, altar } = from
  const used = onAltar(altar)
  const down = (scene: TarokerScene): TarokerScene => ({ ...scene, isAltarDown: true, entering: undefined, altar: [], rituals: from.rituals.filter((id) => !used.includes(id)) })
  if (!level()) {
    if (altar.length > 0) sound.magic()
    const scene = down(withPlayer(from, you, ({ active }) => ({ isChoosing: false, active: [...active, ...altar.map(activeFrom)] })))
    set(scene)
    return scene
  }

  let scene: TarokerScene = { ...withPlayer(from, you, () => ({ isChoosing: false })), entering: [] }
  set(scene)
  const layout = altarLayout(sizeNow(), from.rituals.length)
  const spots = openNow(from)
  const old = from.players[you].active.length
  for (const [i, placed] of altar.entries()) {
    const index = spots[old + i]
    const { x: boxX, y: boxY, wide: units } = layout.places[index]
    // It stands on its feet there, wherever those are in its picture.
    const spot = toPage({ x: boxX + units / 2, y: boxY + units / 2 + (ritualCard(placed.id).foot / 100) * units })
    const wide = units * stage.u
    for (const [at, place] of all('.altar-place').entries()) {
      if (at === index) undress(place)
      else dress(place, { opacity: '0.35' })
    }
    const lying = find(`[data-place="${index}"] > button`)
    await enter(placed, spot, wide, {
      hide: () => lying && dress(lying, { visibility: 'hidden' }),
      show: () => lying && undress(lying),
    })
    const flying = takeItem(placed.id, { x: spot[0], y: spot[1], wide })
    scene = withPlayer({ ...scene, entering: [...(scene.entering ?? []), placed.id] }, you, ({ active }) => ({ active: [...active, activeFrom(placed)] }))
    set(scene)
    begin(land(flying, scene, you, placed.id))
    await nap(170)
  }

  sound.rumble()
  for (const part of stoneParts()) move(part, [{ translate: '0 0' }, { translate: `0 ${DEPTH * stage.u}px` }], 380, { fill: 'forwards', easing: 'ease-in' })
  const stone = find('.altar')
  if (stone) move(stone, [{ opacity: 1 }, { opacity: 0 }], 160, { delay: 230, fill: 'forwards', easing: 'steps(4)' })
  await nap(390)
  scene = down(scene)
  set(scene)
  return scene
}

/** A loose Ritual flies to its square card, which lights up. */
export async function land(flying: ReturnType<typeof takeItem>, scene: TarokerScene, seat: number, id: RitualId, ms = 300) {
  const goal = squarePlace(scene, seat, id)
  const square = squareOf(scene, seat, id)
  if (!goal) return drop(flying.box)
  if (square) dress(square, { visibility: 'hidden' })
  sound.whoosh()
  try {
    await go(flying, [goal.x, goal.y], { wide: goal.wide, ms, arc: 5 })
  } finally {
    if (square) undress(square)
  }
  drop(flying.box)
  sound.settle(2)
  flareOf(scene, seat, id)
}

const SHOWN = { computer: 13, sideways: 8, upright: 10 }
/** Another player's Rituals come out of their portrait, stay up long enough to read, and go to their square cards. */
export async function arrive(from: TarokerScene, set: SetScene, laid: Entry<'ritual'>[], log: TarokerScene['log']): Promise<TarokerScene> {
  const [{ seat }] = laid
  const playing = laid.map(({ ritual: id, with: attached, wrapped }) => ({ id, with: attached, wrapped }))
  // A Specialty that Relic of Chance plays is used up at once.
  const active = playing.filter(({ id }) => !RITUALS[id].finds).map(activeFrom)
  // With effects off the table can be ahead already, and then they are there.
  const others = from.players[seat].active.filter(({ id }) => !active.some((each) => each.id === id))
  const scene: TarokerScene = { ...withPlayer(from, seat, () => ({ active: [...others, ...active] })), log, note: undefined }
  if (!level()) {
    set(scene)
    sound.tap()
    await nap(250)
    return scene
  }
  set(scene)
  const squares = playing.map(({ id }) => (active.some((each) => each.id === id) ? squareOf(scene, seat, id) : null))
  for (const square of squares) if (square) dress(square, { visibility: 'hidden' })
  const start = seatPlace(seat)
  const { u } = stage
  const wide = SHOWN[stage.shape] * u
  const apart = wide * 1.35
  const edge = ((laid.length - 1) / 2) * apart + wide * 0.8
  const middleX = Math.max(edge, Math.min(window.innerWidth - edge, start.x))
  const y = start.y + (stage.shape === 'computer' ? 17 : stage.shape === 'sideways' ? 11 : 19) * u
  const shown = laid.map((entry, i) => {
    const x = middleX + (i - (laid.length - 1) / 2) * apart
    const item = takeItem(entry.ritual, { ...start, wide: 2 * u }, { x, y, wide }, true)
    begin(go(item, [x, y], { wide, ms: 260, arc: 3, delay: i * 90 }))
    later(i * 90, () => sound.draw(i))
    const name = prop('ritual-named')
    name.textContent = [entry.ritual, entry.with].flatMap((id) => (id ? [ritualName(id)] : [])).join(' with ')
    name.style.cssText = `left:${x}px;top:${y + wide * 0.56}px;width:${apart * 0.98}px;font-size:${wide * 0.145}px`
    move(name, [{ opacity: 0 }, { opacity: 1 }], 160, { delay: 200 + i * 90, fill: 'backwards', easing: 'steps(4)' })
    return { item, name }
  })
  await nap(760 + laid.length * 120)
  for (const [i, { item, name }] of shown.entries()) {
    drop(name)
    item.box.querySelector('.ritual-glow')?.remove()
    const square = squares[i]
    if (square) begin(land(item, scene, seat, laid[i].ritual, 220))
    else begin(burnUp(item, [glowOf(laid[i].ritual), WHITE], i))
    await nap(90)
  }
  await nap(240)
  return scene
}
