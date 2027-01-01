import type { PlayingCard } from '../../../engine/cards'
import { LASH_OUT } from '../../../games/warot/fights'
import type { FightEntry, LogEntry, ManaGain, Shown } from '../../../games/warot/log'
import type { From } from '../../../games/warot/state'
import { aimAt, aimedFor, aimOff } from '../../feel/arrow'
import { takeOut } from '../../feel/cards'
import { float, kick, mend, popTop, putDown, redSide, ripple, shake, topOf } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { dress, drop, frames, later, level, move, nap, prop, settle, soft } from '../../feel/run'
import { slash, zap } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { art } from '../pieces/art'
import type { Lane, Side, Spot as LanePlace, WarotScene } from '../tableData'
import { fightText } from '../words'
import { breakUp, clearShades, driveOn, flip, fly, strike, toBase, unflip, weight } from './clash'
import { flash } from './drawing'
import { hang, rollDice, scales } from './tarots'
import { planPulse } from './warItems'
import { cardIn, flare, laneOf, light, sideColor, pictureOf, pileOf, portraitOf, tableMiddle, theirCards, theirHand, type Telling } from './telling'

/* Fights, from the arrow to the last piece on the pile. */

/** The number that counted floats over a card. */
function number(lane: HTMLElement, kind: 'attack' | 'defense', value: number) {
  const [x, y] = middle(lane)
  float([x, y], `${kind === 'attack' ? 'Attack' : 'Defense'} ${value}`, kind, 1.05)
}
const rollOf = ({ numbers }: Shown) => numbers?.changes.find(({ from }) => from.by === 'tarot' && from.id === 'fool')?.attack ?? null
/** An attacker before the Fool has rolled. His roll is always the last thing that changes it. */
function unrolled(up: Shown): Shown {
  const { numbers } = up
  if (!numbers || rollOf(up) === null) return up
  const changes = numbers.changes.slice(0, numbers.changes.findIndex(({ from }) => from.by === 'tarot' && from.id === 'fool'))
  return { ...up, numbers: { ...numbers, changes, attack: changes.reduce((sum, { attack }) => sum + attack, numbers.start) } }
}
const isPlain = (shown: Shown | undefined) => !shown?.numbers || (shown.numbers.attack === shown.numbers.start && shown.numbers.defense === shown.numbers.start)

/** Someone picks what Justice hits: golden scales, and the card it sends comes out of the discard pile. */
export async function sendJustice(t: Telling, seat: number) {
  const side = t.sideOf(seat)
  scales(side)
  const top = topOf(pileOf(side, 'lost'))
  t.change({ ...t.to, say: t.isMine(seat) ? undefined : '' })
  const from = top ? { x: top.middle[0], y: top.middle[1], wide: top.wide, lean: 0, tall: 1.4 } : theirHand(side)
  await putDown(laneOf(side, 'lost'), from, sideColor(side))
}

/** Two cards meet: everything up to the moment when it is clear who dies. */
interface Meeting {
  seat: number
  lane: From
  target: Lane
}
const look = (shown: Shown[]) => ({ type: 'look' as const, seats: [], why: 'fight' as const, shown })
/** Cards that are locked together stay that way until someone has chosen: about a tie, or about a Lamb. */
export const isLocked = ({ pending }: WarotScene) => pending?.type === 'tie' || (pending?.type === 'choice' && pending.during !== null)

/** The arrow, both cards turned up, and the hit. Leaves them locked together. Gives how hard it was, from 0 to 1. */
export async function meet(t: Telling, move: Meeting, cards: Shown[], isMissed = false): Promise<number> {
  // A Lamb that takes a card's place is only turned up once it does.
  const shown = cards.filter(({ instead }) => instead === undefined)
  if (move.lane === 'dead') return strikeBack(t, move, shown, isMissed)
  if (move.lane === 'hand') await leapOut(t, move.seat, shown)
  return clash(t, { ...move, lane: move.lane }, shown, isMissed)
}

