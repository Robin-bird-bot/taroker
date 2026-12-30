import { keyOf } from '../../../games/taroker/cards'
import type { HandScore, ScoreStep } from '../../../games/taroker/scoring'
import type { TarotId, TableHand } from '../../../games/taroker/state'
import type { PublicLogEntry } from '../../../games/taroker/view'
import { aimOff, aimTo } from '../../feel/arrow'
import { canvasSize, fitCanvas } from '../../feel/canvas'
import { faceOfCard, go, takeOut, type Loose } from '../../feel/cards'
import { poseOf } from '../../feel/moves'
import { burst, shot, WHITE } from '../../feel/particles'
import { dress, drop, isSkipping, level, move, nap, undress } from '../../feel/run'
import { dot, within } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { colorOf } from '../../table/people'
import { rollScore } from '../scoring'
import { handKey } from '../spots'
import { type TarokerScene } from '../tableData'
import { countTo, playOnHand, showEach, suitsOf, type ChangedHand } from './onHand'
import { heldOf, isThemed, strikeThemed } from './themed'
import { fanCard, onTable, seatPlace, tarotFace, withPlayer, type OnTable, type SetScene } from './table'

export type Entry<Type> = Extract<PublicLogEntry, { type: Type }>
type EffectStep = Extract<ScoreStep, { type: 'effect' }>

/** Arrows from you, and from a rival. */
export const YOURS = '#d9a7ff'
export const THEIRS = '#ff5a4a'

/** What one Tarot does to a hand, from the steps of its score. */
export const stepBy = (hand: HandScore, tarot: TarotId) => hand.steps.findLast((step): step is EffectStep => step.type === 'effect' && step.by.kind === 'tarot' && step.by.id === tarot)

/** A light tap on something a Tarot was put on. */
export function tap(on: Element, at: Spot, color: string) {
  const { u } = stage
  sound.tap()
  move(on, [{ translate: '0 0' }, { translate: `${-0.6 * u}px ${0.4 * u}px` }, { translate: '0 0' }], 150)
  burst(at, { n: 10, colors: [WHITE, color], speed: 1.6, up: 0.4, life: 20 })
}

/** A hand on the table stops moving to its place before anything lands on it. */
function hold(place: OnTable) {
  const box = place.hand.closest('.columns')
  // On a phone the table scrolls. The same spot the table itself would scroll to.
  if (box) box.scrollTo({ top: place.hand.offsetTop + place.hand.offsetHeight - box.clientHeight, behavior: 'instant' })
  for (const animation of place.hand.getAnimations({ subtree: true })) if (animation instanceof CSSTransition) animation.finish()
}

/**
 * A Tarot put on a hand that is already on the table: an arrow, the card flies over, a light tap, then its own
 * animation while the number counts. `at` is its place in the log, which says which Tarot on the hand it is.
 */
export async function strike(from: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'tarot'>, at: number): Promise<TarokerScene> {
  const { seat, tarot, on } = entry
  if (isThemed(tarot)) return strikeThemed(from, to, set, entry, at)
  const owner = on!.seat
  const isYou = seat === to.you
  const held = heldOf(from, to, tarot)
  const index = to.players[owner].played.findIndex(({ tarots }) => tarots.some((each) => each.at === at))
  const [before, after] = [from.players[owner].played[index], to.players[owner].played[index]]
  const mine = after.tarots.find((each) => each.at === at)!
  const id = handKey(owner, index)

  // Where the cards come from, before they leave your hand.
  const start = (key: string) => {
    const card = isYou ? fanCard(key) : null
    return card ? poseOf(card) : seatPlace(seat)
  }
  const tarotStart = start(held)
  const burning = mine.cards.map((card) => ({ card, place: start(keyOf(card)) }))

  let scene: TarokerScene = { ...from, log: to.log, note: undefined, hand: to.hand, tarots: to.tarots }
  set(scene)
  const target = onTable(id)
  if (!target || !level()) {
    sound.tap()
    set(to)
    await nap(250)
    return to
  }
  hold(target)

  // ---- The arrow, and the card flies over
  const color = isYou ? YOURS : owner === seat ? colorOf(seat) : THEIRS
  aimTo([tarotStart.x, tarotStart.y], middle(target.row), color)
  await nap(isYou ? 160 : 620)
  const box = target.row.getBoundingClientRect()
  const wide = target.cards[0].offsetWidth * 0.8485
  const spot: Spot = [box.right, box.top + box.height / 2]
  const flying = takeOut(tarotFace(tarot, false), { ...tarotStart, lean: -16 }, { x: spot[0], y: spot[1], wide })
  sound.flick()
  await go(flying, spot, { wide, ms: 360, arc: 7 })
  aimOff()
  tap(target.hand, [spot[0] - wide / 2, spot[1]], color)
  await nap(150)

  // ---- It lies on the hand, which still has its old number
  const tarots = after.tarots.length > before.tarots.length ? after.tarots : [...before.tarots, mine]
  const put = (hand: TableHand, others: TableHand[]) =>
    withPlayer(scene, owner, () => ({ played: others.map((each, i) => (i === index ? hand : each)) }))
  scene = put({ ...after, tarots, total: before.total }, from.players[owner].played)
  set(scene)
  drop(flying.box)
  const place = onTable(id)!
  hold(place)
  const burned = place.burned.slice(place.burned.length - burning.length)
  await throwOn(burning.map(({ card, place: start }) => ({ face: faceOfCard(card), start })), burned)

  // ---- What it does
  const step = stepBy(after, tarot)
  const changed: ChangedHand = {
    cards: place.cards,
    suits: suitsOf(after),
    changes: step?.cards ?? [],
    hand: step?.hand ?? 0,
    tarot: place.tarots[tarots.indexOf(mine)] ?? null,
    others: tarots.length > after.tarots.length ? [...place.tarots.slice(0, -1), ...place.burned] : [],
    burned,
    count: (ms) => countTo(place.score, before.total, after.total, ms),
  }
  await playOnHand(tarot, changed)
  await nap(170)
  scene = put(after, from.players[owner].played)
  set(scene)
  if (tarot === 'world') await ringOfLight()
  scene = await changeOthers(scene, to, set, owner, index)
  return finish(scene, from, to, set, owner)
}

