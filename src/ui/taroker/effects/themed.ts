import type { Seat } from '../../../engine/turns'
import { keyOf, type TableCard } from '../../../games/taroker/cards'
import { tarotOf, type HeldTarot, type TableHand, type TarotId } from '../../../games/taroker/state'
import { themeOf } from '../../../games/taroker/themes'
import { aimOff, aimTo } from '../../feel/arrow'
import { backOfCard, burnUp, faceOfCard, go, intoFan, ontoPile, takeOut, turnUp, type Loose } from '../../feel/cards'
import { float, kick, poseOf, shake, topOf } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, drop, level, move, nap, undress } from '../../feel/run'
import { fadeOut } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { middle, stage, type Spot } from '../../feel/stage'
import { sameCards } from '../sight'
import { handKey } from '../spots'
import type { TarokerScene } from '../tableData'
import { themeCard } from '../words'
import { leave, showBacks, toSeat } from './loose'
import { showEach } from './onHand'
import { recount } from './recount'
import type { Picks } from './rituals'
import { stepBy, tap, type Entry } from './strike'
import { center, drawPlace, fanCard, onTable, pile, portrait, seatPlace, tarotFace, withPlayer, type SetScene } from './table'
import { THEME_COLORS, themeShow } from './themeShow'

/*
 * The themed Tarots on the table. Every theme has one big show, and after it `settle` compares how the cards lay with
 * how the rules left them, and moves each one that changed to where it is now. So a card needs nothing of its own here
 * unless it is meant to look special.
 */

/** The hand cards of anyone they hit burn. What other Tarots throw away just goes on the pile. */
const BURNS: TarotId[] = ['fiery-sun', 'hexed-justice', 'plagued-death', 'hexed-fool']
const BIG = { computer: 15, sideways: 10, upright: 12 }

export const isThemed = (tarot: TarotId) => themeOf(tarot) !== null
const colorsOf = (tarot: TarotId) => THEME_COLORS[themeOf(tarot)!]
/** Which of your Tarots it was, when you have the same one twice. */
export const heldOf = ({ tarots }: TarokerScene, to: TarokerScene, tarot: TarotId): HeldTarot => tarots.find((held) => tarotOf(held) === tarot && !to.tarots.includes(held)) ?? tarot

interface Move {
  /** Whose Tarot it is. */
  seat: Seat
  tarot: TarotId
  /** Another player that it was about. */
  at?: Seat
  picks?: Picks['cards']
  /** What a card on the table turned out to be when it came back. */
  real?: TableCard[]
}
/** One card on the table: whose hand it is in, and whether it lies under a Tarot there. */
interface Lying {
  id: string
  card: TableCard
  seat: Seat
  hand: number
  handId: number
  at: number
  isUnder: boolean
}
const lyingIn = ({ players }: TarokerScene): Lying[] =>
  players.flatMap(({ played }, seat) =>
    played.flatMap((each, hand) => {
      const all = (cards: TableCard[], isUnder: boolean) => cards.map((card, at): Lying => ({ id: `${seat} ${isUnder} ${keyOf(card)}`, card, seat, hand, handId: each.id, at, isUnder }))
      return [...all(each.cards.map(({ card }) => card), false), ...all(each.tarots.flatMap(({ cards }) => cards), true)]
    }),
  )
const elementOf = ({ seat, hand, at, isUnder }: Lying) => {
  const place = onTable(handKey(seat, hand))
  return (isUnder ? place?.burned : place?.cards)?.[at] ?? null
}
const placeAt = (element: HTMLElement) => {
  const [x, y] = middle(element)
  return { x, y, wide: element.offsetWidth }
}
const fromPile = (kind: 'draw' | 'discard') => {
  const top = kind === 'discard' ? topOf(pile('discard')) : null
  return top ? { x: top.middle[0], y: top.middle[1], wide: top.wide } : drawPlace()
}

