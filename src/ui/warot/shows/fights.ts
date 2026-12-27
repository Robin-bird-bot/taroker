import type { PlayingCard } from '../../../engine/cards'
import { LASH_OUT } from '../../../games/warot/fights'
import type { FightEntry, LogEntry, ManaGain, Shown } from '../../../games/warot/log'
import type { Fight } from '../../../games/warot/state'
import { aimAt, aimedFor, aimOff } from '../../feel/arrow'
import { float, kick, mend, popTop, putDown, redSide, ripple, shake, topOf } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { dress, later, level, move, nap, settle } from '../../feel/run'
import { slash } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { art } from '../pieces/art'
import type { Lane, Side, Spot as LanePlace } from '../tableData'
import { fightText } from '../words'
import { breakUp, clearShades, driveOn, flip, strike, toBase, unflip, weight } from './clash'
import { flash } from './drawing'
import { hang, rollDice, scales } from './tarots'
import { cardIn, laneOf, light, LINES, pileOf, theirHand, type Telling } from './telling'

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
  t.change({ ...t.to, say: seat === t.to.you ? undefined : '' })
  const from = top ? { x: top.middle[0], y: top.middle[1], wide: top.wide, lean: 0, tall: 1.4 } : theirHand()
  await putDown(laneOf(side, 'lost'), from, LINES[side])
}

