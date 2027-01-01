import type { PlayingCard } from '../../../engine/cards'
import { isJoker } from '../../../engine/cards'
import { AFTER_TWO } from '../../../games/warot/cards'
import type { LogEntry } from '../../../games/warot/log'
import type { PerkId } from '../../../games/warot/state'
import { costOf } from '../../../games/warot/tasks'
import type { SeenCard } from '../../../games/warot/view'
import { faceOfCard, go, takeOut } from '../../feel/cards'
import { kick, popTop, poseOf, putDown, ripple, shake } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, drop, later, level, move, nap, soft, undress } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { perkName } from '../info'
import type { Lane } from '../tableData'
import { flip, fly, toBase, unflip } from './clash'
import { shieldUp } from './fights'
import { entrance } from './tarots'
import { cardIn, FACE_DOWN, flare, handPose, laneOf, sideColor, pileOf, theirHand, type Telling } from './telling'

/*
 * What each perk looks like when it does something. One without an entry here only says its name. For the other
 * player there is less to see: nothing here shows more than the log tells.
 */

type PerkEntry = Extract<LogEntry, { type: 'perk' }>
type Show = (t: Telling, entry: PerkEntry, isYou: boolean) => Promise<void>

const FLEECE = ['#fbf4e8', '#d6cace', '#fff']
/** Long enough to read that a perk was used. */
const READ = 900

/** Every card a player has in play. */
const inLanes = (t: Telling, seat: number) =>
  t.scene().players[seat].lanes.flatMap((held, lane) => (held ? [laneOf(t.sideOf(seat), lane)] : []))
/** Says which perk the other player used, where nothing on the table shows it. */
async function tell(t: Telling, { seat, perk }: PerkEntry) {
  t.change({ say: `${t.to.players[seat].name} used ${perk ? perkName(perk.id) : 'a perk'}` })
  await nap(READ)
}
/** The card turns up for the round, whoever it belongs to. */
async function show(t: Telling, element: HTMLElement, isYou: boolean) {
  t.show(t.outcome())
  if (!isYou) flip(element, true)
  await nap(120)
}