/** Every card that is somewhere else now goes there. Hands keep their old numbers until they are counted. */
export async function settle(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, tarot, at, picks = [], real = [] }: Move): Promise<TarokerScene> {
  const { you } = to
  const isYou = seat === you
  const colors = colorsOf(tarot)
  const isPassed = tarot === 'fiery-wheel' && at !== undefined
  const picked = new Map(picks.map((pick) => [pick.id, pick]))
  /** Takes what you picked off the middle of the table. */
  const take = (key: string): Loose | undefined => {
    const pick = picked.get(key)
    if (!pick) return undefined
    picked.delete(key)
    picks.splice(picks.indexOf(pick), 1)
    return pick.card
  }

  // ---- What is different
  const [old, now] = [lyingIn(from), lyingIn(to)]
  const was = new Map(old.map((each) => [each.id, each]))
  const is = new Map(now.map((each) => [each.id, each]))
  const left = old.filter(({ id }) => !is.has(id))
  const came = now.filter(({ id }) => !was.has(id))
  const moved = now.filter(({ id, handId }) => was.has(id) && was.get(id)!.handId !== handId)
  const same = sameCards(from.hand, to.hand)
  const kept = new Set(same.flatMap(({ before }) => before ?? []))
  const gone = from.hand.filter((card) => !kept.has(card))
  const fresh = same.flatMap(({ before, after }) => (before ? [] : [after]))
  const discarded = new Set(from.discards.map(keyOf))
  const thrown = new Set(to.discards.map(keyOf).filter((key) => !discarded.has(key)))

  // ---- Everything that will move is picked up where it lies
  const loosen = (each: Lying) => {
    const element = elementOf(each)
    return element ? [{ each, loose: takeOut(faceOfCard(each.card), placeAt(element)) }] : []
  }
  const lifted = left.flatMap(loosen)
  const sliding = moved.flatMap((each) => loosen(was.get(each.id)!).map(({ loose }) => ({ each, loose })))
  const held = gone.flatMap((card) => {
    const key = keyOf(card)
    const element = fanCard(key)
    const loose = take(key) ?? (element ? takeOut(faceOfCard(card), poseOf(element)) : undefined)
    return loose ? [{ card, key, loose }] : []
  })
  const arriving = came.map((each) => {
    const key = keyOf(each.card)
    const mine = held.find((other) => other.key === key)
    if (mine) held.splice(held.indexOf(mine), 1)
    const picked = mine?.loose ?? take(key)
    // It comes off a deck, or out of somebody's hand, and only shows what it is on the way.
    return { each, loose: picked ?? takeOut(backOfCard(), isYou ? drawPlace() : seatPlace(seat)), isHidden: !picked }
  })
  const joker = lifted.find(({ each }) => each.seat === you && !each.isUnder)
  const coming = fresh.flatMap((card) => {
    const key = keyOf(card)
    const lying = lifted.find(({ each }) => each.seat === you && keyOf(each.card) === key)
    if (lying) return [{ card, loose: lifted.splice(lifted.indexOf(lying), 1)[0].loose }]
    if (joker && real.some((each) => keyOf(each) === key)) return [{ card, loose: lifted.splice(lifted.indexOf(joker), 1)[0].loose, isTurned: true }]
    const picked = take(key)
    if (picked) return [{ card, loose: picked }]
    if (discarded.has(key)) return [{ card, loose: takeOut(faceOfCard(card), fromPile('discard')) }]
    return isPassed && at === you ? [{ card, loose: takeOut(faceOfCard(card), seatPlace(seat)) }] : []
  })

  // ---- The table as it will be, without those
  const totals = new Map(from.players.flatMap(({ played }, owner) => played.map(({ id, total }) => [`${owner} ${id}`, total] as const)))
  const known = new Set(coming.map(({ card }) => card))
  let scene: TarokerScene = {
    ...from,
    hand: from.hand.filter((card) => !gone.includes(card)),
    players: from.players.map((player, owner) => ({
      ...player,
      played: to.players[owner].played.map((hand): TableHand => ({ ...hand, total: totals.get(`${owner} ${hand.id}`) ?? hand.total })),
    })),
  }
  set(scene)
  const covered: HTMLElement[] = []
  const cover = (each: Lying) => {
    const element = elementOf(each)
    if (element) covered.push(element)
    return element
  }
  const landings = [...sliding.map((one) => ({ ...one, isHidden: false })), ...arriving].map((one) => ({ ...one, goal: cover(one.each) }))
  for (const element of covered) dress(element, { visibility: 'hidden' })

  // ---- And there they go
  const burning = [...lifted.map(({ loose }) => loose), ...(BURNS.includes(tarot) ? held.splice(0).map(({ loose }) => loose) : [])]
  if (burning.length > 0) shake(1.2)
  await Promise.all([
    ...burning.map(async (loose, i) => {
      await nap(i * 60)
      if (loose.at.y > window.innerHeight - 24 * stage.u) await go(loose, [loose.at.x, loose.at.y - 15 * stage.u], { ms: 240 })
      await burnUp(loose, colors, i % 4)
    }),
    ...landings.map(async ({ each, loose, goal, isHidden }, i) => {
      await nap(i * 80)
      if (!goal) return drop(loose.box)
      if (isHidden) {
        const [x, y] = center()
        if (isYou) await go(loose, [x, y], { wide: 11 * stage.u, ms: 280, arc: 4 })
        await turnUp(loose, faceOfCard(each.card))
        await nap(isYou ? 420 : 160)
      }
      sound.whoosh()
      await go(loose, middle(goal), { wide: goal.offsetWidth, ms: 260, arc: 4 })
      sound.thud(i % 4, 0.6)
      undress(goal)
      drop(loose.box)
    }),
    ...held.map(async ({ key, loose }, i) => {
      await nap(i * 70)
      if (isPassed && isYou && !thrown.has(key)) return toSeat(loose, at)
      await ontoPile(loose, pile('discard'), i)
      kick(pile('discard'), 1.07, 120)
    }),
    // What you picked from, and what is not yours to keep.
    ...[...picked.values()].filter(({ id }) => thrown.has(id)).map(async ({ id }, i) => ontoPile(take(id)!, pile('discard'), i)),
    ...(isPassed ? [] : robbed(from, to, seat, colors)),
  ])
  undress(...covered)

  // ---- Cards for you come last
  scene = {
    ...withPlayer(scene, you, () => ({ cardsToDraw: to.players[you].cardsToDraw + fresh.length - coming.length })),
    discards: to.discards,
    hand: same.flatMap(({ before, after }) => before ?? (known.has(after) ? after : [])),
    players: scene.players.map((player, i) => (i === you ? { ...player, cardsToDraw: to.players[you].cardsToDraw + fresh.length - coming.length } : { ...player, cardsInHand: to.players[i].cardsInHand, cardsToDraw: to.players[i].cardsToDraw })),
  }
  if (coming.length > 0 || scene.discards !== from.discards) set(scene)
  for (const { card } of coming) dress(fanCard(keyOf(card)) ?? document.createElement('i'), { visibility: 'hidden' })
  for (const [i, { card, loose, ...rest }] of coming.entries()) {
    if ('isTurned' in rest) {
      await go(loose, [loose.at.x, loose.at.y - 6 * stage.u], { wide: loose.at.wide * 1.3, ms: 200 })
      await turnUp(loose, faceOfCard(card))
      sound.star(4, 8)
      await nap(200)
    }
    const real = fanCard(keyOf(card))
    if (real) undress(real)
    await intoFan(loose, real, i)
  }
  return scene
}
/** Cards are burned out of the hands of the others. Nobody sees which. */
function robbed(from: TarokerScene, to: TarokerScene, by: Seat, colors: string[]): Promise<void>[] {
  return from.players.flatMap(({ cardsInHand }, seat) => {
    const count = cardsInHand - to.players[seat].cardsInHand
    if (seat === by || seat === to.you || count <= 0) return []
    return [showBacks(seat, count).then(async (cards) => void (await Promise.all(cards.map((card, i) => nap(i * 60).then(() => burnUp(card, colors, i))))))]
  })
}