/** Cards that burn with a Tarot are thrown onto the hand one after another. */
async function throwOn(cards: { face: HTMLElement; start: ReturnType<typeof seatPlace> }[], places: HTMLElement[]) {
  if (places.length === 0) return
  for (const place of places) dress(place, { visibility: 'hidden' })
  const flying: Loose[] = []
  for (const [i, { face, start }] of cards.entries()) {
    const place = places[i]
    if (!place) continue
    const card = takeOut(face, start)
    flying.push(card)
    sound.whoosh()
    void go(card, middle(place), { wide: place.offsetWidth, ms: 300, arc: 6 }).then(() => sound.tap(), () => {})
    await nap(120)
  }
  await nap(230)
  undress(...places)
  drop(...flying.map(({ box }) => box))
}

/** The World runs a ring of light round the table. */
export async function ringOfLight() {
  sound.world(false)
  const table = find('.table-top')
  if (!table || isSkipping()) return
  fitCanvas()
  if (!canvasSize().width) return
  const { x, y, w, h } = within(table)
  const dots = 54
  shot(1100, (cx, k) => {
    const grown = Math.min(1, k * 3) * (k > 0.8 ? (1 - k) * 5 : 1)
    for (let i = 0; i < dots; i++) {
      const angle = (i / dots) * Math.PI * 2 + k * 2.4
      dot(cx, x + Math.cos(angle) * w * 0.48 * grown, y + Math.sin(angle) * h * 0.46 * grown, i % 3 ? 3 : 5, i % 3 === 1 ? '#8d19ee' : i % 3 ? '#3f9a4a' : '#ee9c07')
    }
  })
  await nap(650)
}

/** Other hands of the same player that The World reaches, or no longer reaches, light up one by one. */
export async function changeOthers(from: TarokerScene, to: TarokerScene, set: SetScene, owner: number, except: number): Promise<TarokerScene> {
  let scene = from
  for (const [i, before] of from.players[owner].played.entries()) {
    const after = to.players[owner].played.find(({ id }) => id === before.id)
    if (i === except || !after || before.total === after.total) continue
    const place = onTable(handKey(owner, i))
    const lit = stepBy(after, 'world')
    if (place && level()) {
      if (lit && after.total > before.total) await playOnHand('world', { cards: place.cards, suits: [], changes: lit.cards, hand: 0, tarot: null, others: [], burned: [], count: () => countTo(place.score, before.total, after.total) })
      else {
        const old = stepBy(before, 'world')
        if (old) showEach(place.cards, old.cards.map((points) => -points))
        await countTo(place.score, before.total, after.total)
      }
      await nap(200)
    }
    scene = withPlayer(scene, owner, ({ played }) => ({ played: played.map((hand, j) => (j === i ? after : hand)) }))
    set(scene)
  }
  return scene
}

/** The player's score rolls to what the rules say. */
async function finish(scene: TarokerScene, from: TarokerScene, to: TarokerScene, set: SetScene, owner: number) {
  const { score } = to.players[owner]
  await rollScore(owner, from.players[owner].score, score, owner === to.you)
  const next = withPlayer(scene, owner, () => ({ score }))
  set(next)
  await nap(180)
  return next
}
