import type { Seat } from '../../../engine/turns'
import { keyOf, type TableCard } from '../../../games/taroker/cards'
import { ritualOf, type RitualId } from '../../../games/taroker/state'
import { backOfCard, burnUp, faceOfCard, go, intoFan, ontoPile, takeOut, turnUp, type Loose } from '../../feel/cards'
import { float, kick, poseOf, shake } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, drop, hold, level, move, nap, undress } from '../../feel/run'
import { fadeOut } from '../../feel/shapes'
import { sound } from '../../feel/sound'
import { find, middle, stage, type Spot } from '../../feel/stage'
import { holds } from '../rituals'
import { rollScore } from '../scoring'
import type { TarokerScene } from '../tableData'
import { rankWord, ritualName, signed } from '../words'
import { land } from './altar'
import { enter } from './entrances'
import { burnOut, drawUp, glowIn, holdsCard, lift } from './hand'
import { flareOf, glowOf, squareOf, squarePlace, takeItem } from './items'
import { night, toSeat } from './loose'
import { playPower } from './powers'
import { recount } from './recount'
import { reveal } from './reveal'
import type { Entry } from './strike'
import { center, fanCard, pile, portrait, seatPlace, takeChoice, withPlayer, without, type SetScene } from './table'

/*
 * What Rituals do once they are in play. Each entry of the log is one small show, which takes the table from `scene`
 * to how things stood right after it, `to`. A Ritual lights up on its square card whenever it does something.
 */

/** What was picked, taken off the table to be played with. Whatever a show leaves here goes back where it came from. */
export interface Picks {
  cards: ReturnType<typeof takeChoice>
  skies: Map<string, HTMLElement>
}
interface Moment {
  scene: TarokerScene
  to: TarokerScene
  set: SetScene
  entry: Entry<'ritual'>
  isYou: boolean
  picks: Picks
}
type Show = (moment: Moment) => Promise<TarokerScene>

const [WHOLE_TURN, SHORT] = [360, 160]
const gone = ({ box }: Loose) => begin(fadeOut(box, SHORT))

/** What you picked from becomes loose, exactly where it lies. The table can then stop showing the choice. */
export function takePicks(): Picks {
  const skies = [...(stage.element?.querySelectorAll<HTMLElement>('.choice-sky') ?? [])].map((sky) => [sky.dataset.choice!, hold(sky.cloneNode(true) as HTMLElement, stage.element)] as const)
  return { cards: takeChoice(), skies: new Map(skies) }
}
/** Puts back what no show has used. */
export async function putBack({ pending }: TarokerScene, { cards, skies }: Picks) {
  for (const sky of skies.values()) drop(sky)
  const back = cards.splice(0)
  const isFromHand = pending?.type === 'pick' && pending.of === 'hand'
  await Promise.all(
    back.map(async ({ id, card }, i) => {
      if (id === 'draw') return ontoPile(card, pile('draw'), i, false)
      if (id === 'discards' || id === 'discard') return ontoPile(card, pile('discard'), i, false)
      if (isFromHand) return intoFan(card, fanCard(id), i)
      gone(card)
    }),
  )
}

/** What was picked for a Ritual, or what happened to it, now shows on its square card. */
const withActive = (scene: TarokerScene, { players }: TarokerScene, seat: Seat, ritual: RitualId) =>
  withPlayer(scene, seat, ({ active }) => ({
    active: active.map((each) => (holds(each, ritual) || players[seat].active.some(({ id, copies }) => id === each.id && copies === ritual) ? (players[seat].active.find(({ id }) => id === each.id) ?? each) : each)),
  }))

// ---------- What was picked ----------

const NIGHTMARES = 237
const RANDOM = [241, 242]
const BURNS: Partial<Record<RitualId, string[]>> = { [NIGHTMARES]: ['#c04aff', '#4a1a8a', WHITE] }

