import { spellText } from '../../../games/warot/goods'
import type { LogEntry } from '../../../games/warot/log'
import type { PlayingCard } from '../../../engine/cards'
import { kick, poseOf, shake, topOf } from '../../feel/moves'
import { dress, drop, hold, isSkipping, later, level, move, nap, undress } from '../../feel/run'
import { stage } from '../../feel/stage'
import { art } from '../pieces/art'
import { cardIn, inFan, laneOf, pictureOf, pileOf, portraitOf, theirCards, type Telling } from '../shows/telling'
import type { Lane } from '../tableData'
import { SCALE } from './pen'

/*
 * What a spell asks of the table. It plays with loose copies of the cards, which can fly about, while the real ones are
 * hidden. Once it has hit, the copies go and the table shows how things now stand.
 */

export type CastEntry = Extract<LogEntry, { type: 'cast' }>
export interface Target {
  seat: number
  lane: Lane
}
/** A loose copy of a card. Where there is none, it is a place on the table. */
export type Copy = HTMLImageElement
interface Facts {
  seat: number
  lane: Lane | null
  /** The place it belongs to, which stays where it is. */
  cell: HTMLElement
  isThere: boolean
  /** No spell does anything to it: it only shakes. */
  shrugs: boolean
  /** Where the wind has carried it. */
  carried?: DOMRect
}
interface Box {
  left: number
  top: number
  width: number
  height: number
}
const sameCard = (a: PlayingCard | null, b: PlayingCard | null) => JSON.stringify(a) === JSON.stringify(b)
const middleOf = ({ left, top, width, height }: Box) => ({ x: left + width / 2, y: top + height / 2 })
/** From the middle of one place to the middle of another. */
const way = (from: Box, to: Box) => [middleOf(to).x - middleOf(from).x, middleOf(to).y - middleOf(from).y]
const boxOf = (element: Element) => element.getBoundingClientRect()
/** How wide the cards on the table are. */
const laneWide = () => stage.element?.querySelector<HTMLElement>('.lane:not(.sent)')?.offsetWidth ?? 60

/** A change of an element, at the chosen speed. */
function glide(element: HTMLElement, frames: Keyframe[], ms: number, more: KeyframeAnimationOptions = {}) {
  const animation = move(element, frames, ms, more)
  if (isSkipping()) animation.finish()
  return animation
}
/** It is waited for later. Until then nobody minds if everything is stopped. */
const started = <T>(going: Promise<T>) => {
  going.catch(() => {})
  return going
}

