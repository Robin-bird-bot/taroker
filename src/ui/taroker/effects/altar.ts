import type { Active, RitualId } from '../../../games/taroker/state'
import { burnUp, go } from '../../feel/cards'
import { float, kick, shake } from '../../feel/moves'
import { burst, WHITE } from '../../feel/particles'
import { begin, dress, drop, frames, later, level, mix, move, nap, prop, soft, undress } from '../../feel/run'
import { fadeOut } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { altarLayout } from '../layouts/altarPlaces'
import type { TarokerScene } from '../tableData'
import { ritualName } from '../words'
import { enter } from './entrances'
import { flareOf, glowOf, squareOf, squarePlace, takeItem } from './items'
import type { Entry } from './strike'
import { seatPlace, sizeNow, toPage, withPlayer, type SetScene } from './table'

/*
 * The altar rising out of the table, Rituals being laid on it, and coming into play once Begin is pressed.
 * What another player plays is shown for a moment beside their portrait.
 */

export const CHANCE: RitualId = 59
const DUST = ['#5c6d9e', '#303b61', '#a9b7dd']
const FIRE = ['#ffb42e', '#fff2a8']
/** How far below its place the stone waits, in units. */
const DEPTH = 70

const all = (selector: string) => [...(stage.element?.querySelectorAll<HTMLElement>(selector) ?? [])]
const stoneParts = () => all('.altar :is(.altar-stone, .candle, .altar-place, .altar-sky, .altar-begin)')