async function clash(t: Telling, { seat, lane, target }: Meeting & { lane: LanePlace }, shown: Shown[], isMissed: boolean): Promise<number> {
  const { from } = t
  const side = t.sideOf(seat)
  const other = t.sideOf(1 - seat)
  const isYou = t.isMine(seat)
  // Justice's card was put out while its target was picked, and one from the hand is out already.
  t.change({ say: '', actions: [], pending: typeof lane === 'number' ? null : look([lane === 'hand' ? unturned(t, shown[0]) : shown[0]]) })
  const mover = laneOf(side, lane)
  const hit = laneOf(other, target)
  if (isAgain(t, seat, lane) && shown[0]?.card) {
    flare(mover, 'relentless')
    await nap(200)
  }

  const wasAimed = isYou && aimedFor() > 120
  if (!wasAimed) aimAt(mover, hit, isYou || t.to.watching ? sideColor(side) : '#ff5a4a')
  await nap(!isYou ? 650 : wasAimed ? 60 : window.matchMedia('(hover: none)').matches ? 460 : 150)
  aimOff()
  sound.flick()
  t.change({ pending: look(shown.map(unrolled)) })
  // Only a card that was face down turns over.
  shown.forEach((up, i) => {
    if (up.lane !== 'lost' && !t.isMine(up.seat) && !(typeof up.lane === 'number' && from.players[up.seat].lanes[up.lane]?.card)) flip(i ? hit : mover, true)
  })
  await nap(210)
  const roll = shown[0] && rollOf(shown[0])
  if (roll !== null) {
    light(side, 'fool')
    await rollDice(mover, roll)
    t.change({ pending: look(shown) })
  }
  if (isMissed) {
    await dodge(mover, hit)
    return 0
  }
  const force = await strike(mover, hit, weight(shown[0]?.card ?? null), weight(shown[1]?.card ?? null))
  if (shown[1] && !(isPlain(shown[0]) && isPlain(shown[1]))) {
    if (shown[0].numbers && shown[1].numbers) {
      number(mover, 'attack', shown[0].numbers.attack)
      number(hit, 'defense', shown[1].numbers.defense)
    }
  }
  return force
}
/** Relentless: the same card attacks once more in the same turn. */
function isAgain({ from }: Telling, seat: number, lane: From) {
  const last = from.log.findLast(({ type }) => type === 'turn' || type === 'fight')
  return last?.type === 'fight' && last.how === 'attack' && last.sides[0].seat === seat && last.sides[0].lane === lane
}

/** A card before it is turned up: only its owner can see it. */
const unturned = ({ isMine }: Telling, { seat, lane, card, lost }: Shown): Shown => ({ seat, lane, card: isMine(seat) ? card : null, lost })
/** Ranged: the card leaps up from the hand, and fights from there. */
async function leapOut(t: Telling, seat: number, shown: Shown[]) {
  const side = t.sideOf(seat)
  t.change({ say: '', actions: [], pending: null })
  // The hand goes down first.
  await nap(t.isMine(seat) ? 200 : 60)
  const mine = t.from.hand.find((held) => held.use?.id === 'ranged' && JSON.stringify(held.card) === JSON.stringify(shown[0].card))
  const from = t.isMine(seat) ? mine && find(`[data-card="${CSS.escape(mine.key)}"]`) : null
  const [x, y] = from ? middle(from) : [theirHand(side).x, theirHand(side).y]
  const { left, top } = stage.element!.getBoundingClientRect()
  t.change({ handSpot: { x: (x - left) / stage.u, y: (y - top) / stage.u }, pending: look([unturned(t, shown[0])]) })
  sound.whoosh()
}