/** Put on a hand that is on the table: it flies there, its theme breaks out over it, and then it does what it does. */
export async function strikeThemed(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, tarot, on }: Entry<'tarot'>, at: number): Promise<TarokerScene> {
  const isYou = seat === to.you
  const owner = on!.seat
  const index = from.players[owner].played.findIndex(({ id }) => id === on!.id)
  const after = to.players[owner].played.find(({ id }) => id === on!.id)
  const theme = themeOf(tarot)!
  const held = heldOf(from, to, tarot)
  const element = isYou ? fanCard(held) : null
  const start = element ? poseOf(element) : seatPlace(seat)
  let scene: TarokerScene = { ...from, log: to.log, note: undefined, tarots: from.tarots.filter((id) => !isYou || id !== held) }
  set(scene)
  const target = onTable(handKey(owner, index))
  if (!target || !level()) {
    sound.tap()
    set(to)
    await nap(250)
    return to
  }
  target.hand.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  for (const animation of target.hand.getAnimations({ subtree: true })) if (animation instanceof CSSTransition) animation.finish()

  const { color } = themeCard(theme)
  aimTo([start.x, start.y], middle(target.row), color)
  await nap(isYou ? 140 : 560)
  const wide = BIG[stage.shape] * stage.u
  const row = target.row.getBoundingClientRect()
  const [x] = middle(target.row)
  const y = Math.max(wide * 0.95, Math.min(window.innerHeight - wide, row.top + row.height / 2))
  const flying = takeOut(tarotFace(tarot), { ...start, lean: isYou ? -16 : 0 }, { x, y, wide })
  sound.flick()
  await go(flying, [x, y], { wide, ms: 340, arc: 6 })
  aimOff()
  themeShow(theme, [x, y], wide)
  await nap(isYou ? 520 : 760)
  const spot: Spot = [row.right, row.top + row.height / 2]
  await go(flying, spot, { wide: (target.cards[0]?.offsetWidth ?? 5 * stage.u) * 0.8485, ms: 200 })
  tap(target.hand, spot, color)

  // It lies there now, and has done nothing yet.
  const mine = after?.tarots.find((each) => each.at === at) ?? { tarot, held, by: seat, at, cards: [] }
  scene = withPlayer(scene, owner, ({ played }) => ({ played: played.map((hand, i) => (i === index ? { ...hand, tarots: [...hand.tarots, { ...mine, cards: [] }] } : hand)) }))
  set(scene)
  drop(flying.box)
  const step = after && stepBy(after, tarot)
  if (step && after.cards.length === target.cards.length) {
    showEach(onTable(handKey(owner, index))!.cards, step.cards)
    if (step.cards.some((points) => points < 0)) sound.sag()
    else sound.pop(4)
    await nap(200)
  }
  return recount(await settle(scene, to, set, { seat, tarot }), to, set)
}

