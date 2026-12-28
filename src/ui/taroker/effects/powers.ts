import { keyOf, type TableCard } from '../../../games/taroker/cards'
import type { Spot as TableSpot } from '../../../games/taroker/state'
import { aimOff, aimTo } from '../../feel/arrow'
import { pixel } from '../../feel/canvas'
import { backOfCard, burnUp, faceOfCard, go, intoFan, ontoPile, takeOut, type Loose } from '../../feel/cards'
import { kick, poseOf, shake } from '../../feel/moves'
import { burst, ring, shot, WHITE } from '../../feel/particles'
import { begin, dress, drop, frames, level, move, nap, undress } from '../../feel/run'
import { dot, onCanvas } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { handKey } from '../spots'
import type { TarokerScene } from '../tableData'
import { flareOf, glowOf } from './items'
import { flyMark, toSeat } from './loose'
import { recount } from './recount'
import { THEIRS, type Entry } from './strike'
import { center, fanCard, onTable, pile, portrait, seatPlace, tarotFace, withPlayer, without, type SetScene } from './table'

/* What a player does with a card in their hand, or with a hand on the table, because of a Ritual. */

interface Used {
  scene: TarokerScene
  to: TarokerScene
  set: SetScene
  entry: Entry<'ritual'>
  isYou: boolean
}
type Power = (used: Used) => Promise<TarokerScene>

const GOLD = ['#ffb42e', WHITE]
const cardAt = ({ seat, hand, card }: TableSpot) => (card === undefined ? null : (onTable(handKey(seat, hand))?.cards[card] ?? null))
const tarotAt = ({ seat, hand, tarot }: TableSpot) => (tarot === undefined ? null : (onTable(handKey(seat, hand))?.tarots[tarot] ?? null))
const placeOf = (element: HTMLElement) => {
  const [x, y] = middle(element)
  return { x, y, wide: element.offsetWidth }
}
/** What you used leaves your hand. Another player's comes out of their portrait, face down until it is on the table. */
function used({ scene, to, entry, isYou }: Used): { cards: TableCard[]; loose: Loose[]; hand: TableCard[] } {
  if (!isYou) return { cards: [], loose: Array.from({ length: entry.cards ?? 1 }, () => takeOut(backOfCard(), seatPlace(entry.seat))), hand: scene.hand }
  const cards = without(scene.hand, to.hand)
  const loose = cards.flatMap((card) => {
    const element = fanCard(keyOf(card))
    return element ? [takeOut(faceOfCard(card), poseOf(element))] : []
  })
  return { cards, loose, hand: without(scene.hand, cards) }
}
/** You see where a rival is reaching before anything moves. */
async function point({ entry, isYou }: Used, goal: HTMLElement) {
  if (isYou) return
  const { x, y } = seatPlace(entry.seat)
  aimTo([x, y], middle(goal), THEIRS)
  await nap(620)
  aimOff()
}

/** A card from the hand takes the place of one on the table, which goes to whoever swapped them. */
const swapIn: Power = async (show) => {
  const { to, set, entry, isYou } = show
  let { scene } = show
  const { seat, ritual, on, took, put } = entry
  const target = on && cardAt(on)
  if (!on || !target || !took || !put) return scene
  await point(show, target)
  flareOf(scene, seat, ritual)
  const { u } = stage
  const home = placeOf(target)
  const spot: Spot = [home.x, home.y]
  const { loose, hand } = used(show)
  const [flying] = loose
  const old = takeOut(faceOfCard(took), home)
  dress(target, { visibility: 'hidden' })
  scene = { ...scene, hand }
  set(scene)
  if (flying) {
    if (!isYou) flying.box.replaceChildren(faceOfCard(put))
    sound.whoosh()
    await go(flying, spot, { wide: home.wide * 1.25, ms: 260, arc: 4 })
  }
  begin(go(old, [spot[0] + 3 * u, spot[1] - 5 * u], { lean: 24, ms: 200 }))
  if (flying) await go(flying, spot, { wide: home.wide, ms: 90 })
  sound.thud(2, 0.7)
  shake(0.8)
  burst(spot, { n: 14, colors: GOLD, speed: 2, up: 0.6, life: 22 })
  // The new card lies there. The hand still has its old number.
  const { played } = to.players[on.seat]
  scene = withPlayer(scene, on.seat, (player) => ({ played: player.played.map((each, i) => (i === on.hand ? { ...played[i], total: each.total } : each)) }))
  set(scene)
  undress(target)
  if (flying) drop(flying.box)
  scene = await recount(scene, to, set)
  if (!isYou) {
    await toSeat(old, seat)
    return scene
  }
  scene = { ...scene, hand: [...scene.hand, took] }
  set(scene)
  await intoFan(old, fanCard(keyOf(took)))
  return scene
}