/** Where a card was that has just died, so that its Counter can come from there. */
function placeOfDead({ from, sideOf }: Telling, seat: number, card: PlayingCard | null) {
  for (const entry of [...from.log].reverse()) {
    if (entry.type !== 'fight' && entry.type !== 'reaped' && entry.type !== 'blast') continue
    const dead = entry.lost.find((lost) => lost.seat === seat && JSON.stringify(lost.card) === JSON.stringify(card))
    if (dead && typeof dead.lane === 'number') return laneOf(sideOf(seat), dead.lane)
  }
  return null
}
/** Counter: a ghost of the dead card draws back and charges at one more. */
async function strikeBack(t: Telling, { seat, target }: Meeting, shown: Shown[], isMissed: boolean): Promise<number> {
  const { from } = t
  /** From the nearer side to the other. */
  const isUp = t.sideOf(seat) === 'you'
  const hit = laneOf(isUp ? 'them' : 'you', target)
  const [{ card, numbers }] = shown
  const grave = placeOfDead(t, seat, card)
  const [x, y] = grave ? middle(grave) : tableMiddle()
  const [bx, by] = middle(hit)
  t.change({ say: '', actions: [], pending: null })
  const roll = rollOf(shown[0])
  if (roll !== null && grave) {
    light(t.sideOf(seat), 'fool')
    await rollDice(grave, roll)
  }
  sound.omen()
  burst([x, y], { n: 26, colors: ['#b06cff', '#f0dcff', '#48185c'], speed: 2, up: 1.2, g: -0.02, life: 36, spread: hit.offsetWidth })
  if (level()) {
    const ghost = takeOut(pictureOf(card, t.sideOf(seat)), { x, y, wide: hit.offsetWidth })
    ghost.box.classList.add('ghost')
    move(
      ghost.box,
      frames((k) => {
        const gone = k < 0.35 ? -0.12 * soft(k / 0.35) : -0.12 + 1.12 * soft((k - 0.35) / 0.65) ** 1.6
        return {
          transform: `translate(${(bx - x) * gone}px,${(by - y) * gone - Math.sin(Math.PI * k) * 5 * stage.u}px) scale(${1 + 0.3 * k}) rotate(${k * (isUp ? 14 : -14)}deg)`,
          opacity: k > 0.94 ? 0.25 : 0.85,
        }
      }),
      560,
      { fill: 'forwards' },
    )
    if (isMissed) later(300, () => slideAside(hit))
    await nap(545)
    drop(ghost.box)
  }
  if (isMissed) {
    float([bx, by], 'Miss', 'fx', 1.2)
    await nap(440)
  } else {
    sound.clash(level() ? 0.8 : 0.5)
    sound.scythe()
    if (level()) slash('#f0dcff', '#7034ba')
    shake(3)
  }
  const other = shown[1]
  if (!other) return 0.6
  t.change({ pending: look(shown) })
  if (!t.isMine(other.seat) && !from.players[other.seat].lanes[target]?.card) flip(hit, true)
  await nap(230)
  if (!isMissed && numbers && other.numbers) {
    if (grave) number(grave, 'attack', numbers.attack)
    number(hit, 'defense', other.numbers.defense)
  }
  await nap(300)
  return 0.6
}

/** Slippery: the card slides aside, and the attack goes past it. */
function slideAside(hit: HTMLElement) {
  const aside = `${0.75 * hit.offsetWidth}px 0`
  move(hit, [{ translate: '0 0', rotate: '0deg' }, { translate: aside, rotate: '9deg', offset: 0.45 }, { translate: aside, rotate: '9deg', offset: 0.7 }, { translate: '0 0', rotate: '0deg' }], 760, { easing: 'ease-in-out' })
}
async function dodge(mover: HTMLElement, hit: HTMLElement) {
  const [[ax, ay], [bx, by]] = [middle(mover), middle(hit)]
  if (level()) {
    sound.whoosh()
    slideAside(hit)
    dress(mover, { 'z-index': '21' })
    fly(
      mover,
      (k) => {
        const m = Math.sin(Math.PI * k) ** 1.4 || 0
        return { x: (bx - ax) * m * 1.08, y: (by - ay) * m * 1.08, grow: 1 + 0.12 * m, lean: -10 * m }
      },
      760,
    )
    await nap(340)
    sound.swing(0.6)
  }
  float([bx, by], 'Miss', 'fx', 1.2)
  await nap(440)
}

