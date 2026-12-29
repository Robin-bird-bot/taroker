import { isBlind, keyOf } from '../../../games/taroker/cards'
import { kick } from '../../feel/moves'
import { burst } from '../../feel/particles'
import { later, level, move, nap } from '../../feel/run'
import { sound } from '../../feel/sound'
import { middle } from '../../feel/stage'
import { sameCards } from '../sight'
import type { TarokerScene } from '../tableData'
import { faceOf, fanCard, type SetScene } from './table'

/* Your cards go dark, and come back. It is the same card in the same place, though the table knows it by another name. */

/** A card that takes the place of another is there already. It does not come up from below like a new one. */
const stays = (keys: string[]) =>
  keys.flatMap((key) => {
    const element = fanCard(key)
    for (const animation of element?.getAnimations() ?? []) if (animation instanceof CSSTransition) animation.finish()
    return element ?? []
  })

/** What you could not see turns up again. */
export async function openEyes(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const opened = sameCards(scene.hand, to.hand).filter(({ before, after }) => before && isBlind(before) && !isBlind(after))
  if (opened.length === 0) return scene
  const now = new Map(opened.map(({ before, after }) => [before, after]))
  const next: TarokerScene = { ...scene, hand: scene.hand.map((card) => now.get(card) ?? card) }
  set(next)
  const cards = stays(opened.map(({ after }) => keyOf(after)))
  if (!level()) return next
  sound.flick(1)
  for (const card of cards) move(faceOf(card), [{ scale: '0 1.05', filter: 'brightness(2)' }, { scale: '1 1', filter: 'none' }], 200)
  await nap(170)
  return next
}

/** Cards you hold go dark: quick and quiet, and covered already when the eye opens over them. */
export async function goDark(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const shut = sameCards(scene.hand, to.hand).filter(({ before, after }) => before && isBlind(after) && keyOf(before) !== keyOf(after))
  if (shut.length === 0) return scene
  const now = new Map(shut.map(({ before, after }) => [before, after]))
  const next: TarokerScene = { ...scene, hand: scene.hand.map((card) => now.get(card) ?? card) }
  set(next)
  const cards = stays(shut.map(({ after }) => keyOf(after)))
  if (!level()) return next
  await eyesOpen(cards)
  return next
}
/** The eye that means a card is Blind opens over it. */
export async function eyesOpen(cards: HTMLElement[]) {
  if (cards.length === 0 || !level()) return
  sound.shut()
  for (const card of cards) {
    const eye = card.querySelector('.burden-blind')
    if (eye) move(eye, [{ filter: 'brightness(0)' }, { filter: 'brightness(0)', offset: 0.35 }, { filter: 'brightness(1.8)', offset: 0.7 }, { filter: 'none' }], 460, { easing: 'steps(8)' })
    kick(faceOf(card), 1.04, 160)
    later(190, () => burst(middle(card), { n: 10, colors: ['#fff6dc', '#f6cf78'], speed: 1.6, up: 0.3, g: 0, life: 30, spread: card.getBoundingClientRect().width * 0.5 }))
  }
  await nap(320)
}