/** Played by itself: in the middle of the table its theme breaks out, and it is gone. */
export async function aloneThemed(card: Loose, from: TarokerScene, to: TarokerScene, set: SetScene, { seat, tarot }: Entry<'tarot'>): Promise<TarokerScene> {
  const theme = themeOf(tarot)!
  const at: Spot = [card.at.x, card.at.y]
  await nap(60)
  themeShow(theme, at, card.at.wide)
  await nap(640)
  begin(leave(card, [themeCard(theme).color, WHITE]))
  await nap(180)
  if (seat !== to.you) return from
  if (tarot === 'celestial-fool' || tarot === 'hexed-fool') return jokers(from, to, set, tarot)
  return tarot === 'celestial-hermit' ? asleep(from, set) : from
}
/** Jokers that a Fool made appear in the middle and go into your hand. */
async function jokers(from: TarokerScene, to: TarokerScene, set: SetScene, tarot: TarotId): Promise<TarokerScene> {
  const held = new Set(from.hand.map(keyOf))
  const isMade = (card: TableCard) => 'joker' in card && !held.has(keyOf(card))
  const isHexed = tarot === 'hexed-fool'
  const made = to.hand.filter(isMade).slice(0, isHexed ? 1 : 2)
  const { u } = stage
  const [cx, cy] = center()
  const wide = 12 * u * (stage.shape === 'computer' ? 1 : 0.75)
  let scene = from
  for (const [i, card] of made.entries()) {
    const x = cx + (i - (made.length - 1) / 2) * wide * 1.15
    const loose = takeOut(isHexed ? faceOfCard(card) : backOfCard(), isHexed ? { x, y: cy, wide: 2 * u } : drawPlace(), { x, y: cy, wide })
    if (isHexed) sound.joker()
    await go(loose, [x, cy], { wide, ms: 260, arc: 3 })
    if (!isHexed) await turnUp(loose, faceOfCard(card))
    if (!isHexed) sound.star(i * 4, 8)
    burst([x, cy], { n: 18, colors: colorsOf(tarot), speed: 2, up: 0.6 })
    await nap(180)
    const now = new Set([...scene.hand, card].map(keyOf))
    scene = { ...scene, hand: to.hand.filter((each) => now.has(keyOf(each))) }
    set(scene)
    await intoFan(loose, fanCard(keyOf(card)), i)
  }
  return scene
}
/** Your hand is laid aside, over the discard pile, and waits. */
async function asleep(from: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const loose = from.hand.flatMap((card) => {
    const element = fanCard(keyOf(card))
    return element ? [takeOut(faceOfCard(card), poseOf(element))] : []
  })
  const scene = { ...from, hand: [] }
  set(scene)
  const { x, y } = fromPile('discard')
  sound.riffle(4)
  await Promise.all(loose.map(async (card, i) => {
    await go(card, [x, y - 6 * stage.u], { wide: 4 * stage.u, ms: 260, delay: i * 25, arc: 3 })
    drop(card.box)
  }))
  return scene
}
/** Celestial Hermit is over: what you did not play is thrown away, and your own hand comes back. */
export async function awake(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const { you } = to
  if (from.players[you].aside === 0 || to.players[you].aside > 0) return from
  const count = from.players[you].aside
  const start = fromPile('discard')
  let scene = await settle(from, { ...to, hand: [], players: from.players }, set, { seat: you, tarot: 'celestial-hermit' })
  const back = to.hand.slice(0, count)
  scene = { ...scene, hand: back }
  set(scene)
  if (!level()) return scene
  sound.riffle(5)
  await Promise.all(back.flatMap((card, i) => {
    const element = fanCard(keyOf(card))
    if (!element) return []
    const [x, y] = middle(element)
    move(element.firstElementChild!, [{ translate: `${start.x - x}px ${start.y - 6 * stage.u - y}px`, scale: 0.4 }, { translate: '0 0', scale: 1 }], 260, { delay: i * 25, fill: 'backwards', easing: 'ease-out' })
    return [nap(260 + i * 25)]
  }))
  return scene
}