/** Everyone gets the mana a fight earned. The Hanged Man's own comes with a swing. */
function payOut(t: Telling, mana: ManaGain[], at: (seat: number) => Spot | null) {
  for (const { seat, color, tarot } of mana) {
    if (tarot) hang(t.sideOf(seat))
    t.gain(seat, color, at(seat))
  }
}

// ---------- Cards that die ----------

interface Dead extends Shown {
  lane: Lane
  element: HTMLElement
}
/** One card breaks where it is. */
function shatter(t: Telling, { seat, card, element }: Dead) {
  const at = middle(element)
  const wide = element.offsetWidth
  redSide(t.sideOf(seat) === 'you' ? 'low' : 'top', weight(card))
  dress(cardIn(element), { visibility: 'hidden' })
  return breakUp(card, at, wide)
}
/** Turns one of the cards that are shown away again. */
function hide(t: Telling, seat: number, lane: From) {
  const { pending } = t.scene()
  if (pending?.type === 'look') t.change({ pending: { ...pending, shown: pending.shown.filter((up) => up.seat !== seat || up.lane !== lane) } })
}
/** Its pieces come together on the pile, or in its owner's hand. */
async function gatherUp(t: Telling, { seat, lane, card, back, under, element }: Dead, piece: number) {
  const side = t.sideOf(seat)
  const portrait = portraitOf(side)
  const hand = t.isMine(seat) ? find('.fan-area') : (theirCards(side)[0] ?? portrait)
  await mend(piece, back ? null : pileOf(side, under ? 'deck' : 'lost'), back ? hand : portrait)
  hide(t, seat, lane)
  t.lane(seat, lane, null)
  if (back) t.change({ hand: side === 'you' ? t.to.hand : t.scene().hand })
  if (back) t.player(seat, () => ({ cardsInHand: t.to.players[seat].cardsInHand }))
  else if (under) {
    // Necrosis: it goes under its owner's deck.
    planPulse(side, 'necrosis')
    t.player(seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck + 1, plans: t.to.players[seat].plans }))
  } else t.bury(seat, card)
  settle(element)
  if (!back && !under) popTop(pileOf(side, 'lost'))
}

const WOOL = ['#fbf4e8', '#d6cace', '#fff']
/** A Lamb leaps in front of a card, and dies in its place. */
async function sacrificeLamb(t: Telling, { seat, lane, element, instead }: Dead) {
  const saved = laneOf(t.sideOf(seat), instead!)
  const isTheirs = !t.isMine(seat)
  if (isTheirs && !t.from.players[seat].lanes[lane]?.card) flip(element, true)
  const held = t.scene().players[seat].lanes[lane]
  if (held?.lamb) t.lane(seat, lane, { ...held, lamb: false })
  const [[x, y], [toX, toY]] = [middle(element), middle(saved)]
  sound.pop(6)
  if (level()) {
    const lamb = prop('px fly-lamb', document.body, 'img') as HTMLImageElement
    lamb.src = art('lamb')
    const wide = 0.62 * element.offsetWidth
    lamb.style.cssText = `width:${wide}px;left:${x - wide / 2}px;top:${y - 0.37 * wide}px`
    move(
      lamb,
      frames((k) => ({
        transform: `translate(${(toX - x) * soft(k)}px,${(toY - y) * soft(k) - Math.sin(Math.PI * k) * 12 * stage.u}px) scale(${toX < x ? -1 : 1},1) rotate(${Math.sin(k * Math.PI) * -14}deg)`,
      })),
      420,
      { fill: 'forwards' },
    )
    await nap(430)
    drop(lamb)
  }
  sound.thud(3, 0.7)
  for (let i = 0; i < 2; i++) burst([toX, toY], { n: 26, colors: WOOL, speed: 2.8, up: 1, g: 0.02, life: 46, size: 5, spread: element.offsetWidth * 0.4 })
  await nap(level() ? 120 : 600)
}

