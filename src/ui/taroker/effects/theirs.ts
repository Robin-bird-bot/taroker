import { backOfCard } from '../../feel/cards'
import { kick, loose } from '../../feel/moves'
import { burst, WHITE } from '../../feel/particles'
import { bend, dress, drop, frames, hold, lasting, later, level, mix, move, nap, onStop, prop, soft, undress } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { colorOf } from '../../table/people'
import { center, inFan, onTable, portrait, type OnTable } from './table'

/*
 * On another player's turn the backs of their cards come up from behind the table's edge, in front of them. What they
 * pick rises out of the others, what they throw away falls behind the table, and a hand they play comes down onto it.
 * Nothing here knows which cards they are. As `foeUp` to `foePlays` in design/table-prototype.html, where the numbers come from.
 */

/** A card's width, for the width of a portrait. */
const WIDE = 0.27
const TALL = 1.4

interface Theirs {
  seat: number
  box: HTMLElement
  /** From the left, as they hold them. */
  cards: HTMLElement[]
  raised: Set<HTMLElement>
  /** On their way to the table. They are not part of the hand any more, but have not left it yet. */
  leaving: HTMLElement[]
  /** The width of the portrait, and of a card. */
  across: number
  wide: number
  /** They have stopped to think in this turn. */
  hasThought: boolean
}
let theirs: Theirs | null = null

onStop(() => {
  if (!theirs) return
  drop(...theirs.leaving)
  theirs.leaving = []
  lay()
})

/** Where a card lies among the others: `low` is behind the table's edge. */
function pose(place: number, count: number, how: 'low' | 'in' | 'up'): string {
  const { across, wide } = theirs!
  const gap = Math.min(0.122, 0.73 / Math.max(1, count - 1)) * across
  const from = place - (count - 1) / 2
  const lean = from * Math.min(4, 26 / count)
  const down = wide * TALL * { low: 1.25, in: 0.27, up: -0.16 }[how] + lean * lean * wide * 0.0022
  return `translate(${(from * gap).toFixed(1)}px,${down.toFixed(1)}px) rotate(${lean.toFixed(1)}deg)`
}
function lay() {
  theirs?.cards.forEach((card, place) => {
    card.style.zIndex = `${place}`
    card.style.transform = pose(place, theirs!.cards.length, theirs!.raised.has(card) ? 'up' : 'in')
  })
}

/** Shows the hand of whoever's turn it is, with this many cards. New ones come up from below, one after another. */
export function showTheirs(box: HTMLElement, seat: number, count: number) {
  if (!level()) return
  if (theirs?.box !== box) {
    box.replaceChildren()
    theirs = { seat, box, cards: [], raised: new Set(), leaving: [], across: 0, wide: 0, hasThought: false }
  }
  theirs.across = box.offsetWidth
  theirs.wide = theirs.across * WIDE
  const { cards, wide } = theirs
  while (cards.length > count) cards.pop()!.remove()
  const had = cards.length
  for (let place = had; place < count; place++) {
    const card = backOfCard()
    card.classList.add('their-card')
    box.append(card)
    cards.push(card)
    card.style.transform = pose(place, count, 'low')
    card.style.transitionDelay = `${lasting((place - had) * 26)}ms`
  }
  for (const card of cards) Object.assign(card.style, { width: `${wide}px`, marginLeft: `${-wide / 2}px` })
  // The new ones have to be drawn below first, or there is no way for them to come up.
  void box.offsetWidth
  lay()
  if (count <= had) return
  sound.riffle(2)
  if (had === 0 && heard?.seat === seat) raiseTheirs(seat, heard.places)
  setTimeout(() => cards.forEach((card) => (card.style.transitionDelay = '')), lasting(330))
}
/** Their turn is over: what is left sinks behind the table. The table has let go of the box already, so a copy does it. */
export function sinkTheirs(box: HTMLElement, seat: number) {
  const { parentElement: home } = box
  const deep = (theirs?.box === box ? theirs.wide : 0) * TALL * 1.4
  if (heard?.seat === seat) heard = null
  if (theirs?.box === box) theirs = null
  if (!level() || !home || !deep) return
  const copy = hold(box.cloneNode(true) as HTMLElement, home)
  void copy.offsetWidth
  for (const card of copy.children as Iterable<HTMLElement> & HTMLCollection) {
    Object.assign((card as HTMLElement).style, { transitionDelay: '', transform: `${(card as HTMLElement).style.transform} translateY(${deep}px)` })
  }
  setTimeout(() => drop(copy), lasting(190))
}