/** Ranks or suits: the cards that stood for them spin to the square card, and cards that are out of the round burn. */
const marked: Show = async ({ scene: from, to, set, entry, isYou, picks }) => {
  const { seat, ritual, ranks = [], suits = [] } = entry
  let scene = from
  const goal = squarePlace(scene, seat, ritual)
  const color = glowOf(ritual)
  const { u } = stage
  const picked = new Set<string>([...ranks, ...suits])
  if (isYou && RANDOM.includes(ritualOf(ritual))) {
    // Chance picks the rank, so it is shown to you large.
    const [x, y] = center()
    const wide = { computer: 13, sideways: 9, upright: 11 }[stage.shape] * u
    const card = takeOut(faceOfCard({ suit: 'swords', rank: ranks[0] }), { x, y, wide })
    sound.crownlet(3)
    ring([x, y], color, 44, 3)
    move(card.box, [{ scale: 0.2, rotate: '-30deg' }, { scale: 1.1, rotate: '4deg', offset: 0.7 }, { scale: 1, rotate: '0deg' }], 300)
    await nap(760)
    if (goal) await go(card, [goal.x, goal.y], { wide: 2 * u, ms: 280, arc: 3 })
    drop(card.box)
  } else if (picks.cards.length > 0) {
    for (const { id, card } of picks.cards.splice(0)) {
      if (picked.has(id) && goal) begin(go(card, [goal.x, goal.y], { wide: 2 * u, ms: 300, arc: 3, spin: WHOLE_TURN }).then(() => drop(card.box)))
      else gone(card)
    }
    await nap(310)
  }
  scene = withActive(scene, to, seat, ritual)
  set(scene)
  flareOf(scene, seat, ritual)
  if (!isYou) {
    const square = squareOf(scene, seat, ritual) ?? portrait(seat)
    const text = ranks.length > 0 ? ranks.map((rank) => rankWord(rank, 2)).join(', ') : ''
    if (square && text) float(middle(square), text, 'fx', 0.8)
    await nap(420)
  }
  if (ritualOf(ritual) === NIGHTMARES) {
    sound.omen()
    shake(2)
    ring(center(), color, 90, 3)
    await nap(200)
  }
  const lost = without(scene.hand, to.hand)
  if (lost.length > 0) scene = await burnOut(scene, lost, BURNS[ritual] ?? [color, '#ff7f32', WHITE], set)
  return drawUp(scene, to, set)
}

/** The bottle flies out of the other player's square card, is held up, and goes into yours. */
const morph: Show = async ({ scene: from, to, set, entry }) => {
  const { seat, ritual, with: potion, at } = entry
  const scene = withActive(from, to, seat, ritual)
  flareOf(from, seat, ritual)
  if (potion && at !== undefined) {
    const start = squarePlace(from, at, potion) ?? seatPlace(at)
    const goal = squarePlace(from, seat, ritual)
    const [x, y] = center()
    const wide = { computer: 12, sideways: 8, upright: 10 }[stage.shape] * stage.u
    const bottle = takeItem(potion, start, { x, y, wide }, true)
    await go(bottle, [x, y], { wide, ms: 360, arc: 5 })
    sound.gulp(1)
    await nap(260)
    if (goal) await go(bottle, [goal.x, goal.y], { wide: goal.wide, ms: 300 })
    drop(bottle.box)
  }
  set(scene)
  flareOf(scene, seat, ritual)
  await nap(160)
  return scene
}

/** One of their Tarots is copied into your hand. Nobody else sees which one. */
const secret: Show = async ({ scene: from, to, set, entry, isYou, picks }) => {
  const { seat, ritual, at, own } = entry
  flareOf(from, seat, ritual)
  const scene = { ...withPlayer(from, seat, ({ tarotsInHand }) => ({ tarotsInHand: tarotsInHand + 1 })), tarots: to.tarots }
  const cards = picks.cards.splice(0)
  if (!isYou || cards.length === 0) {
    if (at !== undefined && portrait(at)) {
      const { x, y } = seatPlace(seat)
      sound.magic()
      ring(middle(portrait(at)!), glowOf(ritual), 34, 3)
      await nap(260)
      float([x, y], '+1 Tarot', 'fx', 0.7)
    }
    set(scene)
    await nap(300)
    if (isYou) await glowIn(to.tarots.slice(-1))
    return scene
  }
  const mine = cards.find(({ id }) => id === own?.tarot)
  for (const each of cards) if (each !== mine) begin(at === undefined ? fadeOut(each.card.box, SHORT) : toSeat(each.card, at))
  sound.magic()
  if (mine) burst([mine.card.at.x, mine.card.at.y], { n: 26, colors: [glowOf(ritual), WHITE], speed: 2.4, up: 1, life: 30, spread: mine.card.at.wide })
  await nap(220)
  set(scene)
  if (mine) await intoFan(mine.card, fanCard(to.tarots.at(-1)!))
  return scene
}

