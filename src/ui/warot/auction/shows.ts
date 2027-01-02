import type { LogEntry } from '../../../games/warot/log'
import type { Ware } from '../../../games/warot/state'
import type { SeenLot } from '../../../games/warot/view'
import { burst, rain, ring, WHITE } from '../../feel/particles'
import { kick, shake as shakeAll } from '../../feel/moves'
import { drop, lasting, later, level, move, nap, prop } from '../../feel/run'
import { secret, sound } from '../../feel/sound'
import { middle, stage, type Spot } from '../../feel/stage'
import type { Play } from '../../table/useShow'
import { spellText } from '../../../games/warot/goods'
import { art } from '../pieces/art'
import { biddersOn, type AuctionScene, type Showdown } from './auctionData'
import { openSmall } from './foil'
import { flying, gemLook, rarityOf } from './gems'

/*
 * What happened at the auction, played out from one view to the next: the cloth and the lots, spoils, the bell, every gem,
 * and who gets what. Everything is decided already. From design/feel/warot-auction.js.
 */

type Set = (scene: AuctionScene) => void
const root = () => document.querySelector<HTMLElement>('.auc-screen')
const shake = (power: number) => shakeAll(power, root())
const part = (selector: string) => root()?.querySelector<HTMLElement>(selector) ?? null
const parts = (selector: string) => [...(root()?.querySelectorAll<HTMLElement>(selector) ?? [])]
const seatAt = (seat: number) => part(`[data-seat="${seat}"]`)
const faceOf = (lot: string) => part(`[data-lot="${lot}"] .auc-face`)
const colorAt = (seat: number) => seatAt(seat)?.style.getPropertyValue('--own') || WHITE
const spotOf = (element: Element | null): Spot => (element ? middle(element) : [window.innerWidth / 2, window.innerHeight / 2])
const heatOf = ({ bids }: SeenLot) => new Set(bids.map(({ by }) => by)).size
const GOLD = ['#ffd35a', '#fff6d8']

/** A click while the results are shown makes the rest of this lot faster. */
let pace = 1
export const quicken = () => void (pace = 2.6)
const wait = (ms: number) => nap(ms / pace)
const go = (element: Element | null, frames: Keyframe[], ms: number, more: KeyframeAnimationOptions = {}) => element && level() ? move(element, frames, ms / pace, { ...more, delay: Number(more.delay ?? 0) / pace }) : null

/** Only who is ready has changed. */
export const isNothing = (from: AuctionScene, to: AuctionScene) => from.auction.stage === 'viewing' && to.auction.stage === 'viewing' && from.log.length === to.log.length
/** Nobody may miss the bell, or how it ends. */
export const isStop = (from: AuctionScene, to: AuctionScene) => from.auction.stage !== to.auction.stage

export const playAuction: Play<AuctionScene> = async (from, to, set) => {
  pace = 1
  if (from.isComing) return opening(to, set)
  const news = to.log.slice(from.log.length)
  let now = from
  for (const entry of news) if (entry.type === 'spoil') now = await playSpoil(now, to, entry, set)
  if (from.auction.stage === 'viewing') {
    to.auction.bidders.forEach(({ ready }, seat) => ready && !from.auction.bidders[seat].ready && seat !== to.you && sound.tick(5))
    if (to.auction.stage !== 'viewing') await bell()
  }
  for (const { key, bids } of to.auction.lots) {
    const before = now.auction.lots.find((lot) => lot.key === key)?.bids.length ?? bids.length
    for (let i = before; i < bids.length; i++) now = await place(now, to, key, i, set)
  }
  to.auction.bidders.forEach(({ out }, seat) => out && !from.auction.bidders[seat].out && from.auction.stage === 'bidding' && passed(to, seat))
  if (to.auction.stage === 'over') {
    if (from.auction.stage !== 'over') await results(now, to, set)
  } else if (isTurn(to) && to.auction.laid === 0 && !(isTurn(from) && from.auction.laid === 0)) {
    sound.ready(1)
    sound.tap()
  }
}
const isTurn = ({ auction, you, watching }: AuctionScene) => auction.stage === 'bidding' && auction.turn === you && !watching

