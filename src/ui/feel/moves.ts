import { pixel } from './canvas'
import { burst, ring, scatter, gather, WHITE } from './particles'
import { alive, bend, drop, frames, hold, isSkipping, later, level, mix, move, nap, onStop, prop, soft } from './run'
import { sound } from './sound'
import { middle, stage, type Spot } from './stage'

/* How cards, numbers and the table itself move. Everything here is measured on the page, in screen pixels. */

/** How far back a pile is tilted, in degrees. The same number is in Pile.css. */
export const TILT = 40

// ---------- The table ----------

const shaken = new Set<HTMLElement>()
/** Shakes the whole table for a moment, or what lies over it. */
export function shake(power: number, table = stage.element) {
  if (level() < 2 || isSkipping() || !table) return
  shaken.add(table)
  const going = alive()
  let left = 9
  let now = power
  const again = () => {
    if (!going()) return
    if (left-- <= 0) {
      shaken.delete(table)
      table.style.translate = ''
      return
    }
    const angle = Math.random() * Math.PI * 2
    table.style.translate = `${Math.round(Math.cos(angle) * now) * pixel()}px ${Math.round(Math.sin(angle) * now) * pixel()}px`
    now *= 0.72
    setTimeout(again, 32)
  }
  again()
}
onStop(() => {
  for (const table of shaken) table.style.translate = ''
  shaken.clear()
})

/** A side of the screen flashes red: the bottom when you lose something, the top for the player across the table. */
export function redSide(side: 'top' | 'low', weight: number) {
  const detail = level()
  if (!detail || isSkipping()) return
  const flash = prop(`red ${side}`)
  flash.style.setProperty('--a', `${(detail === 1 ? 0.35 : 1) * (0.55 + weight * 0.4)}`)
  flash.style.height = `${18 + weight * 12}vh`
  setTimeout(() => drop(flash), 700)
}

// ---------- Small things ----------

/** Something grows for a moment, to be noticed. */
export function kick(element: Element | null, by = 1.18, ms = 170) {
  if (element && level() && !isSkipping()) move(element, [{ scale: 1 }, { scale: by, offset: 0.3 }, { scale: 1 }], ms, { easing: 'ease-out' })
}