/** Cards you picked out of your hand go on the discard pile, and the rest go back. New ones come for Relic of Foresight. */
const throwSome: Show = async ({ scene: from, to, set, entry, isYou, picks }) => {
  const { seat, ritual, cards = 0 } = entry
  flareOf(from, seat, ritual)
  if (!isYou) {
    for (let i = 0; i < Math.min(5, cards); i++) {
      sound.settle(i)
      await nap(70)
    }
    await nap(200)
    return from
  }
  const thrown = to.discards.slice(from.discards.length)
  const loose = picks.cards.splice(0)
  let scene: TarokerScene = { ...from, hand: without(from.hand, thrown) }
  set(scene)
  let n = 0
  await Promise.all(
    loose.map(async ({ id, card }, i) => {
      if (!thrown.some((each) => keyOf(each) === id)) return intoFan(card, fanCard(id), i)
      const turn = n++
      await nap(turn * 95)
      await ontoPile(card, pile('discard'), turn)
      kick(pile('discard'), 1.07, 120)
    }),
  )
  scene = { ...scene, discards: to.discards }
  set(scene)
  return drawUp(scene, to, set)
}

/** The eight cards turn over again and go back on the pile. */
const putInOrder: Show = async ({ scene, entry, isYou, picks }) => {
  if (!isYou) {
    flareOf(scene, entry.seat, entry.ritual)
    sound.riffle(3)
    await nap(420)
    return scene
  }
  sound.scales()
  await Promise.all(
    picks.cards.splice(0).map(async ({ card }, i) => {
      await nap(i * 40)
      begin(turnUp(card, backOfCard()))
      await ontoPile(card, pile('draw'), i, false)
    }),
  )
  flareOf(scene, entry.seat, entry.ritual)
  return scene
}

/** The cards you keep light up before they go back into your hand. */
const keepSome: Show = async ({ scene, entry, isYou, picks }) => {
  flareOf(scene, entry.seat, entry.ritual)
  if (isYou && entry.cards) sound.magic()
  await Promise.all(
    picks.cards.splice(0).map(async ({ id, card, isOut: isKept }, i) => {
      if (isKept) {
        const at: Spot = [card.at.x, card.at.y]
        burst(at, { n: 14, colors: ['#ff4a8a', '#4ad8ff', WHITE], speed: 2, up: 0.6, life: 26 })
        ring(at, '#ff4a8a', 24)
      }
      await intoFan(card, fanCard(id), i)
    }),
  )
  await nap(200)
  return scene
}

/** The Constellation you chose goes up to its place and is revealed, for everyone. */
const newSky: Show = async ({ scene: from, to, set, entry, picks }) => {
  const { constellation, seat, ritual } = entry
  flareOf(from, seat, ritual)
  const goal = find('.legend')
  const flying: Promise<void>[] = []
  for (const [id, sky] of picks.skies) {
    if (id !== constellation || !goal) begin(fadeOut(sky, SHORT))
    else {
      const [x, y] = middle(sky)
      const [toX, toY] = middle(goal)
      sound.star(7, 8)
      move(sky, [{ transform: 'none' }, { transform: `translate(${toX - x}px,${toY - y}px) scale(.2)` }], 300, { easing: 'ease-in', fill: 'forwards' })
      flying.push(nap(300).then(() => drop(sky)))
    }
  }
  picks.skies.clear()
  await Promise.all(flying)
  let scene: TarokerScene = from
  await reveal(constellation!, () => {
    const { handSize, handsPerRound, discardsPerRound } = to
    scene = { ...scene, constellation: constellation!, handSize, handsPerRound, discardsPerRound, players: scene.players.map((player, i) => ({ ...player, handsLeft: to.players[i].handsLeft })) }
    set(scene)
  }, to.roll)
  const fresh = to.tarots.filter((id) => !scene.tarots.includes(id))
  if (fresh.length > 0) {
    scene = { ...scene, tarots: to.tarots }
    set(scene)
    await glowIn(fresh)
  }
  return drawUp(await recount(scene, to, set), to, set)
}

const CHOSE: Record<number, Show> = {
  57: marked, 58: marked, 79: marked, 80: marked, 217: marked, 235: marked, 237: marked, 241: marked, 242: marked,
  61: throwSome, 67: throwSome, 62: putInOrder, 69: newSky, 81: morph, 83: secret, 243: keepSome,
}