function lift(card: HTMLElement, isUp = true) {
  if (!theirs || theirs.raised.has(card) === isUp) return
  if (isUp) theirs.raised.add(card)
  else theirs.raised.delete(card)
  lay()
  sound.flick(isUp ? 0.55 : 0.35)
}
/** Somebody in the room raises cards in their own hand. Only the places are known here. */
export function raiseTheirs(seat: number, places: readonly number[]) {
  heard = { seat, places }
  if (theirs?.seat === seat && level()) theirs.cards.forEach((card, place) => lift(card, places.includes(place)))
}
/** The last that was heard, for a hand that comes up later because something else was still being shown. */
let heard: { seat: number; places: readonly number[] } | null = null

/** An edge in their colour. A flying card is outside the table, where nothing knows how large a unit is. */
function colored(card: HTMLElement, color: string) {
  card.style.setProperty('--c', color)
  card.style.setProperty('--u', `${stage.u}px`)
}

/** A small sign below their portrait, in their colour. */
function say(seat: number, text: string) {
  const at = portrait(seat)?.getBoundingClientRect()
  const table = stage.element?.getBoundingClientRect()
  if (!at || !table) return
  const sign = prop('their-sign', stage.element)
  sign.style.cssText = `left:${at.left + at.width / 2 - table.left}px;top:${at.bottom - table.top + 1.6 * stage.u}px;--c:${colorOf(seat)}`
  sign.textContent = text
  const stays = { opacity: 1, transform: 'translate(-50%,0) scale(1)' }
  const shown = move(sign, [
    { opacity: 0, transform: 'translate(-50%,-60%) scale(.6)' },
    { opacity: 1, transform: 'translate(-50%,0) scale(1.12)', offset: 0.12 },
    { ...stays, offset: 0.2 },
    { ...stays, offset: 0.8 },
    { opacity: 0, transform: 'translate(-50%,20%) scale(1)' },
  ], 950, { easing: 'steps(18)', fill: 'both' })
  shown.finished.then(() => drop(sign), () => {})
}

/**
 * Raises this many of their cards, one after another. A person has raised theirs already, as long as word of it got here in
 * time. Which ones a computer player raises says nothing: they are any of them.
 */
async function choose(count: number, gap: number, isComputer: boolean, mayWaver = false): Promise<HTMLElement[]> {
  const hand = theirs!
  if (isComputer && !hand.hasThought) await nap(330 + Math.random() * 320)
  hand.hasThought = true
  const up = hand.cards.filter((card) => hand.raised.has(card))
  const rest = hand.cards.filter((card) => !hand.raised.has(card))
  const picked = new Set(up.slice(0, count))
  while (picked.size < Math.min(count, hand.cards.length)) picked.add(rest.splice(Math.floor(Math.random() * rest.length), 1)[0])
  if (isComputer && mayWaver && rest.length > 0 && Math.random() < 0.35) {
    // Now and then one is raised and put back.
    const card = rest[Math.floor(Math.random() * rest.length)]
    lift(card)
    await nap(260)
    lift(card, false)
    await nap(120)
  }
  for (const card of up) if (!picked.has(card)) lift(card, false)
  const chosen = hand.cards.filter((card) => picked.has(card))
  for (const card of chosen) {
    if (hand.raised.has(card)) continue
    lift(card)
    await nap(gap)
  }
  return chosen
}
const isUp = (seat: number) => level() > 0 && theirs?.seat === seat && theirs.box.isConnected

