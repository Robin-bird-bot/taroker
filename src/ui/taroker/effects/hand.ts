import { isJoker } from '../../../engine/cards'
import { clean, isBlind, keyOf, turnBack, type TableCard } from '../../../games/taroker/cards'
import type { RitualId } from '../../../games/taroker/state'
import { backOfCard, burnUp, faceOfCard, go, takeOut, type Loose } from '../../feel/cards'
import { drawIn, poseOf } from '../../feel/moves'
import { burst, WHITE } from '../../feel/particles'
import { level, move, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle, stage } from '../../feel/stage'
import { holds } from '../rituals'
import { sameCards, yourself } from '../sight'
import type { TarokerScene } from '../tableData'
import { flareOf, glowOf } from './items'
import { goDark, openEyes } from './sight'
import { faceOf, fanCard, inFan, pile, withPlayer, without, type SetScene } from './table'

/* Cards and Tarots coming into your hand, changing in it, and leaving it. */

export const holdsCard = (hand: TableCard[], card: TableCard) => hand.some((other) => keyOf(other) === keyOf(card))
const backArt = () => backOfCard().src

/** Tarots take shape in your hand, one after another. */
export async function glowIn(tarots: readonly string[]) {
  if (!level()) return
  const cards = tarots.flatMap((id) => fanCard(id) ?? [])
  if (cards.length === 0) return
  sound.glow()
  cards.forEach((card, i) => {
    move(faceOf(card), [{ opacity: 0, translate: `0 ${-6 * stage.u}px`, filter: 'brightness(3)' }, { opacity: 1, translate: '0 0', filter: 'none' }], 300, { delay: i * 90, fill: 'backwards', easing: 'steps(8)' })
  })
  await nap(300 + cards.length * 90)
}

/** These come up from the pile, as what they really are. */
export async function bring(scene: TarokerScene, cards: TableCard[], set: SetScene, hand = [...scene.hand, ...cards.map(turnBack)]): Promise<TarokerScene> {
  let next: TarokerScene = { ...scene, hand }
  set(next)
  const fresh = new Set(cards.map(keyOf))
  /** You never see a new card first that goes dark at once. */
  const isUnseen = new Set(cards.filter(isBlind).map(keyOf))
  await drawIn(inFan().flatMap((element) => (fresh.has(element.dataset.card!) ? [{ element, isBack: isUnseen.has(element.dataset.card!) }] : [])), pile('draw'), backArt(), () => {
    next = withPlayer(next, scene.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
    set(next)
  })
  return next
}

/**
 * New cards come up from the pile until your hand is as the rules left it. What you could not see turns up first, and
 * other cards go dark after that. Then those that a Ritual turned into others turn over.
 */
export async function drawUp(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  let next = await openEyes(scene, to, set)
  const cards = sameCards(next.hand, to.hand)
  const fresh = cards.flatMap(({ before, after }) => (before ? [] : [after]))
  const asDrawn = cards.map(({ before, after }) => before ?? (isBlind(after) ? after : turnBack(clean(after))))
  if (fresh.length > 0) next = await bring(next, fresh, set, asDrawn)
  else if (asDrawn.length !== next.hand.length) set((next = { ...next, hand: asDrawn }))
  return turnCards(await goDark(next, to, set), to, set)
}

const isSame = (a: TableCard, b: TableCard) => (isJoker(a) || isJoker(b) ? isJoker(a) && isJoker(b) && a.joker === b.joker : a.rank === b.rank && a.suit === b.suit)
const [SCOUTING, CARDSMITH, SHAPESHIFT, NOBILITY, SHIFTING] = [75, 77, 78, 82, 217]
/** Which of your Rituals turned a card into another. */
function turnedBy(scene: TarokerScene, before: TableCard, after: TableCard): RitualId | null {
  const mayBe = isJoker(before) || isJoker(after) ? [SHAPESHIFT] : before.rank !== after.rank ? [SCOUTING, NOBILITY] : [CARDSMITH, SHIFTING]
  const isScouted = !isJoker(before) && ['3', '5', '7', '9'].includes(before.rank)
  const all = mayBe.filter((id) => yourself(scene).active.some((active) => holds(active, id)))
  return (isScouted ? all[0] : all.at(-1)) ?? null
}
/** You always see what a card was, and what it is now. */
export async function turnCards(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const now = new Map(to.hand.map((card) => [keyOf(card), card]))
  const turning = scene.hand.flatMap((before) => {
    const after = now.get(keyOf(before))
    // A curse has its own way of changing a card, and leaves a mark.
    const isCursed = after && (after.marks?.cursed ?? 0) > (before.marks?.cursed ?? 0)
    return after && !isCursed && !isSame(before, after) ? [{ before, after: { ...after, marks: before.marks }, by: turnedBy(scene, before, after) }] : []
  })
  if (turning.length === 0) return scene
  if (!level()) {
    const turned = new Map(turning.map(({ before, after }) => [before, after]))
    const next = { ...scene, hand: scene.hand.map((card) => turned.get(card) ?? card) }
    set(next)
    return next
  }
  for (const id of new Set(turning.map(({ by }) => by))) if (id !== null) flareOf(scene, scene.you, id)
  await nap(160)
  let next = scene
  await Promise.all(
    turning.map(async ({ after, by }, i) => {
      await nap(i * 80)
      const element = fanCard(keyOf(after))
      if (element) {
        move(faceOf(element), [{ scale: '1 1' }, { scale: '0 1.06' }], 110, { fill: 'forwards', easing: 'ease-in' })
        await nap(112)
      }
      next = { ...next, hand: next.hand.map((card) => (keyOf(card) === keyOf(after) ? after : card)) }
      set(next)
      if (!element) return
      sound.flick()
      sound.turn(i)
      move(faceOf(element), [{ scale: '0 1.06', filter: 'brightness(2.4)' }, { scale: '1 1', filter: 'none' }], 240, { fill: 'forwards' })
      const { top, height, width } = element.getBoundingClientRect()
      burst([middle(element)[0], top + height * 0.3], { n: 16, colors: [by === null ? WHITE : glowOf(by), WHITE], speed: 2, up: 1.1, life: 28, spread: width * 0.6 })
      await nap(180)
    }),
  )
  return next
}

/** Copies of cards in your fan, loose, where they are now. */
export const lift = (cards: TableCard[]): { card: TableCard; loose: Loose }[] =>
  cards.flatMap((card) => {
    const element = fanCard(keyOf(card))
    return element ? [{ card, loose: takeOut(isBlind(card) ? backOfCard() : faceOfCard(card), poseOf(element)) }] : []
  })

/** Cards that are out of the round leave your hand and burn. */
export async function burnOut(scene: TarokerScene, cards: TableCard[], colors: string[], set: SetScene): Promise<TarokerScene> {
  const next: TarokerScene = { ...scene, hand: without(scene.hand, cards) }
  const out = level() ? lift(cards) : []
  set(next)
  const { u } = stage
  await Promise.all(
    out.map(async ({ loose }, i) => {
      await nap(i * 70)
      await go(loose, [loose.at.x + (i - (out.length - 1) / 2) * 2 * u, loose.at.y - 15 * u], { ms: 260, lean: -8 + i * 5 })
      await burnUp(loose, colors, i)
    }),
  )
  return next
}