const SHOWS: Partial<Record<PerkId, Show>> = {
  async bodyguard(t, { seat, lane }) {
    t.show(t.outcome())
    flare(laneOf(t.sideOf(seat), lane!), 'bodyguard')
    shieldUp(t, seat, lane!)
    await nap(320)
  },
  async demoralizing(t, { seat, amount }) {
    t.show(t.outcome())
    for (const element of inLanes(t, 1 - seat)) flare(element, 'demoralizing', `−${-amount!} attack`)
    sound.sag()
    await nap(420)
  },
  async 'shield-pack'(t, { seat, lane }) {
    t.show(t.outcome())
    flare(laneOf(t.sideOf(seat), lane!), 'shield-pack')
    shieldUp(t, seat, lane!)
    await nap(360)
  },
  // Only ever seen by whoever did it.
  async subterfuge(t, { lane }) {
    const pose = handPose(t)
    const element = laneOf('you', lane!)
    t.show(t.outcome())
    begin(putDown(element, pose, sideColor('you')))
    sound.whoosh()
    await nap(260)
    flare(element, 'subterfuge')
    await nap(200)
    await entrance(t, [lane!])
  },
  async backup(t, { seat, lane }, isYou) {
    const pose = isYou ? handPose(t) : theirHand(t.sideOf(seat))
    const element = laneOf(t.sideOf(seat), lane!)
    t.show(t.outcome())
    begin(putDown(element, pose, sideColor(t.sideOf(seat))))
    await nap(420)
    if (isYou) await entrance(t, [lane!])
  },
  shapeshifter: (t, { seat, lane }) => spin(t, seat, lane!),
  async organize(t, entry, isYou) {
    if (!isYou) t.change({ say: `${t.to.players[entry.seat].name} used ${perkName('organize')}` })
    sound.horn()
    inLanes(t, entry.seat).forEach((element, i) =>
      later(i * 80, () => {
        kick(element, 1.16, 240)
        ring(middle(element), '#b06cff', 36, 3)
      }),
    )
    await nap(520)
  },
  async commander(t, { seat, lane }) {
    // The log does not say which card it was, but that one is about to attack.
    const { log, pending } = t.to
    const next = log.slice(log.length - t.news.length).find((entry) => entry.type === 'fight')?.sides[0].lane ?? (pending?.type === 'tie' ? pending.fight.lane : pending?.type === 'choice' ? pending.during?.from?.lane : null)
    const soldier = lane ?? next
    if (typeof soldier === 'number') flare(laneOf(t.sideOf(seat), soldier), 'commander')
    await nap(200)
  },
  async mighty(t, { lane, amount }) {
    t.show(t.outcome())
    flare(laneOf('you', lane!), 'mighty', `+${amount} attack`)
    await nap(300)
  },
  async devouring(t, entry, isYou) {
    const { seat, cards, lane, amount } = entry
    const pose = isYou ? handPose(t) : null
    const element = isYou ? laneOf('you', lane!) : null
    const { lost } = t.scene().players[seat]
    t.show(t.outcome())
    const [{ card }] = cards
    if (element && pose && card && level()) {
      t.player(seat, () => ({ lost }))
      const eaten = takeOut(faceOfCard(card, 'warot'), pose)
      eaten.box.style.zIndex = '66'
      sound.whoosh()
      await go(eaten, middle(element), { wide: 3 * stage.u, ms: 260 })
      drop(eaten.box)
      t.player(seat, () => ({ lost: [...lost, card] }))
    }
    sound.growl()
    sound.crack(1)
    shake(1.6)
    popTop(pileOf(t.sideOf(seat), 'lost'))
    if (!element) return tell(t, entry)
    flare(element, 'devouring', `+${amount} / +${amount}`)
    await nap(300)
  },
  async taunt(t, { seat, lane }, isYou) {
    const element = laneOf(t.sideOf(seat), lane!)
    await show(t, element, isYou)
    if (level()) move(element, [{ scale: 1 }, { scale: 1.5, offset: 0.4 }, { scale: 0.94, offset: 0.62 }, { scale: 1 }], 520)
    dress(element, { 'z-index': '30' })
    await nap(240)
    const at = middle(element)
    sound.thud(8, 1)
    shake(3)
    ;['#fd003e', '#ffd35a', '#fff'].forEach((color, i) => later(i * 90, () => ring(at, color, 50 + i * 22, 4)))
    burst(at, { n: 30, colors: ['#fd003e', '#ffd35a'], speed: 4, up: 0.6, life: 26 })
    await nap(460)
    undress(element)
  },
  async 'time-bomb'(t, { seat, lane }, isYou) {
    const element = laneOf(t.sideOf(seat), lane!)
    await show(t, element, isYou)
    const bomb = element.querySelector('.rider.bomb')
    const [x, y] = middle(element)
    if (bomb && level()) {
      const { u } = stage
      move(bomb, [{ translate: `0 ${-24 * u}px`, rotate: '-30deg' }, { translate: '0 0', rotate: '0deg', offset: 0.6 }, { translate: `0 ${-2.4 * u}px`, offset: 0.78 }, { translate: '0 0' }], 480, { easing: 'ease-in' })
      await nap(290)
    }
    sound.thud(6, 1)
    shake(1.6)
    ring([x, y], '#ff7a1a', 44, 3)
    await nap(230)
    const wide = element.offsetWidth
    for (let i = 0; i < 3; i++) {
      sound.tick(i)
      burst([x + wide * 0.2, y - wide * 0.25], { n: 7, colors: ['#ffd35a', '#ff7a1a'], speed: 1.8, up: 1, life: 16 })
      await nap(110)
    }
  },
  async lamb(t, { lane }) {
    t.show(t.outcome())
    const element = laneOf('you', lane!)
    sound.pop(7)
    burst(middle(element), { n: 40, colors: FLEECE, speed: 2.6, up: 0.8, g: 0.01, life: 44, size: 6, spread: element.offsetWidth * 0.6 })
    const lamb = element.querySelector('.rider.lamb')
    if (lamb && level()) move(lamb, [{ scale: '0 0' }, { scale: '1.4 0.8', offset: 0.45 }, { scale: '0.85 1.2', offset: 0.7 }, { scale: '1 1' }], 460)
    await nap(560)
  },
  async knight(t, entry, isYou) {
    if (!isYou) {
      sound.crownlet(4)
      return tell(t, entry)
    }
    const [was, now] = entry.cards.map(({ card }) => card!)
    const held = t.from.hand.find(({ key, card }) => JSON.stringify(card) !== JSON.stringify(t.to.hand.find((other) => other.key === key)?.card))
    const element = held ? find(`[data-card="${CSS.escape(held.key)}"]`) : null
    if (element && level()) await knighted(element, was, now)
    else sound.crownlet(4)
    t.show(t.outcome())
    if (element) undress(element)
  },
  async intel(t, entry, isYou) {
    if (!isYou) return tell(t, entry)
    const { pending } = t.to
    t.show(t.outcome({ pending }))
    if (pending?.type !== 'look') return
    for (const { seat, lane } of pending.shown) if (typeof lane === 'number') flip(laneOf(t.sideOf(seat), lane), true)
    sound.flick()
    await nap(330)
  },
}