/** What came of a question, or what a Tarot did after it was played. */
export async function answerThemed(from: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'chose'>, picks: Picks['cards'], isSaid: boolean): Promise<TarokerScene> {
  const { seat, tarot, rank, suit, isRight, cards, at, own } = entry
  const isYou = seat === to.you
  let scene = from
  // The card that stood for a rank or a suit has done its part.
  const sign = rank ?? suit
  const chosen = sign && picks.find(({ id }) => id === sign)
  if (chosen) {
    picks.splice(picks.indexOf(chosen), 1)
    for (const { card } of picks.splice(0)) begin(fadeOut(card.box, 160))
    await go(chosen.card, center(), { wide: chosen.card.at.wide * 1.3, ms: 200 })
    if (rank) await burnUp(chosen.card, colorsOf(tarot))
    else begin(leave(chosen.card, colorsOf(tarot)))
  }
  if (isRight !== undefined) return guessed(scene, to, set, entry)
  if (tarot === 'hexed-star') await shineOn(scene, to, tarot)
  if (tarot === 'hexed-fool' && cards > 0) {
    themeShow('hexed', center(), 14 * stage.u)
    await nap(420)
  }
  if (tarot === 'celestial-judgement' && cards === 0 && isYou && own) scene = await nothingFits(scene, to, set, own.cards)
  if (!isYou && !isSaid) {
    kick(portrait(seat), 1.08)
    burst(middle(portrait(seat)!), { n: 14, colors: colorsOf(tarot), speed: 2, up: 0.6, life: 24 })
    if (['celestial-justice', 'celestial-magician'].includes(tarot)) for (const [i, card] of (await showBacks(seat, cards)).entries()) begin(burnUp(card, colorsOf(tarot), i))
    await nap(260)
  }
  const isFromDeck = from.pending === null && ['celestial-justice', 'celestial-magician', 'celestial-moon', 'celestial-judgement'].includes(tarot)
  scene = await settle(scene, to, set, { seat, tarot, at, picks, real: own?.cards })
  // The rest goes back face down where it came from.
  if (isFromDeck && picks.length > 0) {
    if (tarot === 'celestial-moon') sound.scales()
    await Promise.all(picks.splice(0).map(async ({ card }, i) => {
      await nap(i * 40)
      begin(turnUp(card, backOfCard()))
      await ontoPile(card, pile('draw'), i, false)
    }))
  }
  return recount(scene, to, set)
}