/** Something small is thrown from one place to another in an arc. */
async function fly(what: HTMLElement, [x, y]: Spot, [toX, toY]: Spot, size: number, ms = 300, arc = 60) {
  const box = root()
  if (!level() || !box) return
  const element = prop('auc-flying', box)
  element.append(what)
  element.style.width = `${size}px`
  move(
    element,
    [0, 0.25, 0.5, 0.75, 1].map((k) => ({ transform: `translate(${x + (toX - x) * k - size / 2}px, ${y + (toY - y) * k - size / 2 - Math.sin(Math.PI * k) * arc}px) scale(${1.15 - 0.25 * k})` })),
    ms / pace,
    { fill: 'forwards' },
  )
  await wait(ms)
  drop(element)
}
/** A word that slams down over something. */
function shout(text: string, [x, y]: Spot, color: string) {
  const box = root()
  if (!level() || !box) return
  const word = prop('auc-shout', box, 'b')
  word.textContent = text
  word.style.cssText = `left:${x}px;top:${y}px;color:${color}`
  const at = (rest: string) => `translate(-50%, -50%) ${rest}`
  move(word, [{ transform: at('scale(2.6) rotate(-9deg)'), opacity: 0 }, { transform: at('scale(.92) rotate(-4deg)'), opacity: 1, offset: 0.16 }, { transform: at('scale(1) rotate(-4deg)'), opacity: 1, offset: 0.76 }, { transform: 'translate(-50%, -90%) scale(1) rotate(-4deg)', opacity: 0 }], 900, { easing: 'steps(18)' }).onfinish = () => drop(word)
}

// ---------- The start ----------

/** Rare ones are thrown down harder. */
function weightOf({ ware }: SeenLot): number {
  if ('tarot' in ware) return 2
  if ('spell' in ware) return spellText(ware.spell).stars === 3 ? 1 : 0
  return 'perk' in ware && ware.perk.ranks.length > 2 ? 1 : 0
}
/** Lots fall onto the table, one after another. */
function throwDown(lots: SeenLot[], colors = ['#c23e36', '#6e1424', '#cf942c'], gap = 120) {
  const { u } = stage
  lots.forEach((lot, i) => {
    const weight = weightOf(lot)
    go(part(`[data-lot="${lot.key}"]`), [{ transform: `translateY(${-60 * u}px) rotate(${i % 2 ? 12 : -12}deg) scale(1.3)`, opacity: 0 }, { transform: 'translateY(2%) scale(.96, .94)', opacity: 1, offset: 0.76 }, { transform: 'none' }], 320, { delay: i * gap, fill: 'backwards', easing: 'steps(13)' })
    later(i * gap + 240, () => {
      const face = faceOf(lot.key)
      if (!face) return
      const [x, y] = middle(face)
      const { width, height } = face.getBoundingClientRect()
      if (weight > 1) sound.slam(0.6)
      else sound.land(0.8)
      shake(weight > 1 ? 4 : weight ? 2 : 0.8)
      burst([x, y + height * 0.4], { n: 14 + weight * 20, colors: weight ? GOLD : colors, speed: 2.4 + weight, up: 0.7, life: 26, spread: width })
      if (weight) ring([x, y], '#ffd35a', 50 + weight * 20, 3)
      if (weight > 1) sound.magic()
    })
  })
}