// ---------- What it gave ----------

const CRUMBS = [WHITE, '#8fbf2a', '#ff4a4a']
/** The book lands on each low card and swallows it. */
async function eat(scene: TarokerScene, cards: TableCard[], ritual: RitualId, set: SetScene): Promise<TarokerScene> {
  let book: Loose | null = null
  const eaten: HTMLElement[] = []
  for (const [i, card] of cards.entries()) {
    const element = fanCard(keyOf(card))
    if (!element) continue
    const pose = poseOf(element)
    const wide = pose.wide * 1.15
    const spot: Spot = [pose.x, Math.min(pose.y - pose.wide * 0.25, window.innerHeight - wide * 0.55)]
    const lean = i % 2 ? 16 : -16
    book ??= takeItem(ritual, { x: spot[0], y: spot[1] - 14 * stage.u, wide }, { x: spot[0], y: spot[1], wide })
    book.at.lean = lean
    await go(book, spot, { ms: 210, arc: 10 })
    sound.crack(1)
    sound.gulp(i % 3)
    shake(1)
    move(book.box, [{ scale: '1.25 .8' }, { scale: '.9 1.15', offset: 0.5 }, { scale: '1 1' }], 170)
    burst([spot[0], pose.y], { n: 20, colors: CRUMBS, speed: 2.4, up: 1.2, life: 26, size: 3, spread: pose.wide * 0.6 })
    dress(element, { visibility: 'hidden' })
    eaten.push(element)
    await nap(110)
  }
  if (book) gone(book)
  undress(...eaten)
  const next = { ...scene, hand: without(scene.hand, cards) }
  set(next)
  return next
}