/** A perk that was used, or did something on its own. */
export async function perk(t: Telling, entry: PerkEntry) {
  const { seat, perk: used } = entry
  const isYou = t.isMine(seat)
  if (used) t.pay(seat, costOf(used.id))
  else t.paySecret(seat, entry)
  t.change({ say: '', actions: [], pending: null })
  const played = used && SHOWS[used.id]
  if (played) await played(t, entry, isYou)
  else if (!isYou) await tell(t, entry)
}

/** Knight: the card rises out of the hand into golden light, and comes back as a Queen. */
async function knighted(element: HTMLElement, was: PlayingCard, now: PlayingCard) {
  const { u } = stage
  const pose = poseOf(element)
  const card = takeOut(faceOfCard(was, 'warot'), pose)
  card.box.style.zIndex = '69'
  dress(element, { visibility: 'hidden' })
  const [x, y] = [pose.x, Math.min(pose.y - 15 * u, window.innerHeight - 17 * u)]
  await go(card, [x, y], { wide: Math.max(pose.wide, 12 * u), ms: 260 })
  sound.horn()
  for (let i = 0; i < 9; i++) later(i * 26, () => burst([x, y - 10 * u + i * 2.4 * u], { n: 6, colors: ['#ffd35a', '#fff6d8'], speed: 1.2, up: -0.4, life: 22, spread: 9 * u }))
  move(card.box, [{ filter: 'none' }, { filter: 'brightness(3) sepia(.6)', offset: 0.5 }, { filter: 'none' }], 520)
  await nap(260)
  card.box.replaceChildren(faceOfCard(now, 'warot'))
  sound.crownlet(5)
  ring([x, y], '#ffd35a', 56, 4)
  shake(1.4)
  await nap(420)
  drop(card.box)
}