/** The cloth rolls out by itself. Everybody comes up behind it, the lots are thrown onto it, and whoever lost gets spoils. */
async function opening(to: AuctionScene, set: Set) {
  const entry = to.log.findLast((one) => one.type === 'auction')
  const drew = (entry?.type === 'auction' && entry.drew) || to.players.map(() => 0)
  const { you, watching, auction, players } = to
  const mine = watching ? 0 : drew[you]
  const table: AuctionScene = { ...to, auction: { ...auction, spoils: auction.spoils.slice(0, auction.spoils.length - mine) }, players: players.map((player, seat) => ({ ...player, spoils: player.spoils - drew[seat] })) }
  if (!level()) return
  sound.whoosh()
  sound.drag()
  go(part('.auc-space'), [{ opacity: 0 }, { opacity: 1 }], 640, { easing: 'steps(12)' })
  go(part('.auc-title'), [{ opacity: 0, translate: '0 -2em' }, { opacity: 1, translate: '0 0' }], 260, { delay: 620, fill: 'backwards', easing: 'steps(6)' })
  go(part('.auc-mat'), [{ opacity: 0, translate: '0 100%' }, { opacity: 1, translate: '0 0' }], 300, { delay: 560, fill: 'backwards', easing: 'steps(8)' })
  parts('.auc-seat').forEach((seat, i) => {
    go(seat.querySelector('.auc-sign'), [{ opacity: 0, scale: '.4' }, { opacity: 1, scale: '1.1', offset: 0.7 }, { opacity: 1, scale: '1' }], 200, { delay: 640 + i * 60, fill: 'backwards', easing: 'steps(6)' })
    go(seat.querySelector('.folk'), [{ translate: '0 110%' }, { translate: '0 -4%', offset: 0.75 }, { translate: '0 7%' }], 320, { delay: 300 + i * 80, fill: 'backwards', easing: 'steps(9)' })
  })
  await wait(860)
  set(table)
  throwDown(auction.lots)
  await wait(420 + auction.lots.length * 120)
  const given = drew.flatMap((count, seat) => Array.from({ length: count }, () => seat))
  if (given.length === 0) return
  const back = () => Object.assign(new Image(), { src: art('spoils/back'), className: 'px' })
  await Promise.all(given.map(async (seat, i) => {
    await wait(i * 110)
    sound.riffle(0)
    const home = seat === you && !watching ? (part('.auc-spoils') ?? part('.auc-mat')) : seatAt(seat)
    await fly(back(), [window.innerWidth / 2, -10 * stage.u], spotOf(home), 7 * stage.u, 380, 20)
    sound.land(0.7)
    kick(home, 1.1, 150)
  }))
}

/** Three strokes over the table, and the bids are open. */
async function bell() {
  const box = root()
  const cloth = part('.auc-lots')?.getBoundingClientRect()
  if (!level() || !box || !cloth) return sound.bell()
  const size = { computer: 26, sideways: 17, upright: 22 }[stage.shape] * stage.u
  const [x, y] = [window.innerWidth / 2, Math.max(size * 0.6, window.innerHeight * (stage.shape === 'sideways' ? 0.42 : 0.46))]
  const whole = prop('auc-bell', box)
  whole.style.cssText = `width:${size}px;height:${size}px;left:${x - size / 2}px;top:${y - size / 2}px`
  const [clapper, body] = ['loot/bell-clapper', 'loot/bell'].map((name) => Object.assign(new Image(), { src: art(name), className: 'px' }))
  whole.append(clapper, body)
  sound.whoosh()
  const up = `translateY(${-y - size}px)`
  move(whole, [{ transform: up }, { transform: 'translateY(4%)', offset: 0.8 }, { transform: 'none' }], 300, { easing: 'steps(11)' })
  await nap(300)
  for (let i = 0; i < 3; i++) {
    const way = i % 2 ? -1 : 1
    move(body, [{ transform: 'none' }, { transform: `rotate(${way * 21}deg)`, offset: 0.35 }, { transform: 'none' }], 330, { easing: 'steps(11)' })
    move(clapper, [{ transform: 'none' }, { transform: `rotate(${way * 33}deg)`, offset: 0.45 }, { transform: 'none' }], 330, { easing: 'steps(11)' })
    await nap(120)
    sound.bell()
    shake(2.4)
    ring([x, y], '#ffd35a', 70 + i * 30, 4)
    later(90, () => ring([x, y], '#fff6d8', 110 + i * 30, 2))
    burst([x + way * size * 0.3, y + size * 0.3], { n: 18, colors: ['#ffe88a', '#f2b632', '#fff6d8'], speed: 3.2, up: 0.6, life: 26 })
    for (const face of parts('.auc-lot .auc-face')) move(face, [{ translate: '0 0' }, { translate: `0 ${-0.7 * stage.u}px`, offset: 0.4 }, { translate: '0 0' }], 200, { easing: 'steps(5)' })
    await nap(230)
  }
  await nap(160)
  move(whole, [{ transform: 'none' }, { transform: 'translateY(6%)', offset: 0.2 }, { transform: up }], 260, { easing: 'steps(9)', fill: 'forwards' })
  await nap(260)
  drop(whole)
}

// ---------- Spoils ----------