/** They throw cards away: they tip over and fall behind the table, face down. False if their hand is not to be seen. */
export async function tossTheirs(seat: number, count: number, isComputer: boolean): Promise<boolean> {
  if (!isUp(seat)) return false
  if (count === 0) {
    say(seat, 'No hand')
    await nap(700)
    return true
  }
  const chosen = await choose(count, 48, isComputer)
  await nap(170)
  if (!isUp(seat)) return false
  const hand = theirs!
  say(seat, 'Discard')
  const { u } = stage
  const table = stage.element!.getBoundingClientRect()
  const behind = prop('their-fall', stage.element)
  behind.style.height = `${hand.box.getBoundingClientRect().bottom - table.top}px`
  chosen.forEach((card, i) => {
    const [x, y] = middle(card)
    const flying = loose(backOfCard(), { x: x - table.left, y: y - table.top, wide: hand.wide, lean: 0, tall: TALL }, 'fly theirs')
    behind.append(flying)
    colored(flying, colorOf(seat))
    const aside = (i - (chosen.length - 1) / 2) * hand.wide * 0.5
    const spin = (i % 2 ? 1 : -1) * (150 + i * 20)
    move(flying, frames((k) => ({
      transform: `translate(${mix(0, aside, soft(k))}px,${bend(0, -4 * u, hand.wide * TALL * 1.9, k)}px) rotate(${mix(0, spin, k)}deg) scale(${mix(1, 0.72, k)})`,
      opacity: k > 0.72 ? Math.round(((1 - k) / 0.28) * 4) / 4 : 1,
    })), 470, { delay: i * 42, fill: 'both' }).finished.then(() => drop(flying), () => {})
    later(330 + i * 42, () => sound.settle(i))
    card.remove()
  })
  later(700 + chosen.length * 42, () => drop(behind))
  hand.cards = hand.cards.filter((card) => !chosen.includes(card))
  hand.raised.clear()
  lay()
  await nap(330 + chosen.length * 42)
  return true
}

/** They pick the cards of a hand. `laid` says what to do once that hand is on the table, unseen. Null if their hand is not to be seen. */
export async function pickTheirs(seat: number, count: number, isComputer: boolean): Promise<((id: string, isFaceDown: boolean) => Promise<boolean>) | null> {
  if (!isUp(seat) || count === 0) return null
  const chosen = await choose(count, 95, isComputer, true)
  await nap(240)
  if (!isUp(seat)) return null
  const hand = theirs!
  hand.leaving = chosen
  hand.cards = hand.cards.filter((card) => !chosen.includes(card))
  return async (id, isFaceDown) => {
    const place = onTable(id)
    if (!place) return false
    await layTheirs(hand, place, isFaceDown)
    return true
  }
}

