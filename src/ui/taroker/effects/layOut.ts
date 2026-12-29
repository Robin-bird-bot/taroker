import { backOfCard, go, takeOut, turnUp } from '../../feel/cards'
import { poseOf, topOf } from '../../feel/moves'
import { dress, drop, later, level, move, nap, undress } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { choice as choiceOf, type CardChoice } from '../choices'
import type { TarokerScene } from '../tableData'
import { flareOf } from './items'
import { cardAt, center, drawPlace, fanCard, pile, seatPlace } from './table'

/* A Ritual asks you something: what you can pick from flies to where it then lies. The table shows it already, unseen. */

const all = (selector: string) => [...(stage.element?.querySelectorAll<HTMLElement>(selector) ?? [])]

export async function layOut(scene: TarokerScene) {
  const choice = choiceOf(scene)
  const { pending } = scene
  if (!choice || pending?.type !== 'pick' || !level()) return
  if (pending.ritual !== undefined) flareOf(scene, scene.you, pending.ritual)
  const veil = find('.choice')
  if (veil) move(veil, [{ opacity: 0 }, { opacity: 1 }], 160, { easing: 'steps(4)', pseudoElement: '::before' })
  if (choice.of === 'rituals') {
    const panel = find('.ritual-panel')
    if (panel) move(panel, [{ opacity: 0, translate: `0 ${3 * stage.u}px` }, { opacity: 1, translate: '0 0' }], 200, { easing: 'steps(6)' })
    sound.draw(2)
    return nap(200)
  }
  if (choice.of === 'skies') return skies()
  await cards(choice)
}

/** Three Constellations come down from the top of the table. */
async function skies() {
  const start = find('.legend')
  const [fromX, fromY] = start ? middle(start) : center()
  const cards = all('.choice-sky')
  cards.forEach((card, i) => {
    const [x, y] = middle(card)
    move(card, [{ transform: `translate(${fromX - x}px,${fromY - y}px) scale(.2)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'none', opacity: 1 }], 380, { delay: i * 90, fill: 'backwards', easing: 'ease-out' })
    later(i * 90, () => sound.star(i * 3, 8))
  })
  await nap(380 + cards.length * 90)
}

async function cards({ from, seat, spots }: CardChoice) {
  const lying = all('.choice-card')
  const [cx, cy] = center()
  const startOf = (element: HTMLElement) => {
    const id = element.dataset.choice!
    if (from === 'fan') {
      const held = fanCard(id)
      if (held) return poseOf(held)
    }
    const spot = spots?.[id]
    const there = spot ? cardAt(spot) : null
    if (there) {
      const [x, y] = middle(there)
      return { x, y, wide: there.offsetWidth, lean: 0 }
    }
    if (from === 'seat' && seat !== undefined) {
      const place = seatPlace(seat)
      return { ...place, wide: place.wide * 0.4 }
    }
    if (from === 'deck' || id === 'draw') return drawPlace()
    const top = id === 'discards' || id === 'discard' ? topOf(pile('discard')) : null
    if (top) return { x: top.middle[0], y: top.middle[1], wide: top.wide, lean: 0 }
    return { x: cx, y: cy, wide: 3 * stage.u, lean: 0 }
  }
  sound.riffle(3)
  const gap = from === 'deck' ? 40 : 35
  // Cards that leave your hand must not be seen twice.
  const held = from === 'fan' ? lying.flatMap((element) => fanCard(element.dataset.choice!) ?? []) : []
  const flights = lying.map((element, i) => {
    const [x, y] = middle(element)
    const face = element.firstElementChild!.cloneNode(true) as HTMLElement
    const isDrawn = from === 'deck'
    const card = takeOut(isDrawn ? backOfCard() : face, startOf(element), { x, y, wide: element.offsetWidth })
    return { card, face, isDrawn, trip: go(card, [x, y], { wide: element.offsetWidth, ms: 280, delay: i * gap, arc: isDrawn ? 3 : 2 }) }
  })
  for (const element of [...lying, ...held]) dress(element, { visibility: 'hidden' })
  await Promise.all(flights.map(({ trip }) => trip))
  if (from === 'deck') {
    await Promise.all(flights.map(async ({ card, face }, i) => {
      await nap(i * 50)
      await turnUp(card, face)
    }))
    await nap(120)
  }
  undress(...lying, ...held)
  drop(...flights.map(({ card }) => card.box))
}