interface Fall {
  dead: Dead[]
  /** Brings the pieces to where they belong. */
  gather: () => Promise<unknown>
}
/** Cards die together: first the Lambs leap, then one after another breaks. With `isBlast` the second is blown up by the first. */
async function fall(t: Telling, lost: Shown[], { gap = 110, isBlast = false }: { gap?: number; isBlast?: boolean } = {}): Promise<Fall> {
  const dead = lost.flatMap((up): Dead[] => (typeof up.lane === 'number' ? [{ ...up, lane: up.lane, element: laneOf(t.sideOf(up.seat), up.lane) }] : []))
  for (const card of dead) if (card.instead !== undefined) await sacrificeLamb(t, card)
  const wrecks: number[] = []
  for (const [i, card] of dead.entries()) {
    if (i > 0) await nap(isBlast ? 300 : gap)
    if (i > 0 && isBlast) explode(card.instead === undefined ? card.element : laneOf(t.sideOf(card.seat), card.instead))
    wrecks.push(shatter(t, card))
  }
  clearShades()
  if (dead.length > 0) await nap(Math.max(...dead.map(({ card }) => 230 + weight(card) * 130)))
  return {
    dead,
    gather: () =>
      Promise.all(
        dead.map(async (card, i) => {
          await nap(i * 60)
          await gatherUp(t, card, wrecks[i])
        }),
      ),
  }
}

/** A fight that was decided. Leaves the survivors on the table, face down again if they were. */
export async function fight(t: Telling, entry: FightEntry) {
  const { to } = t
  const pending = to.pending?.type === 'look' ? to.pending : null
  if (!pending) return
  const { shown, spared } = pending
  const [{ seat, lane }, { lane: where }] = entry.sides
  const target = where as Lane
  // After a tie or a question about a Lamb they are already up, and locked together.
  const force = isLocked(t.from) ? weight(shown[0]?.card ?? null) : await meet(t, { seat, lane, target }, shown, spared === 'missed')
  const mover = lane === 'dead' ? null : laneOf(t.sideOf(seat), lane)
  const hit = laneOf(t.sideOf(1 - seat), target)
  const at = (who: number) => middle(who === seat && mover ? mover : hit)
  const say = fightText(entry, pending)

  if (entry.shield) {
    await hitShield(t, 1 - seat, target, entry.shield)
    t.change({ pending: look(shown), say })
    if (mover) toBase(mover)
    toBase(hit)
    clearShades()
    payOut(t, entry.mana, at)
    await nap(level() ? 700 : 1400)
    if (mover) await turnBack(t, seat, lane, mover)
    return
  }

  t.change({ pending: look(shown), say })
  if (spared === 'cautious') {
    flare(hit, 'cautious')
    await nap(420)
  }
  // With effects off there is nothing to watch, so there is time to read instead.
  await nap(level() ? 80 + 90 * force : 1400)
  payOut(t, entry.mana, at)
  const [only] = entry.lost
  const isHit = only && only.seat !== seat && only.lane === target
  if (entry.lost.length === 1 && only.instead === undefined && mover && level()) driveOn(isHit ? mover : hit, force)

  const { dead, gather } = await fall(t, entry.lost, { isBlast: entry.mine || entry.kamikaze })
  const standing = [mover, hit].filter((element) => element !== null && !dead.some((card) => card.element === element)) as HTMLElement[]
  for (const element of standing) {
    toBase(element)
    later(215, () => sound.land(0.6))
  }
  await Promise.all([nap(240), gather()])
  if (entry.scout && mover) float(middle(mover), 'It got away', 'fx', 0.9)
  if (mover && standing.includes(mover)) await turnBack(t, seat, lane, mover)
  if (standing.includes(hit)) await turnBack(t, 1 - seat, target, hit)
  await nap(60)
}