/** It is held up for everybody to see, and then it does its work. What that is, is read from what has changed. */
async function playSpoil(from: AuctionScene, to: AuctionScene, { seat, spoil, ware, lot }: Extract<LogEntry, { type: 'spoil' }>, set: Set): Promise<AuctionScene> {
  const isYours = seat === to.you && !to.watching
  const color = colorAt(seat)
  const home = spotOf(isYours ? part('.auc-spoils') : seatAt(seat))
  if (!level()) {
    sound.magic()
    return to
  }
  set({ ...from, played: { seat, spoil } })
  const card = part('.auc-played')
  const at = spotOf(card)
  sound.magic()
  sound.whoosh()
  go(card, [{ transform: `translate(${home[0] - at[0]}px, ${home[1] - at[1]}px) scale(.2) rotate(-12deg)`, opacity: 0.4 }, { transform: 'translate(0, -2%) scale(1.1) rotate(3deg)', opacity: 1, offset: 0.75 }, { transform: 'none' }], 340, { easing: 'steps(12)' })
  await nap(340)
  sound.land(1)
  sound.star(4, 6)
  ring(at, color, 90, 4)
  burst(at, { n: 40, colors: [color, ...GOLD], speed: 3.4, up: 1, life: 36, spread: 15 * stage.u })
  shake(1.6)
  await nap(isYours ? 620 : 1050)
  go(card, [{ transform: 'none', opacity: 1, filter: 'none' }, { transform: 'scale(1.12)', opacity: 1, filter: 'brightness(2.6)', offset: 0.4 }, { transform: 'scale(.5)', opacity: 0, filter: 'brightness(4)' }], 240, { easing: 'steps(8)', fill: 'forwards' })
  await nap(230)
  // Nothing else may be seen of what came after it.
  const after: AuctionScene = { ...to, auction: { ...to.auction, stage: from.auction.stage } }
  set(after)
  await worked(from, after, { seat, ware, key: lot }, at)
  return after
}
async function worked(from: AuctionScene, to: AuctionScene, { seat, ware, key }: { seat: number; ware?: Ware; key?: string }, center: Spot) {
  const isYours = seat === to.you && !to.watching
  const color = colorAt(seat)
  const [before, after] = [from.auction, to.auction]
  const lots = after.lots.filter(({ key }) => !before.lots.some((lot) => lot.key === key))
  if (lots.length > 0) {
    throwDown(lots, [...GOLD, color], 150)
    return nap(520 + lots.length * 120)
  }
  const left = [...from.goods.gems]
  const drawn: (number | string)[] = isYours ? to.goods.gems.filter((gem) => !left.includes(gem) || (left.splice(left.indexOf(gem), 1), false)) : Array.from({ length: Math.max(0, to.players[seat].pouches - from.players[seat].pouches) }, () => color)
  if (drawn.length > 0) {
    await Promise.all(drawn.map(async (gem, i) => {
      await nap(i * 90)
      const home = typeof gem === 'number' ? (part(`[data-gem="${gem}"]`) ?? part('.auc-mat')) : seatAt(seat)
      await fly(flying(gem), center, spotOf(home), (isYours ? 7 : 5) * stage.u, 320, 70)
      sound.coin()
      sound.pick(2 + secret(typeof gem === 'number' ? rarityOf(gem) : 1, 1) * 2)
      burst(spotOf(home), { n: 10, colors: [typeof gem === 'number' ? gemLook(gem).color : color, WHITE], speed: 2, up: 0.9, life: 24 })
      kick(home, 1.12, 150)
    }))
    return
  }
  if (before.worth !== after.worth && after.worth !== null) {
    const { color: tint } = gemLook(after.worth)
    if (rarityOf(after.worth) > 1) sound.win(1)
    else sound.toll()
    const mat = part('.auc-mat')
    if (mat) ring(middle(mat), tint, 150, 5)
    parts('.auc-stock > b').forEach((number, i) => later(i * 70, () => {
      kick(number, 1.7, 300)
      sound.tick(4 + i)
    }))
    for (const gem of parts('.auc-pouch, .auc-stock .auc-gem')) move(gem, [{ filter: 'brightness(3)', scale: 1.4 }, { filter: 'none', scale: 1 }], 460, { easing: 'steps(9)' })
    for (const one of parts('.auc-seat')) burst(middle(one), { n: 20, colors: [tint, '#fff6d8'], speed: 2.6, up: 1, life: 30 })
    return nap(560)
  }
  const sealed = after.lots.find((lot) => lot.sealed !== null && before.lots.find(({ key }) => key === lot.key)?.sealed === null)
  if (sealed) {
    const spot = spotOf(faceOf(sealed.key))
    sound.clack(2)
    sound.slam(0.6)
    shake(3)
    ring(spot, color, 80, 4)
    burst(spot, { n: 36, colors: [color, '#8d9bb0', WHITE], speed: 3, up: 0.8, life: 30, spread: 10 * stage.u })
    kick(part(`[data-lot="${sealed.key}"] .auc-seal`), 1.8, 300)
    return nap(480)
  }
  // Somebody looked into the pouches on a lot.
  const seen = ware && after.lots.find((lot) => (key ? lot.key === key : JSON.stringify(lot.ware) === JSON.stringify(ware)))
  if (seen) {
    const spot = spotOf(faceOf(seen.key))
    sound.star(5, 5)
    ring(spot, '#43d39a', 70, 3)
    if (isYours) parts(`[data-lot="${seen.key}"] .auc-bid > span > *`).forEach((gem, i) => later(i * 70, () => {
      kick(gem, 1.7, 240)
      sound.pick(2 + i)
    }))
    return nap(700)
  }
  const signs = parts('.auc-least')
  if (after.lots.some((lot) => lot.least !== before.lots.find(({ key }) => key === lot.key)?.least)) {
    signs.forEach((sign, i) => later(i * 60, () => {
      kick(sign, 1.5, 260)
      sound.tick(4 + i)
    }))
  } else kick(seatAt(seat), 1.12, 260)
  sound.thud(4)
  await nap(480)
}