const SHOWN_COLORS = ['#b98aff', WHITE, '#f2b632']
/** A 2, or a Shapeshifter: it turns over and over, a different card each time, slower and slower. Theirs only ever shows its back. */
export async function spin(t: Telling, seat: number, lane: Lane) {
  const { from, to } = t
  const isYou = t.isMine(seat)
  const side = t.sideOf(seat)
  const element = laneOf(side, lane)
  const card = to.players[seat].lanes[lane]?.card ?? null
  t.change({ say: '', actions: [] })
  if (!level()) {
    sound.magic()
    return nap(isYou ? 0 : 300)
  }
  const wide = element.offsetWidth
  dress(element, { 'z-index': '30' })
  sound.swing(0.25)
  fly(element, (k) => ({ y: (side === 'you' ? -3.4 : 3.4) * stage.u * soft(k), grow: 1 + 0.3 * soft(k), tip: 12 * Math.sin(Math.PI * k) }), 230)
  await nap(230)
  const at = middle(element)
  const TURNS = 7
  /** On the way it is only a card, without films or numbers. */
  const plain = (face: PlayingCard): SeenCard => ({ ...from.players[seat].lanes[lane]!, card: face, numbers: null, perks: [] })
  for (let i = 0; i < TURNS; i++) {
    const ms = 34 + i * i * 2.5
    sound.turn(i)
    move(cardIn(element), [{ scale: '1 1' }, { scale: '0 1' }], ms, { fill: 'forwards', easing: 'ease-in' })
    await nap(ms)
    if (isYou) t.lane(seat, lane, i < TURNS - 1 ? plain(AFTER_TWO[Math.floor(Math.random() * AFTER_TWO.length)]) : to.players[seat].lanes[lane])
    move(cardIn(element), [{ scale: '0 1' }, { scale: '1 1' }], ms, { fill: 'forwards', easing: 'ease-out' })
    burst(at, { n: 5, colors: SHOWN_COLORS, speed: 1.6 + i * 0.2, up: 0.7, life: 22, spread: wide })
    await nap(ms)
  }
  sound.magic()
  ring(at, sideColor('you'), 44, 2)
  ring(at, WHITE, 28)
  burst(at, { n: 34, colors: SHOWN_COLORS, speed: 3, up: 1.2, mark: isYou && card && !isJoker(card) ? card.suit : null, life: 38, spread: wide * 0.6 })
  move(cardIn(element), [{ filter: 'brightness(2.2)' }, { filter: 'none' }], 300)
  await nap(isYou ? 460 : 200)
  toBase(element)
  await nap(225)
  sound.land(0.8)
  ripple(element, sideColor('you'), 0.6)
}

/** The round is over, and each 2 of yours that was used and lived is that 2 again. */
export async function backToTwos(t: Telling, seat: number): Promise<void> {
  const twos = t.scene().players[seat].lanes.flatMap((held, lane) => (held?.two ? [{ lane, two: held.two }] : []))
  if (twos.length === 0) return
  const turn = () => {
    // Its numbers were those of the other card.
    for (const { lane, two } of twos) t.lane(seat, lane, { ...FACE_DOWN, card: two })
  }
  if (!level()) return turn()
  await nap(420)
  sound.magic()
  for (const { lane } of twos) {
    const element = laneOf(t.sideOf(seat), lane)
    burst(middle(element), { n: 30, colors: ['#b98aff', WHITE, '#6a3cc0'], speed: 2.4, up: 1, life: 30, spread: element.offsetWidth * 0.5 })
    move(cardIn(element), [{ scale: '1 1', filter: 'none' }, { scale: '.08 1.1', filter: 'brightness(2.4)', offset: 0.5 }, { scale: '1 1', filter: 'none' }], 320)
  }
  await nap(150)
  turn()
  await nap(260)
}

/** A copy turns over once more, and is the real card again. */
export async function turnReal(t: Telling, { seat, lane }: Extract<LogEntry, { type: 'turnedBack' }>) {
  if (lane === null || !t.scene().players[seat].lanes[lane]) return
  const element = laneOf(t.sideOf(seat), lane)
  flip(element, false)
  sound.turn(2)
  await nap(120)
  t.show(t.outcome())
  unflip(element)
  flip(element, true)
  burst(middle(element), { n: 12, colors: SHOWN_COLORS, speed: 1.6, up: 0.7, life: 22, spread: element.offsetWidth })
  await nap(200)
}