/** A card of the chosen rank steps out of a ring of light and goes into your hand. */
async function throughPortal(scene: TarokerScene, cards: TableCard[], ritual: RitualId, set: SetScene): Promise<TarokerScene> {
  const [x, y] = center()
  const color = glowOf(ritual)
  const wide = { computer: 12, sideways: 8, upright: 10 }[stage.shape] * stage.u
  let next = scene
  for (const card of cards) {
    ring([x, y], color, 40, 3)
    burst([x, y], { n: 30, colors: [color, '#4ad8ff'], speed: 2.4, up: 0.6, life: 30 })
    sound.magic()
    const loose = takeOut(faceOfCard(card), { x, y, wide: 2 * stage.u, lean: -200 }, { x, y, wide })
    await go(loose, [x, y], { wide, ms: 360 })
    next = withPlayer({ ...next, hand: [...next.hand, card] }, next.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
    set(next)
    await intoFan(loose, fanCard(keyOf(card)))
  }
  return next
}

/** The card you took off your discard pile goes into your hand. */
async function fromDiscards(scene: TarokerScene, cards: TableCard[], picks: Picks, set: SetScene): Promise<TarokerScene> {
  const next = { ...scene, hand: [...scene.hand, ...cards], discards: scene.discards.slice(0, -cards.length) }
  const loose = picks.cards.splice(0)
  set(next)
  await Promise.all(loose.map(({ id, card }) => (id === 'discards' ? intoFan(card, fanCard(keyOf(cards[0]))) : ontoPile(card, pile('draw'), 0, false))))
  return next
}

const TOME_OF_MONSTERS = 244
const gave: Show = async ({ scene: from, to, set, entry, isYou, picks }) => {
  const { seat, ritual, points = 0, tarots = 0, cards = 0, own } = entry
  let scene = from
  // What was drawn before this comes into your hand first.
  if (isYou && own?.cards && ritualOf(ritual) !== 60) scene = await drawUp(scene, { ...to, hand: handBefore(to, entry) }, set)
  if (isYou && ritualOf(ritual) === 60 && own?.cards) {
    flareOf(scene, seat, ritual)
    return fromDiscards(scene, own.cards, picks, set)
  }
  flareOf(scene, seat, ritual)
  if (isYou && ritualOf(ritual) === TOME_OF_MONSTERS && own?.cards) scene = await eat(scene, own.cards, ritual, set)
  else await nap(160)

  if (points) {
    const square = squareOf(scene, seat, ritual) ?? portrait(seat)
    if (square) {
      const { left, width, top, bottom } = square.getBoundingClientRect()
      // Those at the top of the screen have no room above them.
      float([left + width / 2, isYou ? top : bottom + 3 * stage.u], signed(points), points > 0 ? 'fx' : 'bad', isYou ? 1.1 : 0.8)
    }
    const { score, gains } = scene.players[seat]
    await rollScore(seat, score, score + points, isYou)
    const others = gains.filter((each) => each.ritual !== ritual)
    const before = gains.find((each) => each.ritual === ritual)?.points ?? 0
    scene = withPlayer(scene, seat, () => ({ score: score + points, gains: [...others, { ritual, points: before + points }] }))
    set(scene)
  }
  if (tarots) {
    await nap(60)
    scene = withPlayer(scene, seat, ({ tarotsInHand }) => ({ tarotsInHand: tarotsInHand + tarots }))
    if (isYou) {
      const fresh = to.tarots.filter((id) => !scene.tarots.includes(id)).slice(-tarots)
      scene = { ...scene, tarots: [...scene.tarots, ...fresh] }
      set(scene)
      await glowIn(fresh)
    } else {
      const { x, y } = seatPlace(seat)
      set(scene)
      sound.glow()
      float([x, y], `+${tarots} Tarot${tarots > 1 ? 's' : ''}`, 'fx', 0.7)
      kick(portrait(seat), 1.08)
      await nap(200)
    }
  }
  if (!isYou) {
    if (cards && !points) float([seatPlace(seat).x, seatPlace(seat).y], `+${cards}`, 'fx', 0.8)
    await nap(160)
    return scene
  }
  // Tome of Portals
  if (ritualOf(ritual) === 235 && own?.cards) return throughPortal(scene, own.cards, ritual, set)
  // Sigil of Royalstart throws the whole hand away.
  if (ritualOf(ritual) === 52) {
    const thrown = lift(scene.hand)
    scene = { ...scene, hand: [] }
    set(scene)
    await Promise.all(thrown.map(async ({ loose }, i) => {
      await nap(i * 60)
      await ontoPile(loose, pile('discard'), i)
    }))
    scene = { ...scene, discards: [...scene.discards, ...thrown.map(({ card }) => card)] }
    set(scene)
  }
  // Sigil of Rituals
  if (ritualOf(ritual) === 50) {
    scene = { ...scene, rituals: to.rituals }
    set(scene)
    sound.draw(3)
    kick(find('.rituals-button'), 1.2, 240)
    await nap(260)
  }
  return cards ? drawUp(scene, to, set) : scene
}
/** Your hand right before Tome of Monsters ate or Tome of Portals gave: what a drawn card was is seen before it goes. */
function handBefore(to: TarokerScene, { ritual, own }: Entry<'ritual'>): TableCard[] {
  const cards = own?.cards ?? []
  if (ritualOf(ritual) === TOME_OF_MONSTERS) return [...to.hand.slice(0, Math.max(0, to.hand.length - cards.length)), ...cards]
  return to.hand.filter((card) => !holdsCard(cards, card))
}

// ---------- Coming into play away from the altar ----------

/** It enters in the middle over the dark: what Tome of Rituals turned into, or what a Shovel or a Map found later. */
async function solo({ scene: from, to, set, entry }: Moment): Promise<TarokerScene> {
  const { seat, ritual, via, with: attached, wrapped } = entry
  const dark = night()
  const [x, y] = center()
  const wide = { computer: 13, sideways: 9, upright: 11 }[stage.shape] * stage.u
  const item = takeItem(ritual, { x, y, wide }, undefined, true)
  sound.draw(2)
  move(item.box, [{ scale: 0.2, opacity: 0 }, { scale: 1.12, opacity: 1, offset: 0.7 }, { scale: 1, opacity: 1 }], 280)
  await nap(480)
  const { style } = item.box
  await enter({ id: ritual, via, with: attached, wrapped }, [x, y], wide, { hide: () => (style.visibility = 'hidden'), show: () => (style.visibility = '') })
  dark.light()
  const now = to.players[seat].active
  const mine = now.find(({ id }) => id === ritual)
  const scene = withPlayer(from, seat, ({ active }) => {
    const there = active.filter(({ id }) => id !== ritual && now.some((each) => each.id === id))
    // It takes the very place of what it came out of.
    const at = Math.max(0, active.findIndex(({ id }) => id === via))
    if (!mine) return { active: there }
    return { active: via && ritualOf(via) === 236 ? [...there.slice(0, at), { id: ritual }, ...there.slice(at)] : [...there, { id: ritual }] }
  })
  set(scene)
  item.box.querySelector('.ritual-glow')?.remove()
  if (mine) await land(item, scene, seat, ritual)
  else await burnUp(item, [glowOf(ritual), WHITE])
  return scene
}

/** A Sigil in play is thrown away for good. */
async function thrownAway({ scene: from, to, set, entry }: Moment): Promise<TarokerScene> {
  const { seat, ritual } = entry
  const place = squarePlace(from, seat, ritual)
  const item = place && takeItem(ritual, place)
  const scene = withPlayer(from, seat, ({ active }) => ({ active: active.filter(({ id }) => to.players[seat].active.some((each) => each.id === id)) }))
  set(scene)
  if (item) await burnUp(item, [glowOf(ritual), '#ff7f32', WHITE])
  return scene
}

/** Relic of Chance breaks open. What cannot be played goes to the hand, and what can comes into play after this. */
async function opened({ scene: from, to, set, entry, isYou }: Moment): Promise<TarokerScene> {
  const { seat, ritual } = entry
  const place = squarePlace(from, seat, ritual)
  const crate = place && takeItem(ritual, place)
  let scene = withPlayer(from, seat, ({ active }) => ({ active: active.filter(({ id }) => id !== ritual) }))
  set(scene)
  if (crate) {
    if (isYou) {
      const [x, y] = center()
      sound.whoosh()
      await go(crate, [x, y], { wide: { computer: 13, sideways: 9, upright: 11 }[stage.shape] * stage.u, ms: 280, arc: 4 })
      await nap(160)
    }
    await burnUp(crate, ['#e8d48a', '#7a8a2a', WHITE])
  }
  if (!isYou) return scene
  for (const id of to.rituals.filter((each) => !from.rituals.includes(each))) {
    scene = { ...scene, rituals: [...scene.rituals, id] }
    set(scene)
    sound.drop()
    float(center(), ritualName(id), 'fx')
    kick(find('.rituals-button'), 1.2, 240)
    await nap(500)
  }
  return scene
}

/** It had nothing to do, so it goes back to its player's hand. */
async function backToHand({ scene: from, to, set, entry, isYou }: Moment): Promise<TarokerScene> {
  const { seat, ritual } = entry
  const place = squarePlace(from, seat, ritual)
  const item = place && takeItem(ritual, place)
  const scene: TarokerScene = { ...withPlayer(from, seat, ({ active }) => ({ active: active.filter((each) => !holds(each, ritual)) })), ...(isYou && { rituals: to.rituals }) }
  set(scene)
  sound.drop()
  const button = isYou ? find('.rituals-button') : null
  const goal = button ? middle(button) : ([seatPlace(seat).x, seatPlace(seat).y] satisfies Spot)
  if (item) {
    await go(item, goal, { wide: 2 * stage.u, ms: 380, arc: 6 })
    gone(item)
  }
  if (button) kick(button, 1.2, 240)
  float(goal, 'Taken back', 'fx', 0.7)
  await nap(300)
  return scene
}

/** One thing a Ritual did, or one thing somebody did with one. */
export async function playRitual(scene: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'ritual'>, picks: Picks): Promise<TarokerScene> {
  const isYou = entry.seat === to.you
  const now: TarokerScene = { ...scene, log: to.log, note: undefined }
  set(now)
  const moment: Moment = { scene: now, to, set, entry, isYou, picks }
  if (entry.did === 'power') return playPower(moment)
  if (!level()) {
    // With effects off everything is there at once.
    sound.tap()
    const { hand, tarots, discards, rituals, constellation, handSize, handsPerRound, discardsPerRound, players } = to
    const next: TarokerScene = { ...now, hand, tarots, discards, rituals, constellation, handSize, handsPerRound, discardsPerRound, players }
    set(next)
    await nap(isYou ? 120 : 300)
    return next
  }
  if (entry.did === 'gave') return gave(moment)
  if (entry.did === 'chose') return (CHOSE[entry.ritual] ?? keepSome)(moment)
  if (entry.did === 'away') return thrownAway(moment)
  if (entry.did === 'opened') return opened(moment)
  return entry.did === 'back' ? backToHand(moment) : solo(moment)
}