/** A number floats up from a spot. */
export function float([x, y]: Spot, text: string, kind: '' | 'fx' | 'bad' | 'attack' | 'defense' = '', big = 1) {
  if (isSkipping()) return
  const number = prop(`float ${kind === 'fx' ? 'fx-gain' : kind}`)
  number.textContent = text
  number.style.cssText = `left:${x}px;top:${y}px;font-size:${2.6 * big * parseFloat(stage.element?.style.getPropertyValue('--f') || '10')}px`
  move(
    number,
    [
      { transform: 'translate(-50%,0) scale(.4)', opacity: 1 },
      { transform: 'translate(-50%,-90%) scale(1.15)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-120%) scale(1)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 },
    ],
    640,
    { easing: 'steps(9)' },
  ).onfinish = () => drop(number)
}

/** Rectangles spreading out from under a card. */
export function ripple(under: Element, color: string, big = 1, parent: HTMLElement | null = null) {
  if (!level() || isSkipping()) return
  const { left, top, width, height } = under.getBoundingClientRect()
  for (const k of [0, 1]) {
    const box = prop('ripple', parent ?? document.body)
    box.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;color:${color}`
    const edge = document.createElement('i')
    box.append(edge)
    move(edge, [{ inset: '0px', opacity: k ? 0.55 : 1 }, { inset: `${-(2.6 - k * 0.9) * big * stage.u}px`, opacity: 0 }], 330 + k * 120, { delay: k * 50, easing: 'steps(9)', fill: 'both' }).onfinish = () => drop(box)
  }
}

// ---------- Where things are ----------

/** Where a card is on screen: its middle, how wide it is without its lean, and its lean in degrees. */
export interface Pose {
  x: number
  y: number
  wide: number
  lean: number
  /** How high it is for its width. */
  tall: number
}
export function poseOf(element: HTMLElement): Pose {
  const [x, y] = middle(element)
  const { a, b } = new DOMMatrix(getComputedStyle(element).transform)
  const rotate = parseFloat(getComputedStyle(element).rotate) || 0
  return { x, y, wide: element.offsetWidth * Math.hypot(a, b), lean: (Math.atan2(b, a) * 180) / Math.PI + rotate, tall: element.offsetHeight / element.offsetWidth }
}

/** The four corners of the top of a pile, which is tilted. */
export interface Top {
  middle: Spot
  wide: number
}
export function topOf(pile: Element | null): Top | null {
  const corners = [...(pile?.querySelectorAll('.pile-corner') ?? [])].map((corner) => corner.getBoundingClientRect())
  if (corners.length < 4) return null
  const [a, b, , d] = corners
  return { middle: [(a.left + d.left) / 2, (a.top + d.top) / 2], wide: Math.hypot(b.left - a.left, b.top - a.top) }
}

// ---------- Cards from a pile and onto one ----------

/** A card that is already in its place, and only has to get there. */
export interface Arrival {
  element: HTMLElement
  /** Stays face down all the way, like a card for the other player. */
  isBack?: boolean
}

/**
 * Cards leave a pile one at a time, turn over in the air and come down into their places.
 * `each` is called as each one leaves, so the pile can get shorter.
 */
export async function drawIn(cards: Arrival[], pile: Element | null, back: string, each: (index: number) => void, gap = 105) {
  const top = topOf(pile)
  const moving = level() > 0 && top !== null && !isSkipping()
  const inners: HTMLElement[] = []
  if (moving) {
    const { u } = stage
    cards.forEach(({ element, isBack }, i) => {
      const inner = element.firstElementChild
      if (!(inner instanceof HTMLElement)) return
      // The rest of the hand slides over. A new card is measured where it will end up.
      const { transition } = element.style
      element.style.transition = 'none'
      const { x, y, wide, lean } = poseOf(element)
      element.getBoundingClientRect()
      element.style.transition = transition
      const scale = wide / element.offsetWidth || 1
      const angle = (-lean * Math.PI) / 180
      const [fromX, fromY] = [top.middle[0] - x, top.middle[1] - y]
      const dx = (fromX * Math.cos(angle) - fromY * Math.sin(angle)) / scale
      const dy = (fromX * Math.sin(angle) + fromY * Math.cos(angle)) / scale
      const high = Math.min(dy, 0) - ((isBack ? 6 : 15) * u) / scale
      const small = top.wide / wide
      const path = (turned: number) => {
        const list = frames((k) => {
          const m = soft(k)
          const turn = isBack ? 0 : 180 * (1 - soft(Math.min(1, Math.max(0, (k - 0.12) / 0.5))))
          return {
            opacity: 1,
            transform:
              `translate(${bend(dx, dx * 0.42, 0, m)}px,${bend(dy, high, 0, m)}px) perspective(${90 * u}px) ` +
              `rotateX(${TILT * (1 - soft(Math.min(1, k * 2)))}deg) rotateY(${turn + turned}deg) scale(${mix(small, 1, m) + Math.sin(Math.PI * k) * 0.16})`,
          }
        })
        return [{ ...list[0], opacity: 0, offset: 0 }, { ...list[0], offset: 0.001 }, ...list.slice(1)]
      }
      const timing = { delay: i * gap, fill: 'backwards' as const }
      inners.push(inner)
      inner.classList.add('one-sided')
      move(inner, path(0), 540, timing)
      if (isBack) return
      const reverse = hold(document.createElement('img'), element)
      reverse.src = back
      reverse.alt = ''
      reverse.className = 'reverse one-sided'
      move(reverse, path(180), 540, timing).onfinish = () => drop(reverse)
    })
  }
  try {
    for (let i = 0; i < cards.length; i++) {
      each(i)
      sound.draw(i)
      later(moving ? 500 : 60, () => sound.settle(i))
      await nap(moving ? gap : 60)
    }
    await nap(moving ? 445 : 80)
  } finally {
    for (const inner of inners) inner.classList.remove('one-sided')
  }
}

/** A picture of a card, loose on the screen. Nothing on the table changes when it moves. */
export function loose(card: HTMLElement, { x, y, wide, tall }: Pose, className = 'fly'): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement
  const box = prop(className)
  const high = wide * tall
  box.style.cssText = `left:${x - wide / 2}px;top:${y - high / 2}px;width:${wide}px;--card-w:${wide}px`
  box.append(copy)
  return box
}

/** A card thrown onto a pile, spinning once on the way. Resolves as it lands. */
export async function throwTo(card: HTMLElement, from: Pose, pile: Element | null) {
  const top = topOf(pile)
  if (!level() || !top || isSkipping()) return nap(80)
  const flying = loose(card, from)
  sound.swing(0.12)
  const [dx, dy] = [top.middle[0] - from.x, top.middle[1] - from.y]
  const { u } = stage
  move(
    flying,
    frames((k) => {
      const m = soft(k)
      return {
        transform:
          `translate(${mix(0, dx, m)}px,${bend(0, Math.min(0, dy) - 16 * u, dy, m)}px) perspective(${90 * u}px) ` +
          `rotateX(${TILT * soft(k)}deg) rotateZ(${mix(from.lean, -360, m)}deg) scale(${mix(1, top.wide / from.wide, m) + Math.sin(Math.PI * k) * 0.12})`,
      }
    }),
    440,
    { fill: 'forwards' },
  )
  await nap(440)
  drop(flying)
}

/** A card just put on the table comes from where it was, turns level and lands with a knock. */
export async function putDown(place: HTMLElement | null, from: Pose | null, color: string) {
  const card = place?.firstElementChild
  if (!place || !card || !from || !level()) return sound.land(0.7)
  const [x, y] = middle(place)
  const { u } = stage
  place.style.zIndex = '21'
  sound.flick()
  move(
    card,
    frames((k) => {
      const m = k ** 1.5
      const high = Math.sin(Math.PI * k)
      return {
        transform:
          `translate(${mix(from.x - x, 0, m)}px,${mix(from.y - y, 0, m) - high * 4 * u}px) perspective(${70 * u}px) ` +
          `rotateX(${-14 * high}deg) rotateZ(${mix(from.lean, 0, m)}deg) scale(${mix(from.wide / place.offsetWidth, 1, m) + high * 0.22})`,
      }
    }),
    290,
  )
  try {
    await nap(290)
  } finally {
    place.style.zIndex = ''
  }
  sound.thud(1, 0.75)
  shake(0.7)
  ripple(place, color, 0.7)
}

/** The newest card on a pile appears there with a flash. */
export function popTop(pile: Element | null) {
  const card = pile?.querySelector('.pile-top > *')
  if (card && level() && !isSkipping()) {
    move(card, [{ filter: 'brightness(2.4)', scale: 0.5 }, { filter: 'brightness(1.4)', scale: 1.12, offset: 0.6 }, { filter: 'none', scale: 1 }], 200)
  }
}

/** The pieces of a destroyed card fly to its pile, or to a player's portrait, and the card is whole again there. */
export async function mend(piece: number, pile: Element | null, otherwise: Element | null = null) {
  const top = topOf(pile)
  const to = top?.middle ?? (otherwise && middle(otherwise))
  if (!level() || !to || !piece || isSkipping()) return
  sound.gather()
  gather(piece, to, top?.wide ?? 20)
  await nap(440)
  if (!top) return
  sound.built()
  ring(to, WHITE, (top.wide / pixel()) * 0.8)
  burst(to, { n: 8, colors: [WHITE, '#b98aff'], speed: 1.4, up: 0.6, life: 16, spread: top.wide * 0.8 })
}

/**
 * The cards left in a hand are pulled up one after another, turn red and burst. The hand is already empty: these are
 * copies. `each` is called as a card's pieces reach the pile.
 */
export function burnHand(cards: { id: string; element: HTMLElement; ink: string; hasPieces: boolean }[], pile: () => Element | null, each: (id: string) => void) {
  const { u } = stage
  const copies = cards.map(({ element, ...rest }, i) => {
    const copy = hold(element.cloneNode(true) as HTMLElement, null)
    copy.classList.add('burning')
    copy.style.zIndex = `${i}`
    return { copy, wide: element.offsetWidth, ...rest }
  })
  const box = prop('fan-area burn', stage.element)
  box.style.setProperty('--fan-card', (cards[0]?.element.closest('.fan-area') as HTMLElement | null)?.style.getPropertyValue('--fan-card') ?? '12')
  box.append(...copies.map(({ copy }) => copy))
  return async () => {
    if (!level()) {
      drop(box)
      copies.forEach(({ id }) => each(id))
      return
    }
    await nap(850)
    const ends: Promise<void>[] = []
    for (const [i, { copy, wide, id, ink, hasPieces }] of copies.entries()) {
      sound.scorch(i)
      const start = copy.style.transform
      copy.style.zIndex = `${50 + i}`
      move(
        copy,
        frames(
          (k) => ({
            transform: `translate(${(Math.random() - 0.5) * k * 1.6 * u}px,${-6.5 * u * soft(Math.min(1, k * 1.5)) + (Math.random() - 0.5) * k * u}px) ${start}`,
            filter: `brightness(${1 - 0.42 * k}) sepia(${Math.min(1, k * 2)}) saturate(${1 + 6 * k}) hue-rotate(${-44 * Math.min(1, k * 2)}deg)`,
          }),
          12,
        ),
        340,
        { fill: 'forwards' },
      )
      const end = async () => {
        await nap(340)
        const rect = copy.getBoundingClientRect()
        const at: Spot = [rect.left + rect.width / 2, Math.min(rect.top + rect.height * 0.42, window.innerHeight - 2 * u)]
        copy.style.visibility = 'hidden'
        sound.burnt(i)
        shake(1.6)
        ring(at, '#ff4a3d', 26, 2)
        burst(at, { n: 26, colors: ['#ff4a3d', '#c51108', '#7a0b0b', WHITE, '#ff7f32'], speed: 2.8, up: 1.6, life: 40, size: 4, spread: wide * 0.7 })
        if (hasPieces) {
          const piece = scatter(at, wide * 0.8, 0.4, ink)
          await nap(240)
          await mend(piece, pile())
        }
        each(id)
      }
      const ending = end()
      // When everything is stopped this is not being waited for yet.
      ending.catch(() => {})
      ends.push(ending)
      await nap(190)
    }
    await Promise.all(ends)
    drop(box)
  }
}
