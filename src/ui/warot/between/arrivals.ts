import { useLayoutEffect, useRef, type RefObject } from 'react'
import { kick } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { frames, level, move, nap, soft } from '../../feel/run'
import { secret, sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { OfferInfo, TarotInfo } from '../info'
import { SUIT_GLOWS } from '../pieces/art'

/* Everything that moves on the perk screen. */

/** The cards come up from below, still face down. */
export async function comeUp(cards: HTMLElement[]) {
  cards.forEach((card, i) => {
    const lean = (i - (cards.length - 1) / 2) * 9
    move(card, [{ transform: `translateY(${60 * stage.u}px) rotate(${lean}deg)`, opacity: 0 }, { transform: 'translateY(-4%)', opacity: 1, offset: 0.75 }, { transform: 'none', opacity: 1 }], 380, {
      delay: i * 85, fill: 'backwards', easing: 'ease-out',
    })
  })
  for (let i = 0; i < cards.length; i++) {
    sound.draw(i)
    await nap(85)
  }
  await nap(330)
}

/** One of them turns over. `show` changes its face while it is on edge. A Tarot, or a perk for more than one number, is welcomed with sparks. */
export async function turnUp(card: HTMLElement, { tarot, perk }: OfferInfo, show: () => void) {
  const inner = card.firstElementChild!
  move(inner, [{ scale: '1 1' }, { scale: '0 1.05' }], 90, { fill: 'forwards' })
  await nap(92)
  show()
  sound.flick(0.9)
  move(inner, [{ scale: '0 1.05' }, { scale: '1 1' }], 120, { fill: 'forwards' })
  const at = middle(card)
  const { width } = card.getBoundingClientRect()
  // How good it is, is for you alone.
  const isHeard = secret(true, false)
  if (tarot) {
    if (isHeard) sound.magic()
    ring(at, '#f2b632', 50, 3)
    burst(at, { n: 30, colors: ['#f2b632', '#fff6d8'], speed: 3, up: 1, life: 34, spread: width * 0.7 })
  } else if (perk.ranks.length > 1) {
    if (isHeard) sound.crownlet(perk.ranks.length)
    burst(at, { n: 12 * perk.ranks.length, colors: [SUIT_GLOWS[perk.suit], WHITE], speed: 2.4, up: 1, life: 30, spread: width * 0.7 })
  }
  await nap(95)
}

/** The cards you did not take burn away. */
export async function burnOthers(cards: HTMLElement[], taken: number) {
  cards.forEach((card, i) => {
    if (i === taken) return
    burst(middle(card), { n: 12, colors: ['#5d5666', WHITE], speed: 1.8, up: 0.8, life: 22, spread: card.offsetWidth * 0.7 })
    move(card, [{ opacity: 1 }, { opacity: 0, filter: 'brightness(.2)', transform: 'scale(.92)' }], 200, { fill: 'forwards', easing: 'steps(6)' })
  })
  sound.scorch(1)
  await nap(190)
}
/** With nothing left to do here, the card you took flies to your Tarots on the table. */
export async function flyToShelf(card: HTMLElement) {
  const [x, y] = middle(card)
  const place = find('.shelf.you .shelf-empty') ?? find('.shelf.you')
  const to: Spot = place ? middle(place) : [window.innerWidth / 2, window.innerHeight]
  sound.whoosh()
  card.style.zIndex = '5'
  move(
    card,
    frames((k) => {
      const m = soft(k)
      return { transform: `translate(${(to[0] - x) * m}px,${(to[1] - y) * m - Math.sin(Math.PI * k) * 8 * stage.u}px) scale(${1 - 0.72 * m})`, opacity: k > 0.9 ? 0 : 1 }
    }),
    420,
    { fill: 'forwards' },
  )
  await nap(430)
}
/** A Tarot that is deleted is blown to pieces. */
export function blowUp(card: Element) {
  if (!level()) return
  sound.boom(0)
  burst(middle(card), { n: 70, colors: [WHITE, '#f2b632', '#5d5666'], speed: 4, up: 1, life: 40, size: 4, spread: card.getBoundingClientRect().width * 0.7 })
}

const movable = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>('[data-moves]')]
/**
 * Once a card is taken there is more room. Everything slides from where it was to where it is now, also the card itself:
 * it is called the same among the choices and among your own.
 */
export function useSliding(box: RefObject<HTMLElement | null>, isChoosing: boolean) {
  const from = useRef<Map<string, DOMRect> | null>(null)
  useLayoutEffect(() => {
    const were = from.current
    from.current = null
    if (isChoosing || !were || !box.current || !level()) return
    for (const element of movable(box.current)) {
      const was = were.get(element.dataset.moves!)
      const is = element.getBoundingClientRect()
      if (!was || !is.width) continue
      const isTaken = was === were.get('taken')
      const by = `translate(${was.x + was.width / 2 - is.x - is.width / 2}px,${was.y + was.height / 2 - is.y - is.height / 2}px) scale(${was.width / is.width})`
      if (isTaken) {
        element.style.zIndex = '9'
        sound.whoosh()
      }
      move(element, [{ transform: by }, { transform: 'none' }], 300, { easing: 'steps(12)' }).onfinish = () => {
        element.style.zIndex = ''
        if (isTaken) sound.land(0.8)
      }
    }
  }, [box, isChoosing])
  /** Remembers where everything is, right before a card is taken. */
  return (taken: string) => {
    const now = new Map(movable(box.current!).map((element) => [element.dataset.moves!, element.getBoundingClientRect()]))
    from.current = now.set('taken', now.get(taken)!)
  }
}

/** A perk that lands in a slot flashes there, and one that is destroyed breaks to pieces. */
export function useSparks(box: RefObject<HTMLElement | null>, tarots: TarotInfo[]) {
  const last = useRef(tarots)
  useLayoutEffect(() => {
    const before = last.current
    last.current = tarots
    if (before === tarots) return
    for (const { id, slots } of tarots) {
      const old = before.find((tarot) => tarot.id === id)
      slots.forEach(({ perk }, i) => {
        const gone = old?.slots[i].perk
        if (!old || gone?.key === perk?.key) return
        const slot = box.current?.querySelector(`[data-own="${id}"] [data-slot="${i}"]`)
        if (!slot || !level()) return sound.pick(4)
        const at = middle(slot)
        if (gone) {
          sound.crack(1)
          burst(at, { n: 30, colors: [SUIT_GLOWS[gone.suit], '#0a0810', WHITE], speed: 3.2, up: 0.8, life: 30, size: 3 })
        }
        if (perk) {
          sound.clash(0.25)
          sound.magic()
          ring(at, SUIT_GLOWS[perk.suit], 34, 3)
          burst(at, { n: 26, colors: [SUIT_GLOWS[perk.suit], WHITE], speed: 2.6, up: 0.8, life: 30 })
          kick(slot, 1.5, 300)
        }
      })
    }
  }, [box, tarots])
}