/** Mind Control: one card of somebody has hit another of theirs. Only what comes of it is left to show. */
export async function controlled(t: Telling, entry: FightEntry) {
  const pending = t.to.pending?.type === 'look' ? t.to.pending : null
  const [one, two] = entry.sides
  const places = [one, two].map(({ seat, lane }) => laneOf(t.sideOf(seat), lane as Lane))
  const shown = pending?.shown ?? []
  const say = fightText(entry, pending ?? {})
  t.change({ pending: look(shown), say })
  if (entry.shield) await hitShield(t, two.seat, two.lane as Lane, entry.shield)
  else if (entry.why === 'missed') float(middle(places[1]), 'Miss', 'fx', 1.2)
  else if (shown.length > 1 && !(isPlain(shown[0]) && isPlain(shown[1])) && shown[0].numbers && shown[1].numbers) {
    number(places[0], 'attack', shown[0].numbers.attack)
    number(places[1], 'defense', shown[1].numbers.defense)
  }
  await nap(level() ? 480 : 1400)
  payOut(t, entry.mana, (seat) => middle(seat === one.seat ? places[1] : places[0]))
  const { dead, gather } = await fall(t, entry.lost, { isBlast: entry.mine || entry.kamikaze })
  await gather()
  for (const [i, { seat, lane }] of entry.sides.entries()) {
    if (!dead.some(({ element }) => element === places[i]) && shown.some((up) => up.lane === lane)) await turnBack(t, seat, lane, places[i])
  }
  await nap(60)
}

/** A Mine or a Kamikaze: a beat after the card dies, the other one is blown up. */
function explode(element: HTMLElement) {
  const at = middle(element)
  sound.click(1)
  sound.boom(0.7)
  shake(5)
  ring(at, '#ff7a1a', 70, 4)
  burst(at, { n: 60, colors: ['#fff6d8', '#ff7a1a', '#d60409', '#2a2024'], speed: 4.6, up: 1.4, life: 40, size: 4, spread: element.offsetWidth * 0.4 })
}

/** Justice's card goes back on the pile, and one from the hand back to it. Any other card of the other player turns face down again, unless it is open. */
async function turnBack(t: Telling, seat: number, lane: From, element: HTMLElement) {
  const { to } = t
  if (lane === 'lost') {
    const top = topOf(pileOf(t.sideOf(seat), 'lost'))
    if (top && level()) {
      const [x, y] = middle(element)
      move(element, [{ transform: 'none' }, { transform: `translate(${top.middle[0] - x}px,${top.middle[1] - y}px) scale(${top.wide / element.offsetWidth})` }], 300, { easing: 'ease-in', fill: 'forwards' })
      await nap(290)
    }
    sound.settle(1)
    hide(t, seat, lane)
    popTop(pileOf(t.sideOf(seat), 'lost'))
    return
  }
  if (lane === 'hand') {
    sound.settle(3)
    hide(t, seat, lane)
    t.change({ handSpot: undefined })
    return
  }
  if (typeof lane !== 'number' || t.isMine(seat) || to.players[seat].lanes[lane]?.card) return
  flip(element, false)
  await nap(120)
  hide(t, seat, lane)
  unflip(element)
  flip(element, true)
}

const ICE = ['#ffffff', '#a4e2fb', '#4aa4ec']
/** Ice breaks, or has melted. */
export function breakIce(element: HTMLElement) {
  const at = middle(element)
  sound.clash(0.3)
  sound.star(4, 6)
  ring(at, '#a4e2fb', 52, 3)
  burst(at, { n: 46, colors: ICE, speed: 3.4, up: 1, life: 36, size: 3, spread: element.offsetWidth })
  kick(element, 1.08, 220)
}