/** The arrow, both cards turned up, and the hit. Leaves them locked together. Gives how hard it was, from 0 to 1. */
export async function clash(t: Telling, { seat, lane, target }: Fight, shown: Shown[]): Promise<number> {
  const { from, to } = t
  const isYou = seat === to.you
  const [side, other]: Side[] = isYou ? ['you', 'them'] : ['them', 'you']
  const pending = { type: 'look' as const, seats: [], fight: { seat, lane, target }, next: 'endTurn' as const }
  // Justice's card was put out while its target was picked.
  t.change({ say: '', actions: [], pending: lane === 'lost' ? { ...pending, shown: shown.slice(0, 1) } : null })
  const mover = laneOf(side, lane)
  const hit = laneOf(other, target)

  const wasAimed = isYou && aimedFor() > 120
  if (!wasAimed) aimAt(mover, hit, isYou ? LINES.you : '#ff5a4a')
  await nap(!isYou ? 650 : wasAimed ? 60 : window.matchMedia('(hover: none)').matches ? 460 : 150)
  aimOff()
  sound.flick()
  t.change({ pending: { ...pending, shown: shown.map(unrolled) } })
  // Only a card that was face down turns over.
  shown.forEach((up, i) => {
    if (up.lane !== 'lost' && up.seat !== to.you && !from.players[up.seat].lanes[up.lane]?.card) flip(i ? hit : mover, true)
  })
  await nap(210)
  const roll = shown[0] && rollOf(shown[0])
  if (roll !== null) {
    light(side, 'fool')
    await rollDice(mover, roll)
    t.change({ pending: { ...pending, shown } })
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

/** Everyone gets the mana a fight earned. The Hanged Man's own comes with a swing. */
function payOut(t: Telling, mana: ManaGain[], at: (seat: number) => Spot | null) {
  for (const { seat, color, tarot } of mana) {
    if (tarot) hang(t.sideOf(seat))
    t.gain(seat, color, at(seat))
  }
}

interface Dead {
  seat: number
  lane: LanePlace
  card: PlayingCard | null
  /** Infinite: it goes back to its owner's hand. */
  back?: true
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
/** Its pieces come together on the pile, or in its owner's hand. */
async function gatherUp(t: Telling, { seat, lane, card, back, element }: Dead, piece: number) {
  const side = t.sideOf(seat)
  const hand = side === 'you' ? find('.fan-area') : (find('.rival-card') ?? find('.rival-portrait'))
  await mend(piece, back ? null : pileOf(side, 'lost'), back ? hand : find('.rival-portrait'))
  const { pending } = t.scene()
  if (pending?.type === 'look') t.change({ pending: { ...pending, shown: pending.shown.filter((up) => up.seat !== seat || up.lane !== lane) } })
  if (lane !== 'lost') t.lane(seat, lane, null)
  if (back) t.change({ hand: side === 'you' ? t.to.hand : t.scene().hand })
  if (back) t.player(seat, () => ({ cardsInHand: t.to.players[seat].cardsInHand }))
  else t.bury(seat, card)
  settle(element)
  if (!back) popTop(pileOf(side, 'lost'))
}

/** A fight that was decided. Leaves the survivors on the table, face down again if they were. */
export async function fight(t: Telling, entry: FightEntry) {
  const { to } = t
  const pending = to.pending?.type === 'look' ? to.pending : null
  if (!pending?.fight) return
  const { seat, lane, target } = pending.fight
  const { shown } = pending
  const isYou = seat === to.you
  // After a tie they are already up, and locked together.
  const force = t.from.pending?.type === 'tie' ? weight(shown[0].card) : await clash(t, pending.fight, shown)
  const mover = laneOf(isYou ? 'you' : 'them', lane)
  const hit = laneOf(isYou ? 'them' : 'you', target)
  const at = (who: number) => middle(who === seat ? mover : hit)

  if (entry.shield) {
    await hitShield(t, 1 - seat, target, entry.shield)
    t.change({ pending: { ...pending, shown }, say: fightText(entry) })
    toBase(mover)
    toBase(hit)
    clearShades()
    payOut(t, entry.mana, at)
    await nap(level() ? 700 : 1400)
    await turnBack(t, seat, lane, mover)
    return
  }

  t.change({ pending: { ...pending, shown }, say: fightText(entry) })
  const died = (who: number, where: LanePlace) => entry.lost.find((dead) => dead.seat === who && dead.lane === where)
  const [first, second] = [died(1 - seat, target), died(seat, lane)]
  const dead: Dead[] = [first && { ...first, element: hit }, second && { ...second, element: mover }].filter((card) => !!card)
  if (entry.tie === 'die') dead.reverse()
  // With effects off there is nothing to watch, so there is time to read instead.
  await nap(level() ? 80 + 90 * force : 1400)
  payOut(t, entry.mana, at)
  if (dead.length === 1 && level()) driveOn(dead[0].element === hit ? mover : hit, force)

  const wrecks: number[] = []
  for (const [i, card] of dead.entries()) {
    if (i > 0) await nap(entry.mine ? 300 : 110)
    if (i > 0 && entry.mine) explode(card.element)
    wrecks.push(shatter(t, card))
  }
  clearShades()
  if (dead.length > 0) await nap(Math.max(...dead.map(({ card }) => 230 + weight(card) * 130)))
  const standing = [mover, hit].filter((element) => !dead.some((card) => card.element === element))
  for (const element of standing) {
    toBase(element)
    later(215, () => sound.land(0.6))
  }
  await Promise.all([
    nap(240),
    ...dead.map(async (card, i) => {
      await nap(i * 60)
      await gatherUp(t, card, wrecks[i])
    }),
  ])
  if (entry.scout) float(middle(mover), 'It got away', 'fx', 0.9)
  if (standing.includes(mover)) await turnBack(t, seat, lane, mover)
  if (standing.includes(hit)) await turnBack(t, 1 - seat, target, hit)
  await nap(60)
}

/** The Mine: a beat after the card dies, the one that killed it is blown up. */
function explode(element: HTMLElement) {
  const at = middle(element)
  sound.click(1)
  sound.boom(0.7)
  shake(5)
  ring(at, '#ff7a1a', 70, 4)
  burst(at, { n: 60, colors: ['#fff6d8', '#ff7a1a', '#d60409', '#2a2024'], speed: 4.6, up: 1.4, life: 40, size: 4, spread: element.offsetWidth * 0.4 })
}

/** Justice's card goes back on the pile. Any other card of the other player turns face down again, unless it is open. */
async function turnBack(t: Telling, seat: number, lane: LanePlace, element: HTMLElement) {
  const { to } = t
  const { pending } = t.scene()
  const without = () => pending?.type === 'look' && t.change({ pending: { ...pending, shown: pending.shown.filter((up) => up.seat !== seat || up.lane !== lane) } })
  if (lane === 'lost') {
    const top = topOf(pileOf(t.sideOf(seat), 'lost'))
    if (top && level()) {
      const [x, y] = middle(element)
      move(element, [{ transform: 'none' }, { transform: `translate(${top.middle[0] - x}px,${top.middle[1] - y}px) scale(${top.wide / element.offsetWidth})` }], 300, { easing: 'ease-in', fill: 'forwards' })
      await nap(290)
    }
    sound.settle(1)
    without()
    popTop(pileOf(t.sideOf(seat), 'lost'))
    return
  }
  if (seat === to.you || to.players[seat].lanes[lane]?.card) return
  flip(element, false)
  await nap(120)
  without()
  unflip(element)
  flip(element, true)
}

/** Too weak a hit does nothing. A strong enough one breaks the shield, and the card behind it is safe this time. */
async function hitShield(t: Telling, seat: number, lane: Lane, { broke }: { broke: boolean }) {
  const element = laneOf(t.sideOf(seat), lane)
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

/** Lash Out: a bolt of purple lightning at one of the other player's cards. */
export async function lashOut(t: Telling, entry: FightEntry) {
  const [thrower, target] = entry.sides
  const [mine, hit] = [laneOf(t.sideOf(thrower.seat), thrower.lane), laneOf(t.sideOf(target.seat), target.lane)]
  const lane = target.lane as Lane
  t.change({ say: '', actions: [], pending: null })
  sound.thunder()
  flash(middle(mine), middle(hit))
  shake(3)
  burst(middle(hit), { n: 24, colors: ['#b06cff', '#f0dcff'], speed: 3, up: 0.8, life: 28 })
  await nap(260)
  if (entry.shield) {
    await hitShield(t, target.seat, lane, entry.shield)
    t.change({ say: fightText(entry) })
    return nap(level() ? 500 : 1400)
  }
  const pending = t.to.pending?.type === 'look' ? t.to.pending : null
  t.change({ pending })
  if (target.seat !== t.to.you && !t.from.players[target.seat].lanes[lane]?.card) flip(hit, true)
  await nap(260)
  number(mine, 'attack', LASH_OUT)
  if (target.numbers) number(hit, 'defense', target.numbers.defense)
  t.change({ say: fightText(entry) })
  await nap(level() ? 520 : 1400)
  payOut(t, entry.mana, () => middle(hit))
  const [lost] = entry.lost
  if (!lost) return turnBack(t, target.seat, lane, hit)
  const dead = { ...lost, element: hit }
  const piece = shatter(t, dead)
  await nap(230 + weight(dead.card) * 130)
  await gatherUp(t, dead, piece)
}

/** Death: a card and the one across from it are cut down together. */
export async function reap(t: Telling, entry: Extract<LogEntry, { type: 'reaped' }>) {
  const pending = t.to.pending?.type === 'look' ? t.to.pending : null
  const element = (up: Shown) => laneOf(t.sideOf(up.seat), up.lane)
  light(t.sideOf(entry.seat), 'death')
  t.change({ say: '', actions: [], pending })
  for (const up of entry.lost) if (up.seat !== t.to.you && !t.from.players[up.seat].lanes[up.lane as Lane]?.card) flip(element(up), true)
  await nap(420)
  sound.scythe()
  if (level()) slash('#d9f5e4', '#3f9a4a')
  shake(2)
  await nap(level() ? 190 : 1400)
  const dead = entry.lost.map((up) => ({ ...up, element: element(up) }))
  const wrecks = dead.map((card) => shatter(t, card))
  payOut(t, entry.mana, (seat) => middle(laneOf(t.sideOf(seat), entry.lane)))
  await nap(420)
  await Promise.all(dead.map((card, i) => gatherUp(t, card, wrecks[i])))
  await nap(60)
}

/** A shield goes up in front of cards that did not have one. */
export function newShields({ from, to, sideOf }: Telling) {
  to.players.forEach(({ lanes }, seat) =>
    lanes.forEach((held, lane) => {
      const before = from.players[seat].lanes[lane]
      if (!held?.shield || !before || before.shield >= held.shield) return
      const element = laneOf(sideOf(seat), lane)
      sound.built()
      ripple(element, '#b4d6ff', 0.6)
      ring(middle(element), '#b4d6ff', 34, 2)
      kick(element.querySelector('.shield'), 1.4, 260)
      burst(middle(element), { n: 12, colors: ['#688ed6', WHITE], speed: 1.8, up: 0.6, life: 22, spread: element.offsetWidth * 0.4 })
    }),
  )
}