// ---------- Bidding ----------

/** What is in the pouches of a lot stays hidden until they are opened. */
function covered(lot: SeenLot, known: SeenLot | undefined): SeenLot {
  return { ...lot, end: null, bids: lot.bids.map((bid, i) => known?.bids[i] ?? bid) }
}
/** One more gem is laid on a lot. Gives back how the table looks then. */
async function place(from: AuctionScene, to: AuctionScene, key: string, at: number, set: Set): Promise<AuctionScene> {
  const lot = to.auction.lots.find((one) => one.key === key)!
  const { by, gem } = lot.bids[at]
  const isYours = by === to.you && !to.watching
  const color = colorAt(by)
  const { u } = stage
  const home = isYours ? part(`[data-gem="${gem}"]`) : seatAt(by)
  const target = part(`[data-lot="${key}"] .auc-bids`)
  sound.swing(0.3)
  await fly(flying(isYours && gem !== null ? gem : color), spotOf(home), spotOf(target), (isYours ? 7.4 : 6) * u, isYours ? 200 : 250, (isYours ? 5 : 8) * u)
  const pouches = from.players[by].pouches - 1
  const now: AuctionScene = {
    ...from,
    goods: isYours ? to.goods : from.goods,
    players: from.players.with(by, { ...from.players[by], pouches }),
    auction: {
      ...from.auction,
      laid: from.auction.laid + 1,
      fakes: isYours ? to.auction.fakes : from.auction.fakes,
      lots: from.auction.lots.map((one) => (one.key === key ? { ...one, tied: false, bids: [...one.bids, isYours ? lot.bids[at] : { by, gem: null, worth: null }] } : one)),
    },
  }
  set(now)
  const bid = part(`[data-lot="${key}"] [data-bidder="${by}"]`)
  const face = faceOf(key)
  const spot = spotOf(bid ?? face)
  const rarity = isYours && gem ? rarityOf(gem) : 0
  const weight = isYours ? rarity : 1
  kick(bid, isYours ? 1.3 + rarity * 0.08 : 1.35, 200)
  go(face, [{ transform: 'none' }, { transform: `translateY(${1 + weight * 0.5}%) scale(${1 - 0.02 * (weight + 1)}) rotate(${at % 2 ? 1.6 : -1.6}deg)`, offset: 0.3 }, { transform: 'none' }], 190, { easing: 'steps(7)' })
  if (isYours) {
    // A false gem sounds like a green one, so that nobody who sits near you hears a bluff.
    const heard = secret(rarity, 1)
    sound.coin()
    sound.crownlet(heard * 4)
    sound.thud(1 + heard * 2)
    if (heard === 3) sound.slam(0.5)
    const { color: tint } = gemLook(gem ?? 0)
    if (!gem) burst(spot, { n: 12, colors: ['#8a7871', '#3b302e'], speed: 1.6, up: 0.6, life: 24 })
    else {
      burst(spot, { n: 12 + rarity * 12, colors: [tint, '#fff6d8', WHITE], speed: 2 + rarity * 0.6, up: 1, life: 24 + rarity * 5 })
      ring(spot, tint, 22 + rarity * 13, 2 + (rarity > 1 ? 1 : 0))
      if (rarity > 1) shake(1 + rarity * 0.8)
    }
  } else {
    sound.thud(3)
    sound.click(0.8)
    burst(spot, { n: 14, colors: [color, '#fff6d8'], speed: 2.2, up: 0.8, life: 22 })
    ring(spot, color, 24, 2)
  }
  const heat = heatOf(now.auction.lots.find((one) => one.key === key)!)
  if (heat > 1 && heat > heatOf(from.auction.lots.find((one) => one.key === key)!)) {
    later(130, () => {
      const middleOf = spotOf(faceOf(key))
      sound.fire()
      sound.clash(Math.min(1, 0.3 + 0.15 * heat))
      shake(1.5 + heat)
      burst(middleOf, { n: 30 + heat * 10, colors: ['#ffd35a', '#ff7a1a', '#fff6d8'], speed: 3, up: 1.4, life: 32, spread: 14 * u })
      shout(heat === 2 ? 'Contested' : heat === 3 ? 'Fought over' : 'War', middleOf, '#ffb040')
    })
  } else if (pouches === 0) {
    const [x, y] = spotOf(seatAt(by))
    sound.allIn()
    shout('All in', [x, y + 3 * u], color)
  }
  if (!level()) return now
  await nap(90)
  return now
}
function passed({ auction, players }: AuctionScene, seat: number) {
  if (auction.stage === 'over') return
  sound.drop()
  sound.tap()
  kick(seatAt(seat), 1.12, 170)
  const left = auction.bidders.flatMap(({ out }, one) => (out ? [] : [one]))
  if (left.length !== 1 || players[left[0]].pouches === 0) return
  const [x, y] = spotOf(seatAt(left[0]))
  sound.toll()
  shout('Last bids', [x, y + 3 * stage.u], colorAt(left[0]))
}