/** The next card is turned over, and everyone sees whether its suit was guessed. */
async function guessed(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, tarot, isRight, own }: Entry<'chose'>): Promise<TarokerScene> {
  const colors = colorsOf(tarot)
  const isYou = seat === to.you
  if (!isYou || !own) {
    const place = seatPlace(seat)
    if (isRight) sound.win(1)
    else sound.sag()
    float([place.x, place.y], isRight ? 'Right' : 'Wrong', isRight ? 'fx' : 'bad', 0.9)
    kick(portrait(seat), 1.1)
    await nap(520)
    return recount(await settle(from, to, set, { seat, tarot }), to, set)
  }
  const { u } = stage
  const wide = { computer: 13, sideways: 9, upright: 11 }[stage.shape] * u
  const [cx, cy] = center()
  const spotOf = (i: number): Spot => [cx + (i - (own.cards.length - 1) / 2) * wide * 1.15, cy]
  const cards = own.cards.map((card, i) => ({ id: keyOf(card), card: takeOut(backOfCard(), drawPlace(), { x: spotOf(i)[0], y: cy, wide }), isOut: false }))
  for (const [i, { card }] of cards.entries()) {
    sound.draw(i)
    await go(card, spotOf(i), { wide, ms: 280, arc: 3 })
    await turnUp(card, faceOfCard(own.cards[i]))
    if (i > 0) continue
    if (isRight) {
      sound.win(1)
      ring(spotOf(0), colors[0], 40, 3)
      burst(spotOf(0), { n: 34, colors: [...colors, WHITE], speed: 2.6, up: 1 })
    } else {
      sound.sag()
      shake(1)
      burst(spotOf(0), { n: 12, colors: ['#8f5bff'], speed: 2, up: 0.4 })
    }
    await nap(isRight ? 420 : 520)
  }
  return recount(await settle(from, to, set, { seat, tarot, picks: cards }), to, set)
}

/** None of the five belongs anywhere. You see them, and they are gone. */
async function nothingFits(scene: TarokerScene, to: TarokerScene, set: SetScene, cards: TableCard[]): Promise<TarokerScene> {
  const wide = { computer: 13, sideways: 9, upright: 8.5 }[stage.shape] * stage.u
  const [cx, cy] = center()
  const start = drawPlace()
  await Promise.all(cards.map(async (card, i) => {
    const loose = takeOut(backOfCard(), start, { x: cx, y: cy, wide })
    await go(loose, [cx + (i - (cards.length - 1) / 2) * wide * 1.12, cy], { wide, ms: 280, delay: i * 60, arc: 3 })
    await turnUp(loose, faceOfCard(card))
    await nap(300)
    move(loose.box, [{ filter: 'none' }, { filter: 'brightness(.4) saturate(.4)' }], 240, { fill: 'forwards', easing: 'steps(4)' })
    await nap(500)
    await ontoPile(loose, pile('discard'), i)
  }))
  const next = { ...withPlayer(scene, to.you, () => ({ cardsToDraw: to.players[to.you].cardsToDraw })), discards: to.discards }
  set(next)
  return next
}
/** The hand that a Tarot lies on lights up again when it does something later. */
async function shineOn(scene: TarokerScene, to: TarokerScene, tarot: TarotId) {
  const total = (now: TarokerScene, seat: number, id: number) => now.players[seat].played.find((hand) => hand.id === id)?.total
  const all = scene.players.flatMap(({ played }, seat) => played.flatMap(({ id, tarots }, hand) => (tarots.some((each) => each.tarot === tarot) ? [{ seat, hand, id }] : [])))
  const lit = all.find(({ seat, id }) => total(scene, seat, id) !== total(to, seat, id)) ?? all[0]
  const place = lit && onTable(handKey(lit.seat, lit.hand))
  if (!place) return
  themeShow(themeOf(tarot)!, middle(place.row), 9 * stage.u)
  await nap(420)
}