/** A King burns, and what he gives flies to its button. */
const martyr: Power = async (show) => {
  const { to, set, entry, isYou } = show
  const { seat } = entry
  let { scene } = show
  const { cards, loose, hand } = used(show)
  scene = { ...scene, hand }
  set(scene)
  flareOf(scene, seat, entry.ritual)
  const [x, y] = center()
  const [king] = loose
  if (king) await go(king, [x, y], { wide: 14 * stage.u * (stage.shape === 'computer' ? 1 : 0.75), ms: 280, arc: 3 })
  sound.scythe()
  if (king) begin(burnUp(king, ['#ff2a3a', '#8f0f1a', WHITE]))
  const { handsLeft, discardsLeft } = to.players[seat]
  const goal = isYou ? find(`[data-spot="${handsLeft > scene.players[seat].handsLeft ? 'play' : 'discard'}"]`) : portrait(seat)
  if (goal) await flyMark([x, y], middle(goal), '#ff2a3a')
  scene = { ...withPlayer(scene, seat, () => ({ handsLeft, discardsLeft })), discards: [...scene.discards, ...cards] }
  set(scene)
  sound.coin()
  kick(goal, 1.12, 260)
  await nap(200)
  return scene
}

/** Two face cards are thrown away, one after the other. */
const royalty: Power = async (show) => {
  const { set, entry, isYou } = show
  const { cards, loose, hand } = used(show)
  let scene: TarokerScene = { ...show.scene, hand }
  set(scene)
  const goal = isYou ? pile('discard') : null
  await Promise.all(
    loose.map(async (card, i) => {
      await nap(i * 80)
      if (goal) return ontoPile(card, goal, i)
      const [x, y] = center()
      await go(card, [x, y], { wide: card.at.wide * 1.6, ms: 260, arc: 3 })
      await burnUp(card, [glowOf(entry.ritual), WHITE], i)
    }),
  )
  scene = { ...scene, discards: [...scene.discards, ...cards] }
  set(scene)
  return scene
}

/** A Tarot is lifted off a hand and burns. */
const sacrifice: Power = async (show) => {
  const { to, set, entry, isYou } = show
  let { scene } = show
  const { seat, ritual, on, tarot } = entry
  const target = on && tarotAt(on)
  if (!on || !target || !tarot) return scene
  await point(show, target)
  flareOf(scene, seat, ritual)
  const { cards, loose, hand } = used(show)
  scene = { ...scene, hand }
  set(scene)
  for (const [i, card] of loose.entries()) begin(isYou ? ontoPile(card, pile('discard'), i) : burnUp(card, [glowOf(ritual), WHITE]))
  const home = placeOf(target)
  const lifted = takeOut(tarotFace(tarot, false), home)
  dress(target, { visibility: 'hidden' })
  sound.crack(1)
  await go(lifted, [home.x, home.y - 6 * stage.u], { wide: home.wide * 1.4, ms: 220 })
  await burnUp(lifted, ['#ff1c1c', '#5a0a0a', WHITE])
  undress(target)
  return recount({ ...scene, discards: [...scene.discards, ...cards] }, to, set)
}

/** A card is dragged out of a rival's hand and snaps onto one of the player's own. */
const attract: Power = async (show) => {
  const { to, set, entry } = show
  let { scene } = show
  const { seat, ritual, on, to: into, took } = entry
  const target = on && cardAt(on)
  const goal = into === undefined ? null : onTable(handKey(seat, into))
  if (!on || !target || !goal || !took) return scene
  await point(show, target)
  const color = glowOf(ritual)
  flareOf(scene, seat, ritual)
  const home = placeOf(target)
  const card = takeOut(faceOfCard(took), home)
  dress(target, { visibility: 'hidden' })
  const row = goal.row.getBoundingClientRect()
  const spot: Spot = [row.right, row.top + row.height / 2]
  const [x, y] = onCanvas([home.x, home.y])
  const [endX, endY] = onCanvas(spot)
  sound.rise()
  shot(520, (cx, k) => {
    for (let i = 0; i < 26; i++) {
      const q = (i / 26 + k * 1.4) % 1
      dot(cx, x + (endX - x) * q, y + (endY - y) * q - (Math.sin(Math.PI * q) * 4 * stage.u) / pixel(), i % 3 ? 2 : 3, i % 2 ? color : '#ffd23a')
    }
  })
  move(card.box, frames((k) => ({ translate: `${(Math.random() - 0.5) * k * stage.u}px ${(Math.random() - 0.5) * k * stage.u}px` }), 14), 320)
  await nap(330)
  sound.whoosh()
  await go(card, spot, { ms: 230, arc: 2 })
  sound.thud(3, 0.8)
  shake(1.2)
  ring(spot, color, 30, 3)
  undress(target)
  for (const who of [on.seat, seat]) {
    const { played } = to.players[who]
    scene = withPlayer(scene, who, (player) => ({ played: player.played.map((each, i) => (played[i] ? { ...played[i], total: each.total } : each)) }))
  }
  set(scene)
  drop(card.box)
  return recount(scene, to, set)
}

const POWERS: Record<number, Power> = { 55: swapIn, 56: sacrifice, 84: martyr, 105: royalty, 241: swapIn, 242: attract }

export async function playPower(show: Used): Promise<TarokerScene> {
  const { scene, to, entry } = show
  if (level()) return POWERS[entry.ritual](show)
  // With effects off everything is there at once.
  sound.tap()
  const next: TarokerScene = { ...scene, players: to.players, hand: to.hand, discards: to.discards }
  show.set(next)
  await nap(250)
  return next
}