// ---------- How it ended ----------

async function results(from: AuctionScene, to: AuctionScene, set: Set) {
  if (!level()) return
  const { lots, settled: order } = to.auction
  const lotOf = (key: string) => lots.find((lot) => lot.key === key)!
  let open: string[] = []
  let settled: string[] = []
  const show = (showdown: Showdown | null = null) =>
    set({ ...to, settled, showdown, auction: { ...to.auction, lots: lots.map((lot) => (open.includes(lot.key) ? lot : covered(lot, from.auction.lots.find(({ key }) => key === lot.key)))) } })
  show()
  await wait(260)
  const calm = order.filter((key) => heatOf(lotOf(key)) < 2)
  if (calm.length > 0) {
    open = calm
    show()
    await clear(calm.map(lotOf), () => {
      settled = calm
      show()
    }, to)
  }
  for (const key of order.filter((one) => !calm.includes(one))) {
    pace = 1
    open = [...open, key]
    await standoff(lotOf(key), show, to)
    settled = [...settled, key]
    show()
    await wait(60)
  }
  pace = 1
  // Whoever has won a pack opens it at the same time as all the others.
  if (!lots.some(({ ware, end }) => 'pack' in ware && end?.winner === to.you && !to.watching)) await openOthers(to)
}

/** What nobody fought over goes at once: to the only one who bid on it, or away. */
async function clear(lots: SeenLot[], settle: () => void, { you, watching }: AuctionScene) {
  if (lots.some(({ bids }) => bids.length > 0)) {
    sound.coin()
    for (const { key } of lots) parts(`[data-lot="${key}"] .auc-bid > span > *`).forEach((gem) => kick(gem, 1.5, 180))
    await wait(380)
  }
  const box = root()
  const flights = lots.flatMap(({ key, end }) => {
    const face = faceOf(key)
    if (!face || !box) return []
    const at = face.getBoundingClientRect()
    if (!end || end.winner === null) {
      burst(middle(face), { n: 16, colors: ['#5d5666', '#3a2c3a'], speed: 1.6, up: 0.6, life: 24, spread: at.width })
      return []
    }
    const copy = prop('auc-won', box)
    copy.append(face.cloneNode(true))
    copy.style.cssText = `left:${at.left}px;top:${at.top}px;width:${at.width}px`
    return [{ copy, at, winner: end.winner }]
  })
  if (flights.length < lots.length) sound.poof()
  settle()
  if (flights.length === 0) return wait(300)
  sound.whoosh()
  if (flights.some(({ winner }) => winner === you) && !watching) sound.win(1)
  else sound.star(3, 5)
  await Promise.all(flights.map(async ({ copy, at, winner }, i) => {
    const home = seatAt(winner)
    const to = spotOf(home)
    go(copy, [{ transform: 'none' }, { transform: 'translateY(-7%) scale(1.07)', offset: 0.32 }, { transform: `translate(${to[0] - at.left - at.width / 2}px, ${to[1] - at.top - at.height / 2}px) scale(.16)` }], 480, { delay: i * 70, easing: 'steps(18)', fill: 'forwards' })
    await wait(480 + i * 70)
    drop(copy)
    sound.land(0.7)
    kick(home, 1.2, 190)
    ring(to, colorAt(winner), 40, 3)
    burst(to, { n: 18, colors: [colorAt(winner), '#ffd36a'], speed: 2.6, up: 1, life: 28 })
  }))
  await wait(160)
}