/** Too weak a hit does nothing. A strong enough one breaks the shield, and the card behind it is safe this time. */
export async function hitShield(t: Telling, seat: number, lane: Lane, { broke, ice }: { broke: boolean; ice?: true }) {
  const element = laneOf(t.sideOf(seat), lane)
  if (ice) {
    shake(2.4)
    breakIce(element)
    const held = t.scene().players[seat].lanes[lane]
    if (held) t.lane(seat, lane, { ...held, frozen: 0 })
    return nap(170)
  }
  const shield = element.querySelector<HTMLElement>('.shield')
  const at = middle(shield ?? element)
  const wide = element.offsetWidth
  sound.clash(broke ? 0.8 : 0.3)
  if (broke) {
    sound.crack(2)
    shake(2.4)
    const picture = shield?.querySelector('img')
    if (picture) picture.src = art('shield-cracked')
    kick(shield ?? element, 1.25, 200)
    await nap(170)
    burst(at, { n: 44, colors: ['#688ed6', '#d6def0', '#4a6cb0'], speed: 3.6, up: 1, life: 34, size: 4, spread: wide * 0.4 })
    ring(at, '#b4d6ff', 52, 3)
    t.shield(seat, lane, 0)
  } else {
    ring(at, '#b4d6ff', 34, 2)
    burst(at, { n: 10, colors: ['#d6def0', '#fff'], speed: 2, up: 0.4, life: 16 })
    if (shield && level()) {
      const far = 0.5 * stage.u
      move(shield, [{ translate: '0 0' }, { translate: `${far}px 0` }, { translate: `${-far}px 0` }, { translate: '0 0' }], 160)
    }
  }
  await nap(120)
}

/** Turns up cards that die without a fight, or are hit by something from afar. */
function reveal(t: Telling, shown: Shown[]) {
  t.change({ pending: look(shown) })
  for (const { seat, lane, instead } of shown) {
    if (instead === undefined && !t.isMine(seat) && typeof lane === 'number' && !t.from.players[seat].lanes[lane]?.card) flip(laneOf(t.sideOf(seat), lane), true)
  }
}

/** Lash Out: a bolt of purple lightning at one of the other player's cards. */
export async function throwBolt(t: Telling, { seat, lane, target }: Meeting, cards: Shown[]) {
  const [mine, hit] = [laneOf(t.sideOf(seat), lane as Lane), laneOf(t.sideOf(1 - seat), target)]
  t.change({ say: '', actions: [], pending: null })
  sound.thunder()
  flash(middle(mine), middle(hit))
  shake(3)
  burst(middle(hit), { n: 24, colors: ['#b06cff', '#f0dcff'], speed: 3, up: 0.8, life: 28 })
  await nap(260)
  // Behind a shield it stays face down.
  if (cards.length === 0) return
  reveal(t, cards.filter(({ instead }) => instead === undefined))
  await nap(260)
  number(mine, 'attack', LASH_OUT)
  const { numbers } = cards[0]
  if (numbers) number(hit, 'defense', numbers.defense)
}
export async function lashOut(t: Telling, entry: FightEntry) {
  const [thrower, target] = entry.sides
  const lane = target.lane as Lane
  const hit = laneOf(t.sideOf(target.seat), lane)
  const pending = t.to.pending?.type === 'look' ? t.to.pending : null
  const shown = pending?.shown ?? []
  if (!isLocked(t.from)) await throwBolt(t, { seat: thrower.seat, lane: thrower.lane, target: lane }, shown)
  if (entry.shield) {
    await hitShield(t, target.seat, lane, entry.shield)
    t.change({ say: fightText(entry) })
    return nap(level() ? 500 : 1400)
  }
  t.change({ pending: look(shown), say: fightText(entry, pending ?? {}) })
  await nap(level() ? 520 : 1400)
  payOut(t, entry.mana, () => middle(hit))
  const { dead, gather } = await fall(t, entry.lost)
  await gather()
  if (!dead.some(({ element }) => element === hit)) await turnBack(t, target.seat, lane, hit)
}