/** Each card leaves the others, turns over on the way and lands in its place. What else lies there follows. */
async function layTheirs(hand: Theirs, { hand: whole, all, cards: targets, label }: OnTable, isFaceDown: boolean) {
  const LONG = 300
  const color = colorOf(hand.seat)
  toView(whole)
  const faces = targets.map((target) => target.cloneNode(true) as HTMLElement)
  for (const each of [...all, label]) dress(each, { opacity: '0' })
  const land = (target: HTMLElement, i: number) => {
    undress(target)
    sound.thud(i, 0.34)
  }
  const { u } = stage
  for (const [i, target] of targets.entries()) {
    const card = hand.leaving[i]
    const { left, top, width, height } = target.getBoundingClientRect()
    if (!card?.isConnected) {
      later(LONG, () => land(target, i))
      continue
    }
    const [x, y] = middle(card)
    const [dx, dy] = [left + width / 2 - x, top + height / 2 - y]
    const small = hand.wide / width
    const flying = loose(backOfCard(), { x, y, wide: width, lean: 0, tall: TALL }, 'fly theirs')
    colored(flying, color)
    card.style.visibility = 'hidden'
    sound.draw(i)
    move(flying, frames((k) => {
      const turned = Math.min(1, Math.max(0, (k - 0.2) / 0.5))
      const thin = isFaceDown ? 1 : Math.max(0.03, Math.abs(Math.cos(Math.PI * turned)))
      const big = mix(small, 1, soft(k)) * (1 + 0.28 * Math.sin(Math.PI * Math.min(1, k * 1.05)))
      return { transform: `translate(${mix(0, dx, soft(k))}px,${bend(0, Math.min(-2.5 * u, dy * 0.1), dy, k * k * (1.6 - 0.6 * k))}px) rotate(${mix(-6 + i * 3, 0, k)}deg) scale(${big * thin},${big})` }
    }), LONG, { fill: 'both' }).finished.then(() => {
      drop(flying)
      land(target, i)
      move(target, [{ translate: `0 ${0.5 * u}px`, scale: '1.05 .95' }, { translate: '0 0', scale: '1 1' }], 90)
      const [atX, atY] = middle(target)
      burst([atX, atY + height * 0.4], { n: 4, colors: [WHITE, color], speed: 1.1, up: 0.3, life: 12 })
    }, () => {})
    if (!isFaceDown) later(LONG * 0.45, () => (flying.classList.remove('theirs'), flying.replaceChildren(faces[i])))
    await nap(88)
  }
  await nap(LONG + 20)
  hand.leaving.forEach((card) => card.remove())
  hand.leaving = []
  hand.raised.clear()
  lay()
  undress(...targets)
  // The Tarots on it, and what lies under them.
  for (const [i, extra] of all.filter((each) => !targets.includes(each)).entries()) {
    undress(extra)
    move(extra, [{ translate: `0 ${-3 * u}px`, scale: 1.2 }, { translate: '0 0', scale: 1 }], 120, { easing: 'ease-in' })
    sound.thud(targets.length + i, 0.28)
    await nap(75)
  }
}
/** On a phone the table scrolls. It has to stand still, or the cards would land beside their places. */
function toView(hand: HTMLElement) {
  const box = hand.closest('.columns')
  if (!box || box.scrollHeight <= box.clientHeight + 2) return
  const [one, all] = [hand.getBoundingClientRect(), box.getBoundingClientRect()]
  const by = one.bottom > all.bottom ? one.bottom - all.bottom + stage.u : one.top < all.top ? one.top - all.top - stage.u : 0
  box.scrollTo({ top: box.scrollTop + by, behavior: 'instant' })
}

/** It comes round to you: the words land on the table for a moment, and a wave goes through your cards. Nothing waits for it. */
export function yourTurn(color: string) {
  sound.mine()
  kick(find('.choices'), 1.12, 260)
  if (!level() || !stage.element) return
  const band = prop('your-turn', stage.element)
  band.style.setProperty('--c', color)
  band.style.top = `${center()[1] - stage.element.getBoundingClientRect().top}px`
  const words = document.createElement('b')
  words.textContent = 'Your turn'
  band.append(words)
  const [thin, whole] = [{ opacity: 0, transform: 'translateY(-50%) scaleY(.1)' }, { opacity: 1, transform: 'translateY(-50%) scaleY(1)' }]
  const timing = { fill: 'both', easing: 'steps(26)' } as const
  move(band, [thin, { ...whole, offset: 0.1 }, { ...whole, offset: 0.8 }, thin], 1250, timing).finished.then(() => drop(band), () => {})
  move(words, [{ scale: 1.9, opacity: 0 }, { scale: 0.94, opacity: 1, offset: 0.14 }, { scale: 1, opacity: 1, offset: 0.2 }, { scale: 1, opacity: 1 }], 1250, timing)
  inFan().forEach((card, i) => move(card, [{ translate: '0 0' }, { translate: `0 ${-2.2 * stage.u}px`, offset: 0.4 }, { translate: '0 0' }], 260, { delay: 120 + i * 34, easing: 'steps(7)' }))
}