/** The stone comes up with a rumble and lands with dust. Then your Rituals drop in, one by one. */
export async function rise() {
  const stone = find('.altar-stone')
  if (!stone || !level()) return
  const { u } = stage
  sound.rumble()
  shake(1.6)
  for (const part of stoneParts()) {
    move(part, frames((k) => ({ translate: `${k < 0.9 ? (Math.random() - 0.5) * 0.35 * u : 0}px ${(1 - soft(k)) * DEPTH * u}px` }), 16), 560, { fill: 'backwards' })
  }
  const held = all('.altar-held > li')
  held.forEach((each, i) => {
    move(each, [{ translate: `0 ${-40 * u}px`, opacity: 0 }, { translate: '0 1%', opacity: 1, offset: 0.8 }, { translate: '0 0', opacity: 1 }], 300, { delay: 380 + i * 110, fill: 'backwards', easing: 'ease-out' })
    later(380 + i * 110, () => sound.draw(i))
  })
  await nap(560)
  sound.land(1)
  const { left, right, bottom } = stone.getBoundingClientRect()
  burst([(left + right) / 2, bottom], { n: 40, colors: DUST, speed: 2.4, up: 0.7, life: 34, spread: right - left })
  await nap(Math.max(0, 380 + (held.length - 1) * 110 + 300 - 560))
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
  const goneOld = from.players[to.you].active.findIndex(({ id }) => !to.players[to.you].active.some((active) => active.id === id))
  const away = gone !== undefined ? { id: gone, at: itemAt(`[data-held="${gone}"]`) } : goneOld >= 0 ? { id: from.players[to.you].active[goneOld].id, at: itemAt(`[data-place="${goneOld}"]`) } : null
  const wrapped = to.altar.findIndex((each, i) => each.wrapped && from.altar[i] && !from.altar[i].wrapped)
  set(to)
  if (!level()) return
  if (away?.at) begin(burnUp(takeItem(away.id, away.at), [glowOf(away.id), '#ff7f32', WHITE]))
  if (wrapped >= 0) {
    sound.page(1)
    kick(find(`[data-place="${old + wrapped}"]`), 1.12, 220)
  }
  const index = old + to.altar.length - 1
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

/** A Ritual in play, before anything has been picked for it. */
export const unpicked = ({ id, with: attached, wrapped }: Active): Active => ({ id, ...(attached && { with: { id: attached.id } }), ...(wrapped && { wrapped }) })

/**
 * Begin was pressed. Everything on the altar comes into play in turn and flies to its square card, and the stone sinks.
 * Gives back what the table then shows, and how far in the log that is.
 */
export async function leaveAltar(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<{ scene: TarokerScene; upTo: number }> {
  const { you } = to
  let upTo = from.log.length
  const laid: Entry<'ritual'>[] = []
  for (; upTo < to.log.length; upTo++) {
    const entry = to.log[upTo]
    if (entry.type !== 'ritual' || entry.did !== 'placed' || entry.seat !== you) break
    laid.push(entry)
  }
  // The rules lay everything out first. It is easier to follow when what Relic of Chance finds comes right after it.
  const found = laid.filter(({ via }) => via === CHANCE)
  const inOrder = laid.filter(({ via }) => via !== CHANCE).flatMap((entry) => (entry.ritual === CHANCE ? [entry, ...found] : [entry]))
  const down = (scene: TarokerScene): TarokerScene => ({ ...scene, isAltarDown: true, entering: undefined, altar: [], rituals: to.rituals, log: to.log.slice(0, upTo) })
  const inPlay = (id: RitualId) => to.players[you].active.find((active) => active.id === id)
  if (!level()) {
    const active = [...from.players[you].active, ...inOrder.flatMap(({ ritual }) => inPlay(ritual) ?? []).map(unpicked)]
    if (laid.length > 0) sound.magic()
    const scene = down(withPlayer(from, you, () => ({ active })))
    set(scene)
    return { scene, upTo }
  }

  let scene: TarokerScene = { ...from, entering: [] }
  set(scene)
  const layout = altarLayout(sizeNow(), from.rituals.length)
  /** What lies in the three places. */
  const there: (RitualId | null)[] = [...from.players[you].active.map(({ id }) => id), ...from.altar.map(({ id }) => id)]
  while (there.length < layout.places.length) there.push(null)
  let drawn = 0

  for (const { ritual, with: attached, wrapped, via } of inOrder) {
    const byChance = via === CHANCE
    const index = byChance ? Math.max(0, there.indexOf(null)) : there.indexOf(ritual)
    const { x: boxX, y: boxY, wide: units } = layout.places[index]
    const spot = toPage({ x: boxX + units / 2, y: boxY + units / 2 })
    const wide = units * stage.u
    const home = { x: spot[0], y: spot[1], wide }
    for (const [i, place] of all('.altar-place').entries()) {
      if (i === index) undress(place)
      else dress(place, { opacity: '0.35' })
    }
    // What Relic of Chance found drops onto a free place. Everything else lies there already.
    const loose = byChance ? takeItem(ritual, home) : null
    if (loose) {
      sound.draw(drawn++)
      move(loose.box, [{ translate: `0 ${-46 * stage.u}px`, rotate: '-30deg', opacity: 0 }, { translate: '0 0', rotate: '0deg', opacity: 1 }], 300, { easing: 'ease-in' })
      await nap(330)
    }
    const lying = loose?.box ?? find(`[data-place="${index}"] > button`)
    await enter({ id: ritual, with: attached, wrapped, via }, spot, wide, {
      hide: () => lying && dress(lying, { visibility: 'hidden' }),
      show: () => lying && undress(lying),
    })
    there[index] = null
    const active = inPlay(ritual)
    const flying = loose ?? takeItem(ritual, home)
    const left = [...(scene.entering ?? []), ritual]
    if (!active) {
      // Chance itself, or a Shovel it found: used up at once.
      scene = { ...scene, entering: left }
      set(scene)
      if (ritual !== CHANCE) begin(fadeOut(flying.box, 160))
      else {
        await burnUp(flying, ['#e8d48a', '#7a8a2a', WHITE])
        await sayKept(spot, to, from, 2 - found.length)
      }
      continue
    }
    scene = withPlayer({ ...scene, entering: left }, you, (player) => ({ active: [...player.active, unpicked(active)] }))
    set(scene)
    begin(land(flying, scene, you, ritual))
    await nap(170)
  }

  sound.rumble()
  for (const part of stoneParts()) move(part, [{ translate: '0 0' }, { translate: `0 ${DEPTH * stage.u}px` }], 380, { fill: 'forwards', easing: 'ease-in' })
  const altar = find('.altar')
  if (altar) move(altar, [{ opacity: 1 }, { opacity: 0 }], 160, { delay: 230, fill: 'forwards', easing: 'steps(4)' })
  await nap(390)
  scene = down(scene)
  set(scene)
  return { scene, upTo }
}
/** What Chance drew but could not play goes to your hand. */
async function sayKept(at: Spot, to: TarokerScene, from: TarokerScene, count: number) {
  const kept = to.rituals.filter((id) => !from.rituals.includes(id)).slice(0, Math.max(0, count))
  for (const id of kept) {
    sound.drop()
    float(at, ritualName(id), 'fx')
    await nap(500)
  }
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
export async function arrive(from: TarokerScene, to: TarokerScene, set: SetScene, laid: Entry<'ritual'>[], log: TarokerScene['log']): Promise<TarokerScene> {
  const [{ seat }] = laid
  const playing = laid.map((entry) => ({ entry, active: to.players[seat].active.find(({ id }) => id === entry.ritual) }))
  const scene: TarokerScene = { ...withPlayer(from, seat, (player) => ({ active: [...player.active, ...playing.flatMap(({ active }) => (active ? [unpicked(active)] : []))] })), log, note: undefined }
  if (!level()) {
    set(scene)
    sound.tap()
    await nap(250)
    return scene
  }
  set(scene)
  const squares = playing.map(({ entry }) => (scene.players[seat].active.some(({ id }) => id === entry.ritual) ? squareOf(scene, seat, entry.ritual) : null))
  for (const square of squares) if (square) dress(square, { visibility: 'hidden' })
  const start = seatPlace(seat)
  const { u } = stage
  const wide = SHOWN[stage.shape] * u
  const apart = wide * 1.35
  const edge = ((laid.length - 1) / 2) * apart + wide * 0.8
  const middleX = Math.max(edge, Math.min(window.innerWidth - edge, start.x))
  const y = start.y + (stage.shape === 'computer' ? 17 : stage.shape === 'sideways' ? 11 : 19) * u
  const shown = playing.map(({ entry }, i) => {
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