/** A lot two or more wanted: it comes to the middle, and whoever bid on it opens their pouches, one player after another. */
async function standoff(lot: SeenLot, show: (showdown: Showdown | null) => void, { you, watching, players }: AuctionScene) {
  const { u } = stage
  const end = lot.end!
  const bidders = biddersOn(lot, players.map((_, seat) => seat))
  const gemsOf = (seat: number) => bidders.find((one) => one.seat === seat)!
  const totalOf = (seat: number) => gemsOf(seat).worths.reduce<number>((sum, worth) => sum + (worth ?? 0), 0)
  const from = faceOf(lot.key)?.getBoundingClientRect()
  const now: Showdown = { lot: lot.key, opened: {}, worths: Object.fromEntries(bidders.map(({ seat, worths }) => [seat, worths.map((worth) => worth ?? 0)])), leads: null, beaten: [], low: [], winner: null }
  const change = (next: Partial<Showdown>) => show(Object.assign(now, next) && { ...now })
  change({})
  const prize = part('.auc-prize')
  const board = part('.auc-standoff')
  const rival = (seat: number) => part(`[data-rival="${seat}"]`)
  const to = prize?.getBoundingClientRect()
  const way = from && to ? `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` : 'scale(.5)'
  sound.whoosh()
  go(board, [{ backgroundColor: '#05030a00' }, { backgroundColor: '#05030ac4' }], 200, { easing: 'steps(5)' })
  go(prize, [{ transform: way }, { transform: 'scale(1.08)', offset: 0.8 }, { transform: 'none' }], 220, { easing: 'steps(9)' })
  parts('.auc-rival').forEach((one, i) => go(one, [{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 170, { delay: 200 + i * 70, fill: 'backwards', easing: 'steps(6)' }))
  await wait(300 + bidders.length * 70)
  sound.land(0.9)

  for (const [i, seat] of end.order.entries()) {
    const isLast = i === end.order.length - 1
    if (isLast) {
      sound.roll(0.5)
      go(rival(seat), Array.from({ length: 13 }, (_, z) => ({ translate: z === 12 ? '0 0' : `${(z % 2 ? 1 : -1) * (0.2 + z * 0.05) * u}px 0` })), 520)
      await wait(560)
    }
    const { gems } = gemsOf(seat)
    for (const [j, gem] of gems.entries()) {
      change({ opened: { ...now.opened, [seat]: j + 1 } })
      const box = rival(seat)
      const coin = box?.querySelectorAll('span > i')[j] ?? null
      const spot = spotOf(coin)
      kick(coin, 1.6, 200)
      if (!gem) {
        sound.poof()
        burst(spot, { n: 12, colors: ['#8a7871', '#3b302e'], speed: 1.8, up: 0.7, life: 26 })
      } else {
        const rarity = rarityOf(gem)
        kick(box?.querySelector('strong') ?? null, 1.25, 140)
        sound.coin()
        sound.pick(1 + j * 2 + i * 2)
        burst(spot, { n: 10 + rarity * 8, colors: [gemLook(gem).color, WHITE], speed: 2 + rarity * 0.5, up: 1, life: 24 })
        if (rarity > 1) ring(spot, gemLook(gem).color, 20 + rarity * 10, 2)
      }
      // From the fourth on each is a little quicker than the one before.
      await wait((isLast ? 330 : 270) * 0.8 ** Math.max(0, j - 2))
    }
    const total = totalOf(seat)
    if (total === 0 || end.how === 'gone') {
      change({ low: [...now.low, seat] })
      sound.drop()
    } else if (now.leads === null) change({ leads: seat })
    else if (totalOf(now.leads) < total) change({ beaten: [...now.beaten, now.leads], leads: seat })
    else if (totalOf(now.leads) > total) change({ beaten: [...now.beaten, seat] })
    await wait(isLast ? 200 : 340)
  }

  const spot = spotOf(prize)
  if (end.winner !== null) {
    const { winner } = end
    const color = colorAt(winner)
    const isYours = winner === you && !watching
    change({ leads: null, winner, beaten: end.order.filter((seat) => seat !== winner) })
    const own = rival(winner)?.querySelector('.portrait') ?? null
    if (isYours) sound.win(2)
    else sound.star(3, 5)
    sound.slam(0.7)
    shake(isYours ? 6 : 3)
    ring(spotOf(own), color, 80, 4)
    burst(spotOf(own), { n: 70, colors: [color, '#ffd36a', '#fff6d8'], speed: 4.4, up: 1.4, life: 40, spread: 8 * u })
    kick(own, 1.35, 320)
    kick(prize, 1.1, 260)
    if (isYours) rain(700, ['#ffd36a', '#f2b632', color])
    await wait(400)
    const home = seatAt(winner)
    const goal = spotOf(home)
    sound.whoosh()
    go(prize, [{ transform: 'none' }, { transform: `translate(${goal[0] - spot[0]}px, ${goal[1] - spot[1]}px) scale(.16)` }], 240, { easing: 'steps(10)', fill: 'forwards' })
    await wait(240)
    sound.land(0.8)
    kick(home, 1.2, 190)
  } else if (end.how === 'tied') {
    sound.clash(1)
    shake(5)
    const best = Math.max(...end.order.map(totalOf))
    for (const seat of end.order) if (totalOf(seat) === best) kick(rival(seat), 1.12, 240)
    shout('Tied', spot, '#ff8a6a')
    await wait(720)
    go(prize, [{ transform: 'none' }, { transform: way }], 240, { easing: 'steps(9)', fill: 'forwards' })
    await wait(240)
  } else {
    sound.lose()
    go(prize, [{ filter: 'none', opacity: 1 }, { filter: 'grayscale(1) brightness(.4)', opacity: 0.2, transform: 'translateY(6%)' }], 320, { easing: 'steps(8)', fill: 'forwards' })
    await wait(560)
  }
  go(board, [{ opacity: 1 }, { opacity: 0 }], 130, { easing: 'steps(4)', fill: 'forwards' })
  await wait(130)
}

/** The packs of everybody else, small, at their seats: those of one player one after another, and all players at the same time. */
export async function openOthers({ auction, you, watching, players }: AuctionScene) {
  const box = root()
  if (!level() || !box) return
  await Promise.all(players.map(async (_, seat) => {
    if (seat === you && !watching) return
    for (const { ware, end } of auction.lots) {
      if (!('pack' in ware) || end?.winner !== seat) continue
      await nap(240)
      await openSmall(box, ware, spotOf(seatAt(seat)), stage.u)
      kick(seatAt(seat), 1.12, 170)
    }
  }))
}

/** The cloth rolls up by itself. Everybody goes back behind it, and the table is there again. */
export async function leave(hasTable: boolean) {
  const box = root()
  if (!level() || !box) return
  sound.whoosh()
  box.classList.add('is-leaving')
  for (const one of parts('.folk')) move(one, [{ translate: '0 7%' }, { translate: '0 110%' }], 240, { fill: 'forwards', easing: 'steps(7)' })
  if (box.classList.contains('in-tent')) move(box, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards', easing: 'steps(5)' })
  else if (hasTable) for (const space of parts('.auc-space')) move(space, [{ opacity: 1 }, { opacity: 0 }], 460, { fill: 'forwards', easing: 'steps(9)' })
  await new Promise((done) => setTimeout(done, lasting(480)))
}