/** Death: a card and the one across from it are cut down together. */
export async function cutDown(t: Telling, seat: number, shown: Shown[]) {
  light(t.sideOf(seat), 'death')
  t.change({ say: '', actions: [] })
  reveal(t, shown.filter(({ instead }) => instead === undefined))
  await nap(420)
  sound.scythe()
  if (level()) slash('#d9f5e4', '#3f9a4a')
  shake(2)
  await nap(level() ? 190 : 1400)
}
export async function reap(t: Telling, entry: Extract<LogEntry, { type: 'reaped' }>) {
  if (!isLocked(t.from)) await cutDown(t, entry.seat, entry.lost)
  t.change({ pending: look(entry.lost), say: '' })
  payOut(t, entry.mana, (seat) => middle(laneOf(t.sideOf(seat), entry.lane)))
  const { gather } = await fall(t, entry.lost, { gap: 0 })
  await gather()
  await nap(60)
}

const FIRE = ['#fff6d8', '#ff7a1a', '#d60409', '#2a2024']
/** A Time Bomb ticks faster and faster, and goes off on every lane of the other player. */
export async function goOff(t: Telling, entry: Extract<LogEntry, { type: 'bomb' }>) {
  const side = t.sideOf(entry.seat)
  const [them, seat]: [Side, number] = [side === 'you' ? 'them' : 'you', 1 - entry.seat]
  const element = laneOf(side, entry.lane)
  const wide = element.offsetWidth
  const [x, y] = middle(element)
  t.change({ say: '', actions: [], pending: null })
  await nap(60)
  if (level()) {
    for (let i = 0; i < 5; i++) {
      sound.tick(i * 2)
      kick(element.querySelector('.rider.bomb') ?? element, 1.2 + i * 0.08, 110)
      burst([x + wide * 0.2, y - wide * 0.25], { n: 5, colors: ['#ffd35a', '#ff7a1a'], speed: 2, up: 1, life: 14 })
      await nap(170 - i * 26)
    }
  }
  sound.boom(1)
  sound.rumble()
  shake(9)
  const lanes = t.scene().players[seat].lanes.flatMap((held, lane) => (held ? [lane] : []))
  lanes.forEach((lane, i) =>
    later(70 + i * 70, () => {
      const at = middle(laneOf(them, lane))
      sound.crack(3)
      ring(at, '#ff7a1a', 74, 4)
      burst(at, { n: 46, colors: FIRE, speed: 4.8, up: 1.2, life: 40, size: 4, spread: wide * 0.5 })
    }),
  )
  burst([x, y], { n: 80, colors: FIRE, speed: 6, up: 1.6, life: 46, size: 5, spread: wide * 0.5 })
  ring([x, y], '#fff6d8', 130, 5)
  zap()
  t.done(entry)
  t.show(t.outcome())
  popTop(pileOf(side, 'lost'))
  await nap(330)
  for (const { lane, ...shield } of entry.shields) await hitShield(t, seat, lane, shield)
}
/** What a Time Bomb, a spell or the weather killed. */
export async function blast(t: Telling, entry: Extract<LogEntry, { type: 'blast' | 'felled' }>) {
  t.change({ say: '' })
  reveal(t, entry.lost)
  await nap(level() ? 260 : 1400)
  const placeOf = (seat: number) => {
    const dead = entry.lost.find((card) => card.seat === seat)
    return dead ? middle(laneOf(t.sideOf(seat), dead.lane as Lane)) : tableMiddle()
  }
  payOut(t, entry.mana, placeOf)
  const { gather } = await fall(t, entry.lost, { gap: 90 })
  await gather()
  await nap(60)
}

/** A shield goes up in front of a card. */
export function shieldUp(t: Telling, seat: number, lane: Lane) {
  t.shield(seat, lane)
  const element = laneOf(t.sideOf(seat), lane)
  sound.built()
  ripple(element, '#b4d6ff', 0.6)
  ring(middle(element), '#b4d6ff', 34, 2)
  kick(element.querySelector('.shield'), 1.4, 260)
  burst(middle(element), { n: 12, colors: ['#688ed6', WHITE], speed: 1.8, up: 0.6, life: 22, spread: element.offsetWidth * 0.4 })
}
