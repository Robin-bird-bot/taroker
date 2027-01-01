import { isJoker, type Rank } from '../../../engine/cards'
import { itemText } from '../../../games/warot/goods'
import type { LogEntry } from '../../../games/warot/log'
import type { Banner } from '../../../games/warot/state'
import type { HeldCard } from '../../../games/warot/view'
import { drawIn, kick, loose, poseOf, shake, topOf } from '../../feel/moves'
import { burst, ring } from '../../feel/particles'
import { drop, later, level, move, nap } from '../../feel/run'
import { comet } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import type { Side } from '../tableData'
import { arrive } from './battlefields'
import { inFan, laneOf, ownedTarot, pileOf, portraitOf, sideColor, theirCards, unmarked, type Telling } from './telling'

/*
 * War items at the table: each one is held up for both to see, flies to its place and takes hold. Then what plans and
 * banners do later in the round. From design/feel/warot-war-items.js and design/feel/warot-banners.js.
 */

type ItemEntry = Extract<LogEntry, { type: 'item' }>

// ---------- Signs at the edge of the table ----------

const signOf = (side: Side, plan: string) => find(`[data-plan="${side}-${plan}"]`)
const bannerAt = (side: Side, banner: string) => find(`[data-banner="${side}-${banner}"]`)
/** A plan or an orb is at work. Gives back where its sign is. */
export function planPulse(side: Side, plan: string): Spot | null {
  const sign = signOf(side, plan)
  if (!sign) return null
  const at = middle(sign)
  kick(sign, 1.35, 280)
  ring(at, sideColor(side), 38, 3)
  return at
}
export function bannerPulse(side: Side, banner: string) {
  const cloth = bannerAt(side, banner)
  if (!cloth || !level()) return
  kick(cloth, 1.15, 300)
  burst(middle(cloth), { n: 18, colors: ['#ffe7a0', '#fff'], speed: 2, up: 0.8, life: 30, spread: cloth.offsetWidth })
}
/** Comets from a sign to everything an orb works on. */
function send(from: Spot | null, to: HTMLElement[], colors: string[]) {
  if (!from || !level()) return
  to.forEach((target, i) => later(i * 45, () => {
    const end = middle(target)
    for (let n = 0; n < 4; n++) later(n * 40, () => comet(from, end, colors[n % colors.length], 400))
  }))
}

// ---------- Before the opening cards ----------