export type CastTable = ReturnType<typeof castTable>
/** `seat` has cast it. `ends` is how the cards it changed look when it is over. */
export function castTable(t: Telling, entry: Pick<CastEntry, 'seat' | 'spell' | 'mana' | 'at' | 'hits' | 'shrugged' | 'changed'>) {
  const { from, to, sideOf, isMine } = t
  const { seat } = entry
  const other = 1 - seat
  const spell = spellText(entry.spell)
  const changed = entry.changed ?? []
  const [below, above] = ['under', 'over'].map((name) => {
    const layer = document.createElement('div')
    layer.className = `spell-air ${name}`
    layer.setAttribute('aria-hidden', 'true')
    return hold(layer)
  })
  const hidden: HTMLElement[] = []
  const hide = (element: HTMLElement | null | undefined) => {
    if (!element || hidden.includes(element)) return
    hidden.push(element)
    dress(element, { visibility: 'hidden' })
  }
  const facts = new Map<Copy, Facts>()
  const factsOf = (copy: Copy) => facts.get(copy)!

  // ---------- Copies ----------

  const srcOf = (card: PlayingCard | null, whose: number) => pictureOf(card, sideOf(whose)).src
  function copyAt({ left, top, width, height }: Box, src: string, fact: Omit<Facts, 'cell'>): Copy {
    const cell = document.createElement('div')
    cell.className = 'spell-cell'
    cell.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
    const copy = new Image()
    Object.assign(copy, { src, alt: '' })
    if (!fact.isThere) copy.style.visibility = 'hidden'
    cell.append(copy)
    below.append(cell)
    facts.set(copy, { ...fact, cell })
    return copy
  }
  /** One that flies away from its place, below what is drawn or `over` it. */
  function loose(src: string, { left, top, width, height }: Box, over = false): Copy {
    const copy = new Image()
    Object.assign(copy, { src, alt: '', className: 'spell-loose' })
    copy.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
    ;(over ? above : below).append(copy)
    return copy
  }

  const lanes = new Map<string, Copy>()
  const at = (whose: number, lane: Lane): Copy => {
    const key = `${whose}-${lane}`
    const known = lanes.get(key)
    if (known) return known
    const held = t.scene().players[whose].lanes[lane]
    const real = cardIn(laneOf(sideOf(whose), lane))
    const copy = copyAt(boxOf(real), srcOf(held?.card ?? null, whose), {
      seat: whose, lane, isThere: held !== null, shrugs: (entry.shrugged ?? []).some((one) => one.seat === whose && one.lane === lane),
    })
    if (held) hide(real)
    lanes.set(key, copy)
    return copy
  }
  const rowOf = (whose: number) => t.scene().players[whose].lanes.flatMap((held, lane) => (held ? [at(whose, lane)] : []))

  /** Where somebody's hand is, for cards that come from there or go there. */
  function handBox(whose: number): Box {
    const wide = laneWide() * 0.8
    const mine = isMine(whose)
    const face = mine ? null : (theirCards(sideOf(whose)).at(-1) ?? portraitOf(sideOf(whose)))
    const { x, y } = face ? middleOf(boxOf(face)) : { x: window.innerWidth / 2, y: window.innerHeight - wide * 0.4 }
    return { left: x - wide / 2, top: Math.max(y, wide * 0.3) - wide * 0.7, width: wide, height: wide * 1.4 }
  }
  /** A card in the fan, as if it did not lean. */
  const upright = (element: HTMLElement): Box => {
    const { x, y, wide } = poseOf(element)
    return { left: x - wide / 2, top: y - wide * 0.7, width: wide, height: wide * 1.4 }
  }
  const fanCard = (key: string) => inFan().find((element) => element.dataset.card === key)
  const handCopy = (element: HTMLElement | undefined, card: PlayingCard | null, box = element ? upright(element) : handBox(seat)) => {
    const copy = copyAt(box, srcOf(card, seat), { seat, lane: null, isThere: true, shrugs: false })
    hide(element)
    return copy
  }
  let inHand: Copy[] | null = null
  /** The cards in the hand of whoever casts it. Of your own only those it does something to. */
  const hand = () =>
    (inHand ??= isMine(seat)
      ? from.hand.filter((held) => JSON.stringify(held.numbers) !== JSON.stringify(to.hand.find(({ key }) => key === held.key)?.numbers)).map((held) => handCopy(fanCard(held.key), held.card))
      : theirCards(sideOf(seat)).length > 0
        ? theirCards(sideOf(seat)).map((element) => handCopy(element, null))
        : [handCopy(undefined, null)])

  let single: Copy | null = null
  /** The card that leaves a hand for the table. */
  const handCard = (): Copy => {
    if (single) return single
    const whose = entry.at[0]?.seat ?? seat
    const gone = isMine(whose) ? from.hand.find(({ key }) => !to.hand.some((held) => held.key === key)) : undefined
    single = handCopy(gone ? fanCard(gone.key) : theirCards(sideOf(whose)).at(-1), gone?.card ?? null, gone ? undefined : handBox(whose))
    factsOf(single).seat = whose
    return single
  }
  let pile: Copy | null = null
  const deck = (): Copy => {
    if (pile) return pile
    const top = topOf(pileOf(sideOf(seat), 'deck'))
    const box = top ? { left: top.middle[0] - top.wide / 2, top: top.middle[1] - top.wide * 0.7, width: top.wide, height: top.wide * 1.4 } : handBox(seat)
    return (pile = copyAt(box, srcOf(null, seat), { seat, lane: null, isThere: true, shrugs: false }))
  }
  /** Any number of cards of the caster, in play and in the hand. */
  let chosen: { copy: Copy; end: string }[] | null = null
  const pickedOnes = () => {
    if (chosen) return chosen
    const used = new Set<string>()
    chosen = changed.flatMap(({ lane, from: was, to: is }) => {
      if (lane !== null) return [{ copy: at(seat, lane), end: srcOf(is, seat) }]
      const held = from.hand.find(({ key, card }) => !used.has(key) && sameCard(card, was))
      if (!held) return []
      used.add(held.key)
      return [{ copy: handCopy(fanCard(held.key), held.card), end: srcOf(is, seat) }]
    })
    // Cards in the hand of somebody else change where nobody sees it.
    if (chosen.length === 0) chosen = [{ copy: handCopy(theirCards(sideOf(seat)).at(-1), null), end: srcOf(null, seat) }]
    return chosen
  }

  /** What a card at some place has become, as far as it can be seen. */
  const endOf = (copy: Copy) => {
    const { seat: whose, lane } = factsOf(copy)
    const change = changed.find((one) => one.seat === whose && one.lane === lane)
    return change ? srcOf(change.to, whose) : copy.src
  }
  const any = (ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const, suits = ['cups', 'pentagrams', 'swords', 'wands'] as const): PlayingCard => ({
    rank: ranks[Math.floor(Math.random() * ranks.length)], suit: suits[Math.floor(Math.random() * suits.length)],
  })

  // ---------- What happens to them ----------

  const shiver = (copy: Copy) => void (copy.isConnected && glide(copy, [{ transform: 'none' }, { transform: 'translateX(-4%) scale(1.05)', offset: 0.25 }, { transform: 'translateX(4%) scale(1.05)', offset: 0.5 }, { transform: 'translateX(-2%)', offset: 0.75 }, { transform: 'none' }], 320))
  /** Only for cards that a spell can do something to. The others shake. */
  const unless = (copy: Copy, act: () => void) => (factsOf(copy)?.shrugs ? shiver(copy) : act())
  const end = async (loose: Copy, ms: number) => {
    await nap(ms)
    loose.remove()
  }

  const table = {
    at,
    /** The card on the other side of the same lane. */
    across: (copy: Copy) => at(1 - factsOf(copy).seat, factsOf(copy).lane!),
    foes: () => rowOf(other),
    owns: () => rowOf(seat),
    hand,
    card: handCard,
    deck,
    picked: () => pickedOnes().map(({ copy }) => copy),

    /** The whole table shakes, and the copies with it. */
    shake(power: number) {
      if (level() < 2 || isSkipping()) return
      shake(power * 0.8)
      for (const layer of [below, above]) shake(power * 0.5, layer)
    },
    flash(color: string, strength = 0.55) {
      if (level() < 2 || isSkipping()) return
      const light = document.createElement('div')
      light.className = 'spell-flash'
      light.style.background = color
      hold(light)
      glide(light, [{ opacity: strength }, { opacity: 0 }], 260, { easing: 'ease-out' }).onfinish = () => drop(light)
    },
    /** Hit from some direction: it is white for a moment, flies back and comes to rest again. `far` is in cards. */
    knock(copy: Copy, aim: number, far: number, stops = 55, squeezed?: number) {
      const wide = boxOf(factsOf(copy).cell).width * far
      const [x, y] = [Math.cos(aim) * wide, Math.sin(aim) * wide]
      const side = x < -1 ? -1 : 1
      const isBig = far > 0.3
      const ms = (isBig ? 620 : 430) + stops
      if (stops) glide(copy, [{ filter: 'brightness(8)' }, { filter: 'brightness(8)', offset: 0.7 }, { filter: 'none' }], stops * 1.6)
      glide(copy, [
        { transform: 'scale(.95)', offset: 0 },
        { transform: 'scale(.95)', offset: stops / ms, easing: 'cubic-bezier(.1,.8,.3,1)' },
        { transform: `translate(${x}px,${y}px) rotate(${side * (isBig ? 13 : far * 32)}deg) scale(${squeezed ?? (isBig ? 0.8 : 0.88)})`, offset: stops / ms + 0.2, easing: 'cubic-bezier(.5,0,.6,1)' },
        { transform: `translate(${-x * 0.16}px,${-y * 0.16}px) rotate(${-side * far * 10}deg) scale(1.05)`, offset: 0.72 },
        { transform: 'none' },
      ], ms)
    },
    /** The cards beside one that was hit are pushed away. */
    others(copy: Copy, far: number) {
      const { seat: whose, cell } = factsOf(copy)
      for (const beside of rowOf(whose)) {
        if (beside === copy) continue
        const side = Math.sign(boxOf(factsOf(beside).cell).left - boxOf(cell).left)
        glide(beside, [{ transform: 'none' }, { transform: `translate(${side * cell.offsetWidth * far}px,${-cell.offsetWidth * far * 0.7}px) rotate(${side * far * 50}deg)`, offset: 0.3 }, { transform: 'none' }], 320, { easing: 'ease-out' })
      }
    },
    /** What the spell does to a card in numbers, read from the spell itself. `count`: how often it was hit before. */
    pop(copy: Copy, { count = 0 } = {}) {
      const fact = facts.get(copy)
      if (fact && (!fact.isThere || fact.shrugs)) return
      const [text, ...icons] = popText(spell, entry, from.players[other].mana)
      if (!text) return
      const { left, top, width, height } = boxOf(fact?.cell ?? copy)
      const sign = document.createElement('b')
      sign.className = `spell-pop ${entry.at.length === 0 && !fact ? 'small' : ''}`
      for (const name of icons) sign.append(Object.assign(new Image(), { src: art(name), alt: '', className: 'px' }))
      sign.append(text)
      sign.style.cssText = `left:${left + width / 2 + count * 18}px;top:${top + height * 0.45 - count * 26}px;--u:${stage.u}px`
      hold(sign)
      glide(sign, [
        { transform: 'translate(-50%,-20%) scale(.3)', opacity: 0 },
        { transform: 'translate(-50%,-80%) scale(1.6)', opacity: 1, offset: 0.12 },
        { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, offset: 0.24 },
        { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, offset: 0.78 },
        { transform: 'translate(-50%,-110%) scale(1)', opacity: 0 },
      ], 1250, { delay: 60, fill: 'both' }).onfinish = () => drop(sign)
    },
    scorch: (copy: Copy) => unless(copy, () => void (copy.style.filter = 'brightness(.62) sepia(.5) saturate(1.6)')),
    frost: (copy: Copy, isDeep = false) => unless(copy, () => void (copy.style.filter = `grayscale(1) sepia(1) hue-rotate(165deg) ${isDeep ? 'saturate(2.6) brightness(1.2)' : 'saturate(2) brightness(1.1)'}`)),
    rage: (copy: Copy) => unless(copy, () => {
      copy.style.filter = 'grayscale(1) sepia(1) hue-rotate(-42deg) saturate(3.6)'
      const shaking = Array.from({ length: 12 }, (_, i) => ({ transform: `translate(${i % 2 ? 3 : -3}px,${(i % 3) - 1}px) scale(${1.2 - i * 0.012})` }))
      glide(copy, [{ transform: 'none' }, { transform: 'scale(1.28)', offset: 0.1 }, ...shaking, { transform: 'none' }], 800)
    }),
    cleanse: (copy: Copy) => unless(copy, () => {
      glide(copy, [{ filter: 'brightness(6)' }, { filter: 'brightness(1.5)', offset: 0.5 }, { filter: 'none' }], 700)
      glide(copy, [{ transform: 'none' }, { transform: 'translateY(-10px) scale(1.12)', offset: 0.3 }, { transform: 'none' }], 700, { easing: 'ease-out' })
    }),
    pulse(copy: Copy) {
      glide(copy, [{ filter: 'brightness(5)' }, { filter: 'none' }], 300)
      glide(copy, [{ transform: 'scale(.9)' }, { transform: 'scale(1.12)', offset: 0.3 }, { transform: 'none' }], 420, { easing: 'ease-out' })
    },
    /** It trembles more and more. At 1 it is still again. */
    tremble: (copy: Copy, q: number) => void (copy.style.transform = q >= 1 ? '' : `translate(${(Math.random() - 0.5) * 6 * q}px,${(Math.random() - 0.5) * 4 * q}px)`),

    // ---------- Cards that move ----------

    /** A card from the hand slips under the leaves of a lane, and leaps out of them. */
    sneak(card: Copy, lane: Copy) {
      const [a, b] = [boxOf(card), boxOf(factsOf(lane).cell)]
      const flying = loose(card.src, a)
      const [x, y] = way(a, b)
      card.style.visibility = 'hidden'
      lane.src = card.src
      glide(flying, [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${x * 0.55}px,${y + b.height * 0.22}px) rotate(-14deg) scale(1.05,.8)`, opacity: 0.9, offset: 0.6 },
        { transform: `translate(${x}px,${y + b.height * 0.1}px) scale(1.1,.6)`, opacity: 0 },
      ], 300, { easing: 'ease-in', fill: 'forwards' })
      void started(end(flying, 300))
    },
    pounce(lane: Copy) {
      lane.style.visibility = ''
      glide(lane, [
        { transform: 'translateY(22%) scale(.4,.7)', filter: 'brightness(4)' },
        { transform: 'translateY(-34%) rotate(-9deg) scale(1.55)', filter: 'none', offset: 0.52, easing: 'cubic-bezier(.7,0,1,.5)' },
        { transform: 'scale(1.1,.88)', offset: 0.8 },
        { transform: 'none' },
      ], 300, { easing: 'ease-out' })
    },
    /** Cards change places. */
    mix(cards: Copy[], ms: number): Promise<void> {
      const into = placesAfter(t, seat)
      const boxes = cards.map((card) => boxOf(factsOf(card).cell))
      cards.forEach((card, i) => {
        const target = cards.findIndex((one) => factsOf(one).lane === into.get(factsOf(card).lane!))
        if (target < 0) return
        const far = boxes[target].left - boxes[i].left
        glide(card, [{ transform: 'none' }, { transform: `translate(${far * 0.5}px,${[-18, 12, -8, 14, -12][i % 5]}%) scale(.86)`, offset: 0.5 }, { transform: `translateX(${far}px)` }], ms, { easing: 'ease-in-out', fill: 'forwards' })
      })
      return started(nap(ms))
    },
    /** The hand comes up in a row. `places` are on the canvas. */
    present(places: { x: number; y: number }[], wide: number, ms: number): { copy: Copy; rest: string }[] {
      return hand().map((card, i) => {
        const a = boxOf(card)
        const copy = loose(card.src, a, true)
        const { x, y } = middleOf(a)
        const rest = `translate(${places[i].x * SCALE - x}px,${places[i].y * SCALE - y}px) rotate(${(i - (places.length - 1) / 2) * 4}deg) scale(${wide / a.width})`
        card.style.visibility = 'hidden'
        glide(copy, [{ transform: 'none' }, { transform: rest }], ms - 60 + i * 30, { easing: 'cubic-bezier(.2,.8,.3,1.15)', fill: 'forwards' })
        return { copy, rest }
      })
    },
    jolt({ copy, rest }: { copy: Copy; rest: string }) {
      copy.classList.add('charged')
      glide(copy, [
        { transform: `${rest} scale(1.25)`, filter: 'brightness(7)' },
        ...Array.from({ length: 8 }, (_, i) => ({ transform: `${rest} translate(${i % 2 ? 2 : -2}px,${(i % 3) - 1}px)`, filter: i % 2 ? 'brightness(1.5)' : 'brightness(1)' })),
        { transform: rest, filter: 'none' },
      ], 420)
    },
    putBack(shown: { copy: Copy; rest: string }[], ms: number): Promise<void> {
      shown.forEach(({ copy, rest }, i) => glide(copy, [{ transform: rest }, { transform: 'none' }], ms - 60 + i * 30, { easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' }))
      return started(nap(ms - 60 + shown.length * 30))
    },
    whirl(copy: Copy, ms: number): Promise<void> {
      if (factsOf(copy).shrugs) shiver(copy)
      else {
        const wide = boxOf(copy).width
        const turns: [number, number, number, number, number, number?][] = [[0, 0, 0, 1, 1], [-0.05, -0.1, -9, 0.9, 1.06, 0.16], [0.08, -0.16, 10, 0.15, 1.08, 0.32], [-0.08, -0.2, -12, -1, 1.08, 0.5], [0.07, -0.24, 12, -0.15, 1.1, 0.68], [-0.04, -0.28, -16, 1.1, 1.1]]
        glide(copy, turns.map(([x, y, lean, across, up, offset]) => ({ transform: `translate(${x * wide}px,${y * wide}px) rotate(${lean}deg) scale(${across},${up})`, ...(offset && { offset }) })), ms, { fill: 'forwards' })
      }
      return started(nap(ms))
    },
    /** Blown back to the hand it came from. */
    toHand(copy: Copy, ms: number, isCarried = false) {
      const fact = factsOf(copy)
      if (fact.shrugs) return
      const { offsetWidth: width, offsetHeight: height } = fact.cell
      const { x, y } = middleOf(fact.carried ?? boxOf(copy))
      const goal = handBox(fact.seat)
      const start = { left: x - width / 2, top: y - height / 2, width, height }
      const flying = loose(copy.src, start)
      for (const animation of copy.getAnimations()) animation.cancel()
      copy.style.visibility = 'hidden'
      const [dx, dy] = way(start, goal)
      glide(flying, [{ transform: isCarried ? 'scale(.8)' : 'translateY(-10px) scale(1.08)' }, { transform: `translate(${dx}px,${dy}px) rotate(360deg) scale(${goal.width / width})` }], ms, { easing: 'cubic-bezier(.4,0,.8,.7)', fill: 'forwards' })
      void started(end(flying, ms))
    },
    /** Another card comes from that hand in its place. */
    fromHand(copy: Copy, ms: number) {
      const { seat: whose, lane, shrugs, cell } = factsOf(copy)
      const change = changed.find((one) => one.seat === whose && one.lane === lane)
      if (!change || shrugs) return
      const [a, b] = [handBox(whose), boxOf(cell)]
      const src = srcOf(change.to, whose)
      const flying = loose(src, a)
      if (isMine(whose)) hide(fanCard(from.hand.find(({ card }) => sameCard(card, change.to))?.key ?? ''))
      const [x, y] = way(a, b)
      glide(flying, [{ transform: 'rotate(0deg)' }, { transform: `translate(${x}px,${y}px) rotate(-360deg) scale(${b.width / a.width})` }], ms, { easing: 'cubic-bezier(.3,.2,.4,1)', fill: 'forwards' })
      const arrive = async () => {
        await end(flying, ms)
        copy.src = src
        copy.style.visibility = ''
        kick(copy, 1.12, 160)
      }
      void started(arrive())
    },
    /** Cards circle in a whirlwind. `wide` is how far, in pixels. */
    orbit(cards: Copy[], wide: number, ms: number): Promise<void> {
      const able = cards.filter((card) => !factsOf(card).shrugs)
      for (const card of cards) if (!able.includes(card)) shiver(card)
      const boxes = cards.map((card) => boxOf(factsOf(card).cell))
      const center = { x: (middleOf(boxes[0]).x + middleOf(boxes.at(-1)!).x) / 2, y: middleOf(boxes[0]).y }
      const flying = able.map((card) => {
        const i = cards.indexOf(card)
        const copy = loose(card.src, boxes[i], true)
        const { x } = middleOf(boxes[i])
        const high = boxes[i].height
        const frames: Keyframe[] = [{ transform: 'none' }]
        for (let j = 1; j <= 26; j++) {
          const u = j / 26
          const gone = Math.min(1, u * 3)
          const angle = (i - 1) * 2.1 + 1.57 + u * 13
          const [dx, dy] = [center.x - x + Math.cos(angle) * wide * 0.72, high * 0.04 + Math.sin(angle) * high * 0.2 - u * high * 0.12]
          frames.push({ transform: `translate(${dx * gone}px,${dy * gone}px) rotate(${Math.sin(angle) * 24}deg) scale(${(0.62 + 0.2 * Math.sin(angle)) * (Math.cos(angle * 1.5) > 0 ? 1 : -1)},${0.72 + 0.2 * Math.sin(angle)})` })
        }
        card.style.visibility = 'hidden'
        glide(copy, frames, ms, { fill: 'forwards' })
        return { card, copy }
      })
      const land = async () => {
        await nap(ms)
        for (const { card, copy } of flying) {
          factsOf(card).carried = boxOf(copy)
          copy.remove()
        }
      }
      return started(land())
    },
    /** Pulled into a place on the screen. */
    suck(copy: Copy, { x, y }: { x: number; y: number }, ms: number) {
      const box = boxOf(copy)
      const flying = loose(copy.src, box)
      copy.style.visibility = 'hidden'
      const at = middleOf(box)
      glide(flying, [{ transform: 'none' }, { transform: `translate(${x - at.x}px,${y - at.y}px) rotate(540deg) scale(.1)` }], ms, { easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' })
      void started(end(flying, ms))
    },
    /** The cards that were drawn rise out of a place on the screen, and go to the hand. */
    emerge({ x, y }: { x: number; y: number }, ms: number, out: number): Promise<void> {
      const wide = laneWide()
      const goal = handBox(seat)
      const up = -18 * SCALE
      const mine = isMine(seat) ? changed.filter((one) => one.seat === seat && one.lane === null).map(({ to: card }) => card) : []
      const cards: (PlayingCard | null)[] = mine.length > 0 ? mine : Array<null>(Math.max(1, to.players[seat].cardsInHand - from.players[seat].cardsInHand)).fill(null)
      const flying = cards.map((card, n) => {
        const aside = (n - (cards.length - 1) / 2) * wide * 1.25
        const copy = loose(srcOf(card, seat), { left: x - wide / 2, top: y - wide * 0.7, width: wide, height: wide * 1.4 }, true)
        glide(copy, [
          { transform: 'scale(0,.2)', filter: 'brightness(8)' },
          { transform: `translate(${aside * 0.4}px,${up * 0.6}px) scale(-.9,1.2)`, filter: 'brightness(3)', offset: 0.3 },
          { transform: `translate(${aside}px,${up}px) scale(1.4)`, filter: 'none', offset: 0.6, easing: 'ease-out' },
          { transform: `translate(${aside}px,${up * 1.15}px) scale(1.36)`, filter: 'none' },
        ], ms, { fill: 'forwards' })
        return { copy, aside }
      })
      const leave = async () => {
        await nap(ms)
        const { x: goalX, y: goalY } = middleOf(goal)
        for (const { copy, aside } of flying) {
          glide(copy, [{ transform: `translate(${aside}px,${up * 1.15}px) scale(1.36)` }, { transform: `translate(${goalX - x}px,${goalY - y}px) rotate(12deg) scale(${goal.width / wide})` }], out, { easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' })
        }
        await nap(out)
        for (const { copy } of flying) copy.remove()
      }
      return started(leave())
    },
    /** A card in play and one in a hand change places in two columns of light. */
    swap(inPlay: Copy, card: Copy, ms: number): Promise<void> {
      const gone: Keyframe[] = [{ transform: 'none', filter: 'none', opacity: 1 }, { transform: 'scale(.7,1.25)', filter: 'brightness(5)', opacity: 0.9, offset: 0.6 }, { transform: 'translateY(-20%) scale(.06,1.7)', filter: 'brightness(9)', opacity: 0 }]
      const back = gone.map(({ offset: _, ...frame }) => frame).reverse()
      if (factsOf(inPlay).shrugs) {
        shiver(inPlay)
        return started(nap(ms * 2))
      }
      const both = async () => {
        const leaving = [inPlay, card].map((copy) => glide(copy, gone, ms, { fill: 'forwards', easing: 'ease-in' }))
        await nap(ms)
        const { seat: whose } = factsOf(inPlay)
        ;[inPlay.src, card.src] = [endOf(inPlay), isMine(whose) ? inPlay.src : srcOf(null, whose)]
        for (const animation of leaving) animation.cancel()
        for (const copy of [inPlay, card]) glide(copy, back, ms, { easing: 'ease-out' })
        await nap(ms)
      }
      return started(both())
    },
    /** It is one card after another, and then stays what it has become. */
    shuffleFaces(copy: Copy, n: number, ms: number): Promise<void> {
      if (factsOf(copy).shrugs) {
        shiver(copy)
        return started(nap(n * ms))
      }
      const last = endOf(copy)
      const all = async () => {
        for (let i = 0; i < n; i++) {
          copy.src = i === n - 1 ? last : srcOf(any(), factsOf(copy).seat)
          glide(copy, [{ transform: `scale(.1,1.1) rotate(${i % 2 ? 8 : -8}deg)` }, { transform: `scale(1.1) rotate(${i % 2 ? -5 : 5}deg)`, offset: 0.6 }, { transform: 'scale(.1,1.1)' }], ms)
          await nap(ms)
        }
        glide(copy, [{ transform: 'scale(1.5)', filter: 'brightness(5)' }, { transform: 'scale(.9)', offset: 0.4 }, { transform: 'none', filter: 'none' }], 380)
      }
      return started(all())
    },
    /** Every card that was picked is bent out of shape until it is another one. */
    bend(ms: number): Promise<unknown> {
      const shapes = [[-9, 1.18, 0.8], [8, 0.72, 1.16], [-6, 1.2, 0.86], [10, 0.8, 1.1], [-4, 1.08, 0.94]]
      const one = async ({ copy, end: last }: { copy: Copy; end: string }, i: number) => {
        const isHidden = last === srcOf(null, seat)
        for (let j = 0; j < shapes.length; j++) {
          const [a, x, y] = shapes[(j + i) % shapes.length]
          glide(copy, [
            { transform: 'none', filter: 'none' },
            { transform: `skew(${a}deg,${-a / 2}deg) scale(${x},${y})`, filter: `hue-rotate(${j % 2 ? 70 : -60}deg) saturate(2.4) contrast(1.4)`, offset: 0.5 },
            { transform: 'none', filter: 'none' },
          ], ms / shapes.length)
          await nap(ms / shapes.length / 2)
          if (j === shapes.length - 1) copy.src = last
          else if (!isHidden) copy.src = srcOf(any(), seat)
          await nap(ms / shapes.length / 2)
        }
      }
      return started(Promise.all(pickedOnes().map(one)))
    },
    /** One card is thrown at another of its own side. */
    lunge(mover: Copy, target: Copy, ms: number, hit: () => void): Promise<void> {
      if (factsOf(mover).shrugs) {
        shiver(mover)
        return started(nap(ms))
      }
      const [x] = way(boxOf(factsOf(mover).cell), boxOf(factsOf(target).cell))
      const side = x > 0 ? 1 : -1
      for (const copy of [mover, target]) copy.src = revealed(t, factsOf(copy)) ?? copy.src
      factsOf(mover).cell.style.zIndex = '5'
      later(ms * 0.42, () => {
        table.knock(target, side > 0 ? 0 : Math.PI, 0.3, 60)
        hit()
      })
      glide(mover, [
        { transform: 'none' },
        { transform: `translate(${-x * 0.16}px,-14%) rotate(${-side * 12}deg) scale(1.12)`, offset: 0.2, easing: 'cubic-bezier(.6,0,1,.5)' },
        { transform: `translate(${x * 0.74}px,-4%) rotate(${side * 14}deg) scale(1.1)`, offset: 0.44 },
        { transform: `translate(${x * 0.6}px,-6%) rotate(${side * 6}deg)`, offset: 0.6 },
        { transform: 'none' },
      ], ms)
      return started(nap(ms))
    },
    /** It is turned over in a blaze of light. */
    flip(copy: Copy) {
      if (factsOf(copy).shrugs) return shiver(copy)
      const src = endOf(copy)
      glide(copy, [{ transform: 'none', filter: 'brightness(8)' }, { transform: 'scale(1.25)', filter: 'brightness(8)', offset: 0.25 }, { transform: 'scale(0,1.35)', filter: 'brightness(3)' }], 170, { easing: 'ease-in' })
      later(170, () => {
        copy.src = src
        glide(copy, [{ transform: 'scale(0,1.35)', filter: 'brightness(3)' }, { transform: 'scale(1.35)', filter: 'none', offset: 0.4 }, { transform: 'scale(1.16)', offset: 0.85 }, { transform: 'none' }], 760, { easing: 'ease-out' })
      })
    },

    /** The copies go, and the real cards can be seen again. */
    landed() {
      drop(below, above)
      undress(...hidden.splice(0))
    },
  }
  return table
}

/** What a spell does to the numbers of a card, and the signs beside it. Empty if it does nothing to them. */
function popText({ cost, damage = 0, whiteCounts = 1, attack, strength, shield, id }: ReturnType<typeof spellText>, { mana }: Pick<CastEntry, 'mana'>, rival: CastEntry['mana']): string[] {
  const signed = (value: number) => `${value < 0 ? '−' : '+'}${Math.abs(value)}`
  const worth = ({ red, blue, white }: CastEntry['mana'], white_ = 1) => red + blue + white * white_
  if (damage) return [`−${damage * (cost === 'x' ? worth(mana, whiteCounts) : id === 'manaburn' ? worth(rival) : 1)}`, 'i-def']
  if (shield) return [`+${shield}`, 'i-def']
  if (strength) return [signed(strength), 'i-atk', 'i-def']
  return attack ? [signed(attack), 'i-atk'] : []
}
/** The cards of a fight that somebody was made to begin, which everybody sees. */
function revealed(t: Telling, { seat, lane }: { seat: number; lane: Lane | null }): string | null {
  const fight = t.news.find((entry) => entry.type === 'fight' && entry.how === 'controlled')
  const card = fight?.type === 'fight' ? fight.sides.find((side) => side.seat === seat && side.lane === lane)?.card : null
  return card ? pictureOf(card, t.sideOf(seat)).src : null
}
/** Where the cards of somebody went when they changed places. Of cards nobody here can tell apart it is any way that fits. */
function placesAfter({ from, to }: Telling, seat: number): Map<Lane, Lane> {
  const [before, after] = [from, to].map(({ players }) => players[seat].lanes)
  const full = before.flatMap((held, lane) => (held ? [lane] : []))
  const left = new Set(full.filter((lane) => after[lane]))
  const into = new Map<Lane, Lane>()
  for (const lane of full) {
    const card = before[lane]!.card
    const found = card && [...left].find((one) => sameCard(after[one]!.card, card))
    if (found === undefined || found === null) continue
    into.set(lane, found)
    left.delete(found)
  }
  for (const lane of full) {
    if (into.has(lane) || left.size === 0) continue
    const found = [...left].find((one) => one !== lane) ?? [...left][0]
    into.set(lane, found)
    left.delete(found)
  }
  return into
}