/** Held up for both to see. Then it flies to where it belongs. */
async function holdUp(t: Telling, { seat, item, rank, tarot, kept }: ItemEntry) {
  const side = t.sideOf(seat)
  const color = sideColor(side)
  t.change({ turned: { seat, item, ...(rank && { rank }), ...(tarot && { tarot }) } })
  const card = find('.turned')!
  const [x, y] = middle(card)
  const portrait = portraitOf(side)
  const [fromX, fromY] = portrait ? middle(portrait) : [window.innerWidth / 2, window.innerHeight]
  sound.whoosh()
  sound.call(98, 0.35)
  if (level()) {
    move(
      card,
      [
        { transform: `translate(${fromX - x}px,${fromY - y}px) scale(.2) rotate(-12deg)`, opacity: 0.4 },
        { transform: 'translate(0,-2%) scale(1.1) rotate(3deg)', opacity: 1, offset: 0.75 },
        { transform: 'none' },
      ],
      360,
      { easing: 'steps(12)' },
    )
    await nap(360)
    sound.slam(0.6)
    sound.magic()
    ring([x, y], color, 100, 4)
    burst([x, y], { n: 46, colors: [color, '#b0bed4', '#fff6d8'], speed: 3.6, up: 1, life: 38, spread: card.offsetWidth * 0.6 })
    shake(2)
  }
  await nap(t.isMine(seat) ? 750 : rank || tarot ? 1650 : 1250)
  if (level()) {
    const { left, top, height } = find('.battlefield')!.getBoundingClientRect()
    // A Battlefield that does not count goes back to whoever played it.
    const [toX, toY] = kept ? [fromX, fromY] : [left + 6 * stage.u, top + height * (side === 'you' ? 0.72 : 0.28)]
    if (kept) {
      sound.drop()
      move(card, [{ filter: 'none' }, { filter: 'grayscale(1) brightness(.6)' }], 260, { fill: 'forwards', easing: 'steps(6)' })
      await nap(420)
    }
    move(
      card,
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${(toX - x) * 0.9}px,${(toY - y) * 0.9}px) scale(.26)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${toX - x}px,${toY - y}px) scale(.2)`, opacity: 0 },
      ],
      300,
      { easing: 'steps(11)', fill: 'forwards' },
    )
    await nap(300)
  }
  t.change({ turned: undefined })
  sound.land(1)
}

/** Your cards, as they are once everything has been turned over. What the Sun and the Moon do comes later. */
const nowInHand = (t: Telling, which: (held: HeldCard) => boolean) => {
  const now = new Map(t.to.hand.map((held) => [held.key, unmarked(held, litRanks(t))]))
  t.change({ hand: t.scene().hand.map((held) => (which(held) ? (now.get(held.key) ?? held) : held)) })
}
/** Ranks that are open everywhere, so that it is not because of the Sun. */
export const litRanks = ({ to }: Telling): Rank[] => to.players.flatMap(({ plans }) => plans.flatMap(({ id, rank }) => (id === 'revelation' && rank ? [rank] : [])))

/** An orb for one rank reaches every card of it that you hold. */
async function reachRank(t: Telling, { seat, item, rank }: ItemEntry, colors: string[]) {
  const isIt = ({ card }: HeldCard) => !isJoker(card) && card.rank === rank
  const keys = new Set(t.scene().hand.filter(isIt).map(({ key }) => key))
  const cards = inFan().filter((element) => keys.has(element.dataset.card!))
  send(planPulse(t.sideOf(seat), item), cards, colors)
  await nap(cards.length > 0 ? 430 : 200)
  nowInHand(t, isIt)
  for (const element of cards) burst(middle(element), { n: 22, colors, speed: 2.4, up: 1.2, life: 40, spread: element.offsetWidth * 0.7 })
  await nap(260)
}

const backOf = (side: Side) => find(`[data-pile="${side}-deck"] img`)?.getAttribute('src') ?? ''
/** Cards come from somebody's deck into their hand. */
async function drawMore(t: Telling, seat: number, count: number) {
  const side = t.sideOf(seat)
  const leave = () => t.player(seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
  const more = () => t.player(seat, ({ cardsInHand }) => ({ cardsInHand: cardsInHand + count }))
  if (!t.isMine(seat)) {
    more()
    return drawIn(theirCards(side).slice(-count).map((element) => ({ element, isBack: true })), pileOf(side, 'deck'), backOf(side), leave)
  }
  const had = new Set(t.scene().hand.map(({ key }) => key))
  more()
  t.change({ hand: [...t.scene().hand, ...t.to.hand.filter(({ key }) => !had.has(key)).map((held) => unmarked(held, litRanks(t)))] })
  return drawIn(inFan().filter((element) => !had.has(element.dataset.card!)).map((element) => ({ element })), pileOf('you', 'deck'), backOf('you'), leave)
}

/** What some of them do the moment they lie on the table. Any other only lights up. */
const AT_ONCE: Record<string, (t: Telling, entry: ItemEntry) => Promise<void>> = {
  async battle(t, { seat }) {
    const side = t.sideOf(seat)
    const { length } = t.scene().players[seat].lanes
    t.player(seat, ({ lanes }) => ({ lanes: [...lanes, null] }))
    const lane = laneOf(side, length)
    sound.built()
    sound.slam(0.7)
    shake(3)
    ring(middle(lane), '#ff8a2a', 70, 4)
    burst(middle(lane), { n: 46, colors: ['#ff8a2a', '#ffd35a', '#5a4a5a'], speed: 3.4, up: 1.2, life: 36, spread: lane.offsetWidth })
    kick(lane, 1.12, 260)
    await nap(420)
  },
  async tactics(t, { seat, item }) {
    planPulse(t.sideOf(seat), item)
    const count = Math.min(itemText(item).cards ?? 0, t.scene().players[seat].cardsInDeck)
    if (count > 0) await drawMore(t, seat, count)
  },
  async rejuvenation(t, entry) {
    sound.glow()
    sound.star(3, 8)
    await reachRank(t, entry, ['#3ff0c0', '#a8ffe8', '#1fa88c'])
  },
  async corruption(t, entry) {
    sound.call(70, 0.5)
    await reachRank(t, entry, ['#7a2ad0', '#3a5cff', '#e8f0ff'])
  },
  async revelation(t, entry) {
    sound.magic()
    const sign = signOf(t.sideOf(entry.seat), entry.item)
    if (sign) ring(middle(sign), '#ffb23a', window.innerWidth * 0.5, 5)
    await reachRank(t, entry, ['#ff9a2a', '#ffe08a', '#fff6d8'])
    t.to.players.forEach(({ openHand }, seat) => t.player(seat, () => ({ openHand })))
    for (const open of stage.element?.querySelectorAll('.rival-open') ?? []) kick(open, 1.2, 260)
    await nap(200)
  },
  async null(t, { seat, item, tarot }) {
    const them = 1 - seat
    const side = t.sideOf(them)
    const target = tarot ? ownedTarot(side, tarot) : null
    const pulse = planPulse(t.sideOf(seat), item)
    if (target) {
      send(pulse, [target], ['#5a4aff', '#b0a4ff', '#7a1ac0'])
      await nap(420)
    }
    sound.crack(2)
    // The World takes its lane with it, and the Hierophant a tome.
    t.player(them, ({ lanes }) => ({ asleep: t.to.players[them].asleep, spells: t.to.players[them].spells, lanes: tarot === 'world' ? lanes.slice(0, -1) : lanes }))
    if (t.isMine(them)) t.change({ slots: t.to.slots })
    const asleep = tarot ? ownedTarot(side, tarot) : null
    if (asleep) {
      kick(asleep, 1.15, 260)
      ring(middle(asleep), '#5a4aff', 46, 4)
      burst(middle(asleep), { n: 40, colors: ['#5a4aff', '#b0a4ff', '#1e1c68'], speed: 2.6, up: 0.4, life: 44, spread: asleep.offsetWidth })
    }
    await nap(420)
  },
  async chaos(t, { seat, item }) {
    const colors = ['#ff4fe0', '#ffffff', '#a01878']
    const cards = t.isMine(seat) ? inFan() : theirCards(t.sideOf(seat))
    send(planPulse(t.sideOf(seat), item), cards, colors)
    sound.magic()
    await nap(430)
    cards.forEach((element, i) => later(i * 50, () => {
      burst(middle(element), { n: 16, colors, speed: 2.8, up: 1, life: 34, spread: element.offsetWidth * 0.6 })
      sound.click(0.6)
    }))
    if (t.isMine(seat)) nowInHand(t, () => true)
    await nap(420)
  },
}

/** A banner goes up. The same one again starts anew, and without room the one that makes way comes down. */
async function raise(t: Telling, { seat, item }: ItemEntry) {
  const side = t.sideOf(seat)
  const end = t.to.players[seat].banners
  const fresh = end.find(({ id }) => id === item)
  if (fresh) {
    t.player(seat, ({ banners }) => {
      const others = banners.filter(({ id }) => id !== item)
      const room = others.length < 3 ? others : others.filter(({ id }) => end.some((banner) => banner.id === id))
      const order = (banner: Banner) => end.findIndex(({ id }) => id === banner.id)
      return { banners: [...room, fresh].toSorted((a, b) => order(a) - order(b)) }
    })
  }
  for (let i = 0; i < 4; i++) later(i * 40, () => sound.riffle(i))
  sound.call(130, 0.4)
  const cloth = bannerAt(side, item)
  const picture = cloth?.querySelector('.live')
  if (!cloth || !picture || !level()) return nap(300)
  const { left, top, width, height } = cloth.getBoundingClientRect()
  move(
    picture,
    [
      { transform: 'translateY(-60%) rotate(-9deg)', opacity: 0 },
      { transform: 'translateY(3%) scaleY(.93)', opacity: 1, offset: 0.42 },
      { transform: 'rotate(4deg)', offset: 0.62 },
      { transform: 'rotate(-2deg)', offset: 0.8 },
      { transform: 'none' },
    ],
    620,
    { easing: 'steps(18)' },
  )
  await nap(260)
  sound.slam(0.7)
  sound.thud(4)
  shake(3)
  burst([left + width / 2, top + height * 0.98], { n: 26, colors: ['#ffe7a0', '#8d7a6a', '#fff'], speed: 2.6, up: 0.8, life: 30, spread: width })
  await nap(260)
}

/** Everything both have chosen, one after another. */
export async function turnItems(t: Telling, news: LogEntry[]) {
  const { from, to } = t
  t.show({ ...from, phase: to.phase, busy: [], arming: null, goods: to.goods, say: '', actions: [] })
  for (const entry of news) {
    if (entry.type !== 'item') continue
    const { seat, item, side, rank, tarot, kept } = entry
    await holdUp(t, entry)
    if (kept) continue
    const { kind } = itemText(item)
    if (kind === 'battlefield') {
      const part = side === undefined ? 'all' : t.sideOf(side) === 'you' ? 'low' : 'top'
      await arrive(item, part, () => to.players.forEach(({ ground }, at) => t.player(at, () => ({ ground }))))
    } else if (kind === 'banner') await raise(t, entry)
    else {
      t.player(seat, ({ plans }) => ({ plans: [...plans, { id: item, ...(rank && { rank }), ...(tarot && { tarot }) }] }))
      if (AT_ONCE[item]) await AT_ONCE[item](t, entry)
      else {
        planPulse(t.sideOf(seat), item)
        sound.glow()
        await nap(260)
      }
    }
  }
}

// ---------- During the round ----------

/** Banners that have hung long enough fall off their poles as a round begins. */
export function bannersFall({ from, to, sideOf, news }: Telling) {
  for (const entry of news) {
    if (entry.type !== 'banner') continue
    const cloth = bannerAt(sideOf(entry.seat), entry.item)
    const picture = cloth?.querySelector<HTMLCanvasElement>('.live')
    if (!cloth || !picture || !level() || from.round === to.round) continue
    const { left, top, width, height } = cloth.getBoundingClientRect()
    const falling = loose(picture, { x: left + width / 2, y: top + height / 2, wide: width, tall: height / width, lean: 0 }, 'fly fallen-banner')
    falling.querySelector('canvas')?.getContext('2d')?.drawImage(picture, 0, 0)
    sound.thud(3)
    move(
      falling,
      [
        { transform: 'none', opacity: 1 },
        { transform: 'rotate(12deg)', offset: 0.3 },
        { transform: `translateY(${height * 0.25}px) rotate(74deg)`, opacity: 1, offset: 0.85 },
        { transform: `translateY(${height * 0.3}px) rotate(80deg)`, opacity: 0 },
      ],
      760,
      { easing: 'ease-in', fill: 'forwards' },
    ).onfinish = () => drop(falling)
  }
}
/** A card of somebody who avenges has died: those next to it get stronger. */
export function avenge(t: Telling, entry: LogEntry) {
  if (!['fight', 'reaped', 'blast', 'felled'].includes(entry.type) || !('lost' in entry) || t.to.phase !== 'playing') return
  for (const seat of new Set((entry.lost as { seat: number }[]).map((dead) => dead.seat))) {
    if (!t.to.players[seat].banners.some(({ id }) => id === 'bavenging')) continue
    const side = t.sideOf(seat)
    bannerPulse(side, 'bavenging')
    t.to.players[seat].lanes.forEach((held, lane) => held && later(160, () => {
      const element = laneOf(side, lane)
      burst(middle(element), { n: 18, colors: ['#ea5a50', '#8a2038', '#ffd0c0'], speed: 2.6, up: 1.6, life: 38, spread: element.offsetWidth * 0.8 })
    }))
  }
}

/** Morphing: a card from the hand goes under the deck, and the top one comes up. */
export async function morphed(t: Telling, { seat, cards }: Extract<LogEntry, { type: 'morphed' }>) {
  const { from, to } = t
  const side = t.sideOf(seat)
  const mine = t.isMine(seat)
  const now = new Set(to.hand.map(({ key }) => key))
  const gone = mine ? from.hand.find(({ key }) => !now.has(key)) : undefined
  const element = mine ? (gone ? find(`[data-card="${CSS.escape(gone.key)}"]`) : null) : theirCards(side).at(-1)
  const pose = element ? poseOf(element) : null
  const copy = element && pose && level() ? loose(element.querySelector<HTMLElement>('.card') ?? element, pose, 'fly loose') : null
  const sign = planPulse(side, 'morphing')
  sound.magic()
  t.change({ say: '', actions: [], hand: from.hand.filter((held) => held !== gone), players: from.players.map((player, i) => (i === seat ? { ...player, cardsInHand: player.cardsInHand - 1, cardsInDeck: player.cardsInDeck + 1, plans: to.players[seat].plans } : player)) })
  const pile = topOf(pileOf(side, 'deck'))?.middle ?? (portraitOf(side) ? middle(portraitOf(side)!) : null)
  if (copy && pose && pile) {
    if (sign) for (let i = 0; i < 4; i++) later(i * 40, () => comet(sign, [pose.x, pose.y], ['#43d6f0', '#8ff0ff', '#fff'][i % 3], 260))
    move(copy, [{ transform: `rotate(${pose.lean}deg)`, opacity: 1 }, { transform: `translate(${pile[0] - pose.x}px,${pile[1] - pose.y}px) scale(.35)`, opacity: 0.9 }], 300, { easing: 'steps(11)', fill: 'forwards' })
    await nap(300)
    sound.land(0.6)
  }
  if (copy) drop(copy)
  await drawMore(t, seat, cards.length)
  t.show(t.outcome())
}

/** What was left in the hand of whoever lost goes under a deck: their own, or that of the winner. */
export function handGoes(t: Telling, { seat, to }: Extract<LogEntry, { type: 'handed' }>): () => Promise<void> {
  const side = t.sideOf(seat)
  const elements = t.isMine(seat) ? inFan() : theirCards(side)
  const copies = level() ? elements.map((element) => ({ pose: poseOf(element), copy: loose(element.querySelector<HTMLElement>('.card') ?? element, poseOf(element), 'fly loose') })) : []
  return async () => {
    const goal = t.sideOf(to)
    const pile = topOf(pileOf(goal, 'deck'))?.middle
    const portrait = portraitOf(goal)
    const [x, y] = pile ?? (portrait ? middle(portrait) : [window.innerWidth / 2, window.innerHeight])
    const plan = to === seat ? 'dimensions' : 'scavenge'
    planPulse('them', plan)
    planPulse('you', plan)
    sound.whoosh()
    const up = -8 * stage.u
    copies.forEach(({ copy, pose }, i) => {
      later(260 + i * 70, () => sound.flick())
      move(
        copy,
        [
          { transform: `rotate(${pose.lean}deg)`, opacity: 1 },
          { transform: `translate(${(x - pose.x) * 0.4}px,${(y - pose.y) * 0.4 + up}px) scale(.9)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${x - pose.x}px,${y - pose.y}px) scale(.3)`, opacity: 0.7 },
        ],
        520,
        { delay: 260 + i * 70, fill: 'both', easing: 'steps(16)' },
      ).onfinish = () => drop(copy)
    })
    await nap(level() ? 260 + copies.length * 70 + 460 : 300)
    sound.land(0.8)
  }
}
