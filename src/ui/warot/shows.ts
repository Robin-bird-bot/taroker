import type { PlayingCard } from '../../engine/cards'
import { AFTER_TWO } from '../../games/warot/cards'
import type { WarotView } from '../../games/warot/rules'
import type { Shown } from '../../games/warot/state'
import { aimAt, aimedFor, aimOff } from '../feel/arrow'
import { blowUp, heft, inkOf, piecesOf, poof } from '../feel/blasts'
import { burnHand, drawIn, kick, mend, popTop, poseOf, putDown, redSide, ripple, shake, type Pose } from '../feel/moves'
import { burst, ring, WHITE } from '../feel/particles'
import { begin, dress, drop, frames, later, level, mix, move, nap, prop, settle, soft } from '../feel/run'
import { sound } from '../feel/sound'
import { find, middle, stage, type Spot } from '../feel/stage'
import type { Play } from '../table/useShow'
import type { Side, WarotScene } from './tableData'
import { fightText } from './words'

/*
 * What happened in Warot, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

type Set = (scene: WarotScene) => void

const YOURS = '#b98aff'
const THEIRS = '#e8843c'
const SHOWN_COLORS = ['#b98aff', WHITE, '#f2b632']

const laneOf = (side: Side, lane: number) => find(`[data-key="${side}-${lane}"]`)!
const pileOf = (side: Side, kind: 'deck' | 'lost') => find(`[data-pile="${side}-${kind}"]`)
/** The part of a lane that holds the card, which turns over and shakes on its own. */
const cardIn = (lane: HTMLElement) => lane.querySelector<HTMLElement>('.lane-tap')!
/** What the other player's cards come from: the last card in their hand, or their portrait where no hand shows. */
const theirHand = (): Pose => {
  const from = [...(stage.element?.querySelectorAll<HTMLElement>('.rival-card') ?? [])].at(-1) ?? find('.rival-portrait')!
  const pose = poseOf(from)
  return { ...pose, y: Math.max(pose.y, 0) }
}
const inFan = () =>
  [...(stage.element?.querySelectorAll<HTMLElement>('.fan-area:not(.burn) .fan-card') ?? [])].sort((a, b) => Number(a.dataset.place) - Number(b.dataset.place))

type Change = Partial<WarotView['players'][number]>
/** The same scene with one player changed. */
const withPlayer = (scene: WarotScene, seat: number, change: (player: WarotView['players'][number]) => Change): WarotScene => ({
  ...scene,
  players: scene.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})
const withLane = (scene: WarotScene, seat: number, lane: number, card: PlayingCard | null, isThere = card !== null) =>
  withPlayer(scene, seat, ({ lanes }) => ({ lanes: lanes.map((held, i) => (i === lane ? (isThere ? { card, faceUp: held?.faceUp ?? false } : null) : held)) }))
const isEnded = ({ phase }: WarotView) => phase === 'roundEnd' || phase === 'gameOver'

export const playWarot: Play<WarotScene> = async (from, to, set) => {
  const news = to.log.slice(from.log.length).findLast((entry) => entry.type !== 'roundEnd')
  const sideOf = (seat: number): Side => (seat === to.you ? 'you' : 'them')
  let rest: WarotScene | void = undefined

  if (news?.type === 'round') await dealRound(to, set)
  else if (from.phase === 'placing') await placeOpening(from, to, set)
  else if (to.pending?.type === 'tie' && from.pending?.type !== 'tie') {
    set({ ...from, say: '' })
    await clash(from, to, set)
    return
  } else if (news?.type === 'attack') rest = await fightOut(from, to, set)
  else if (news?.type === 'ability') {
    if (news.ability === 'joker') await useJoker(from, to, set, news.seat, news.lane, news.lost!)
    else if (news.ability === 'two') await useTwo(from, to, set, news.seat, news.lane)
  } else if (news?.type === 'draw') await drawOne(from, to, set, news.seat)
  else if (news?.type === 'play') await putCard(from, to, set, sideOf(news.seat), news.lane)
  else if (from.pending?.type === 'look' && from.pending.why === 'ability') await turnBack(from)

  if (isEnded(to) && !isEnded(from)) rest = await endRound(from, to, set)
  settle(stage.element)
  return rest
}

// ---------- Dealing and drawing ----------

async function dealRound(to: WarotScene, set: Set) {
  let scene: WarotScene = { ...to, say: '' }
  to.players.forEach((_, seat) => (scene = withPlayer(scene, seat, (player) => ({ cardsInDeck: player.cardsInDeck + player.cardsInHand }))))
  set(scene)
  const leave = (seat: number) => () => {
    scene = withPlayer(scene, seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
    set(scene)
  }
  const theirs = [...(stage.element?.querySelectorAll<HTMLElement>('.rival-card') ?? [])]
  await Promise.all([
    drawIn(inFan().map((element) => ({ element })), pileOf('you', 'deck'), backOf(), leave(to.you)),
    theirs.length > 0 && drawIn(theirs.map((element) => ({ element, isBack: true })), pileOf('them', 'deck'), backOf(), leave(1 - to.you)),
  ])
}

const backOf = () => find('[data-pile="you-deck"] img')?.getAttribute('src') ?? ''

async function drawOne(from: WarotScene, to: WarotScene, set: Set, seat: number) {
  const isYou = seat === to.you
  // The card is in the hand, and has not left the pile yet.
  set(withPlayer({ ...to, say: '' }, seat, () => ({ cardsInDeck: from.players[seat].cardsInDeck })))
  const leave = () => set({ ...to, say: '' })
  if (isYou) {
    const had = new Set(from.hand.map(({ key }) => key))
    const cards = inFan().filter((element) => !had.has(element.dataset.card!))
    return drawIn(cards.map((element) => ({ element })), pileOf('you', 'deck'), backOf(), leave)
  }
  const card = [...(stage.element?.querySelectorAll<HTMLElement>('.rival-card') ?? [])].at(-1)
  if (card) return drawIn([{ element: card, isBack: true }], pileOf('them', 'deck'), backOf(), leave)
  sound.draw(0)
  await nap(200)
}

// ---------- Putting cards down ----------

/** Opening cards land while you go on placing: nothing waits for them. */
async function placeOpening(from: WarotScene, to: WarotScene, set: Set) {
  for (const [side, seat] of [['you', to.you], ['them', 1 - to.you]] as const) {
    const lane = to.players[seat].lanes.findIndex((held, i) => held && !from.players[seat].lanes[i])
    if (lane < 0) continue
    const pose = side === 'you' ? handPose(from, to) : theirHand()
    set({ ...to, ...(to.phase === 'playing' && { say: '' }) })
    begin(putDown(laneOf(side, lane), pose, side === 'you' ? YOURS : THEIRS))
  }
  if (to.phase !== 'playing') return
  // Both sides are ready: every card knocks on the table once, and the round begins.
  await nap(level() ? 430 : 100)
  for (const lane of [0, 1, 2]) {
    for (const [side, seat] of [['you', to.you], ['them', 1 - to.you]] as const) {
      if (!level() || !to.players[seat].lanes[lane]) continue
      const far = (side === 'you' ? -1.6 : 1.6) * stage.u
      move(laneOf(side, lane), [{ translate: '0 0' }, { translate: `0 ${far}px`, offset: 0.45 }, { translate: '0 0' }], 260, { delay: lane * 70, easing: 'ease-in-out' })
    }
  }
  sound.swing(0.3)
  for (const lane of [0, 1, 2]) {
    await nap(lane ? 70 : 210)
    sound.thud(lane * 2, 0.8)
    shake(0.9)
  }
  ring(tableMiddle(), YOURS, 90, 2)
  await nap(200)
}

/** Where a card was in the fan, before it left. */
function handPose(from: WarotView, to: WarotView): Pose | null {
  const now = new Set(to.hand.map(({ key }) => key))
  const gone = from.hand.find(({ key }) => !now.has(key))
  const element = gone && find(`[data-card="${gone.key}"]`)
  return element ? poseOf(element) : null
}

async function putCard(from: WarotScene, to: WarotScene, set: Set, side: Side, lane: number) {
  const pose = side === 'you' ? handPose(from, to) : theirHand()
  set({ ...to, say: '' })
  await putDown(laneOf(side, lane), pose, side === 'you' ? YOURS : THEIRS)
}

/** Halfway between the two rows. */
function tableMiddle(): Spot {
  const [x, above] = middle(laneOf('them', 1))
  return [x, (above + middle(laneOf('you', 1))[1]) / 2]
}

// ---------- A clash ----------

/** Where a card is while it is off its place: moved, grown, leaning, and tipped toward or away from you. */
interface Lift {
  x: number
  y: number
  grow: number
  lean: number
  tip: number
}
const FLAT: Lift = { x: 0, y: 0, grow: 1, lean: 0, tip: 0 }
const lifts = new WeakMap<Element, Lift>()
/** Moves a card through the air. It stays where it ends until `settle`. */
function fly(element: HTMLElement, path: (k: number) => Partial<Lift>, ms: number, steps?: number) {
  const at = (k: number): Lift => ({ ...FLAT, ...path(k) })
  lifts.set(element, at(1))
  move(
    element,
    frames((k) => {
      const { x, y, grow, lean, tip } = at(k)
      return { transform: `translate(${x}px,${y}px) perspective(${70 * stage.u}px) rotateX(${tip}deg) rotateZ(${lean}deg) scale(${grow})` }
    }, steps),
    ms,
    { fill: 'forwards' },
  )
}
/** Half of a card turning over: closing, or opening again. */
const flip = (lane: HTMLElement, isOpening: boolean) => {
  if (!level()) return
  const [from, to] = isOpening ? ['0 1.06', '1 1'] : ['1 1', '0 1.06']
  move(cardIn(lane), [{ scale: from }, { scale: to }], 130, { easing: 'ease-out', fill: isOpening ? 'none' : 'forwards' })
}
const unflip = (lane: HTMLElement) => {
  for (const animation of cardIn(lane).getAnimations()) if (!(animation instanceof CSSAnimation)) animation.cancel()
}
const toBase = (lane: HTMLElement) => {
  const { x, y, grow, lean } = lifts.get(lane) ?? FLAT
  const far = Math.hypot(x, y) / stage.u
  if (!level() || (!x && !y && grow === 1)) return
  fly(
    lane,
    (k) => {
      const m = soft(k)
      const high = Math.sin(Math.PI * m)
      return { x: mix(x, 0, m), y: mix(y, 0, m) - high * far * 0.12 * stage.u, grow: mix(grow, 1, m) + high * 0.08, lean: mix(lean, 0, m) }
    },
    230,
  )
}

type Look = Extract<WarotView['pending'], { shown: Shown[] }>

/** The arrow, both cards turned up, and the hit. Leaves them locked together. Gives how hard it was, from 0 to 1. */
async function clash(from: WarotScene, to: WarotScene, set: Set): Promise<number> {
  const { fight, shown } = to.pending as Look
  const { seat, lane, target } = fight!
  const isYou = seat === to.you
  const mover = laneOf(isYou ? 'you' : 'them', lane)
  const hit = laneOf(isYou ? 'them' : 'you', target)
  const theirs = isYou ? hit : mover
  const [a, b] = shown

  const wasAimed = isYou && aimedFor() > 120
  if (!wasAimed) aimAt(mover, hit, isYou ? YOURS : '#ff5a4a')
  await nap(!isYou ? 650 : wasAimed ? 60 : window.matchMedia('(hover: none)').matches ? 460 : 150)
  aimOff()
  sound.flick()
  set({ ...from, pending: to.pending, say: '' })
  flip(theirs, true)
  await nap(210)
  return strike(mover, hit, a.card, b.card)
}

/**
 * The attacker draws back, arcs over the table and lands on the other card, which rises to meet it.
 * Light cards hop across quickly. Heavy ones hang high in the air and come down hard.
 */
async function strike(mover: HTMLElement, hit: HTMLElement, a: PlayingCard, b: PlayingCard): Promise<number> {
  const [wa, wb] = [heft(a), heft(b)]
  const force = 0.35 * Math.min(wa, wb) + 0.65 * Math.max(wa, wb)
  if (!level()) {
    sound.clash(force)
    return force
  }
  const { u } = stage
  const high = mover.offsetHeight
  const [ax, ay] = middle(mover)
  const [bx, by] = middle(hit)
  const [dx, dy] = [bx - ax, by - ay]
  const long = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / long, dy / long]
  const ahead = dy < 0 ? 1 : -1
  dress(mover, { 'z-index': '19' })
  dress(hit, { 'z-index': '18' })

  const ms = 230 + 210 * wa
  const windUp = 0.16 + 0.2 * wa
  const back = high * (0.05 + 0.17 * wa)
  const meet = Math.min(long * 0.3, high * (0.12 + 0.2 * wb))
  const [tx, ty] = [dx - ux * (meet + high * 0.3), dy - uy * (meet + high * 0.3)]
  const lift = high * (0.16 + 0.62 * wa)
  const way = Math.abs(ux) < 0.3 ? 1 : Math.sign(dx)
  const side = way * high * (0.12 + 0.3 * wa)
  const lean = way * (5 + 9 * wa)
  /** How far it has drawn back, how far across it is, and how high. */
  const path = (k: number) => {
    if (k < windUp) return { m: soft(k / windUp), g: 0, h: 0 }
    const g = ((k - windUp) / (1 - windUp)) ** (1.15 + 0.75 * wa)
    return { m: 1, g, h: 4 * g * (1 - g) }
  }
  fly(
    mover,
    (k) => {
      const { m, g, h } = path(k)
      return {
        x: mix(-ux * back * m, tx, g) + side * h,
        y: mix(-uy * back * m, ty, g) - lift * h,
        grow: mix(1 + 0.1 * m, 1.1, g) + (0.14 + 0.62 * wa) * h,
        lean: -lean * 0.5 * m * (1 - g) + lean * g,
        tip: ahead * (1 - 2 * g) * h * (14 + 16 * wa),
      }
    },
    ms,
    26,
  )
  const shade = prop('shade', mover.parentElement)
  shade.style.cssText = `left:${mover.offsetLeft}px;top:${mover.offsetTop}px;width:${mover.offsetWidth}px;height:${high}px`
  move(
    shade,
    frames((k) => {
      const { m, g, h } = path(k)
      return { transform: `translate(${mix(-ux * back * m, tx, g)}px,${mix(-uy * back * m, ty, g) + high * (0.05 + 0.12 * h)}px) scale(${1 - 0.16 * h * wa})`, opacity: 0.5 - 0.24 * h }
    }, 26),
    ms,
    { fill: 'forwards' },
  )
  const rise = 130 + 90 * wb
  later(ms - rise, () =>
    fly(
      hit,
      (k) => {
        const crouch = k < 0.35 ? soft(k / 0.35) : 1 - soft((k - 0.35) / 0.65)
        const m = k < 0.35 ? 0 : ((k - 0.35) / 0.65) ** 1.6
        return {
          x: ux * high * 0.05 * crouch - ux * meet * m,
          y: uy * high * 0.05 * crouch - uy * meet * m,
          grow: 1 - 0.07 * crouch + (0.08 + 0.16 * wb) * m,
          lean: -lean * 0.55 * m,
          tip: -ahead * 10 * m,
        }
      },
      rise,
    ),
  )
  later(ms * windUp, () => sound.swing(wa))
  await nap(ms)

  const at: Spot = [ax + dx - ux * (meet + high * 0.42), ay + dy - uy * (meet + high * 0.42)]
  sound.clash(force)
  shake(0.7 + 6 * force)
  ring(at, WHITE, 14 + force * 52, 1 + force * 3)
  const colors = [WHITE, '#f2b632', ...(force > 0.6 ? ['#ff7f32'] : [])]
  burst(at, { n: 8 + force * 70, colors, speed: 2 + force * 3.4, up: 0.6 + force, life: 18 + force * 22, size: 1 + force * 3, spread: high * 0.4 })
  if (force > 0.6) {
    later(90, () => ring(at, '#f2b632', 40 + force * 60, 2))
    if (level() > 1 && stage.element) kick(stage.element, 1 + force * 0.028, 260)
    for (const other of stage.element?.querySelectorAll('.lane') ?? []) {
      if (other !== mover && other !== hit) move(other, [{ translate: '0 0' }, { translate: `0 ${-1.5 * force * u}px`, offset: 0.35 }, { translate: '0 0' }], 240, { easing: 'ease-out' })
    }
  }
  // They stay locked together, straining, longer for heavy cards.
  for (const card of [mover, hit]) {
    const strain = (0.5 + force * 1.5) * u
    const jolts = frames((k) => ({ translate: `${(Math.random() - 0.5) * (1 - k) * strain}px ${(Math.random() - 0.5) * (1 - k) * strain}px` }), 12)
    move(cardIn(card), [...jolts, { translate: '0 0' }], 110 + 130 * force)
  }
  await nap(60 + 100 * force)
  return force
}

/** A fight, from the arrow to the last piece on the pile. Leaves the survivors face down on the table. */
async function fightOut(from: WarotScene, to: WarotScene, set: Set): Promise<WarotScene> {
  const { fight, shown } = to.pending as Look
  const { seat, lane, target } = fight!
  const [attacker, defender] = shown
  // After a tie they are already up, and locked together.
  const force = from.pending?.type === 'tie' ? heft(attacker.card) : (set({ ...from, say: '' }), await clash(from, to, set))
  const places = [
    { ...attacker, element: laneOf(seat === to.you ? 'you' : 'them', lane) },
    { ...defender, element: laneOf(seat === to.you ? 'them' : 'you', target) },
  ]
  let scene: WarotScene = { ...from, pending: to.pending, say: fightText(to) }
  set(scene)
  const dead = places.filter(({ lost }) => lost)
  const standing = places.filter(({ lost }) => !lost)
  // With effects off there is nothing to watch, so there is time to read instead.
  await nap(level() ? 80 + 90 * force : 1400)

  if (dead.length === 1 && level()) {
    // The winner drives through the other card as it breaks.
    const [{ element }] = standing
    const now = lifts.get(element) ?? FLAT
    fly(element, (k) => ({ ...now, grow: now.grow + Math.sin(Math.PI * k) * (0.06 + 0.12 * force) }), 130)
  }
  const wrecks: { seat: number; lane: number; card: PlayingCard; piece: number }[] = []
  for (const [i, { seat, lane, card, element }] of dead.entries()) {
    if (i > 0) await nap(110)
    const at = middle(element)
    const wide = element.offsetWidth
    blowUp(card, at, wide)
    redSide(seat === to.you ? 'low' : 'top', heft(card))
    dress(cardIn(element), { visibility: 'hidden' })
    wrecks.push({ seat, lane, card, piece: piecesOf(card, at, wide) })
  }
  for (const shade of document.querySelectorAll<HTMLElement>('.shade')) move(shade, [{ opacity: 0.4 }, { opacity: 0 }], 160, { fill: 'forwards' }).onfinish = () => drop(shade)
  if (dead.length > 0) await nap(Math.max(...dead.map(({ card }) => 230 + heft(card) * 130)))
  for (const { element } of standing) {
    toBase(element)
    later(215, () => sound.land(0.6))
  }

  await Promise.all([
    nap(240),
    ...wrecks.map(async ({ seat, lane, card, piece }, i) => {
      const side: Side = seat === to.you ? 'you' : 'them'
      await nap(i * 60)
      await mend(piece, pileOf(side, 'lost'), find('.rival-portrait'))
      scene = withPlayer(withLane(scene, seat, lane, null), seat, ({ lost }) => ({ lost: [...lost, card] }))
      scene = { ...scene, pending: { ...(scene.pending as Look), shown: (scene.pending as Look).shown.filter((up) => up.seat !== seat || up.lane !== lane) } }
      set(scene)
      settle(laneOf(side, lane))
      popTop(pileOf(side, 'lost'))
    }),
  ])
  const theirs = standing.find((card) => card.seat !== to.you)
  if (theirs) {
    flip(theirs.element, false)
    await nap(120)
  } else await nap(60)
  const rest: WarotScene = { ...to, pending: null, actions: [], say: '' }
  set(rest)
  if (theirs) {
    unflip(theirs.element)
    flip(theirs.element, true)
  }
  return rest
}

// ---------- Cards that are used ----------

/** The Joker rises to the middle of the table, shakes, and goes off. The other player's cards turn up. */
async function useJoker(from: WarotScene, to: WarotScene, set: Set, seat: number, lane: number, card: PlayingCard) {
  const side: Side = seat === to.you ? 'you' : 'them'
  const other: Side = side === 'you' ? 'them' : 'you'
  let scene: WarotScene = { ...from, say: '' }
  set(scene)
  const element = laneOf(side, lane)
  const wide = element.offsetWidth
  let piece = 0
  if (level()) {
    const [x, y] = middle(element)
    const [cx, cy] = tableMiddle()
    dress(element, { 'z-index': '30' })
    sound.swing(0.5)
    fly(
      element,
      (k) => {
        const m = soft(k)
        return { x: (cx - x) * m, y: (cy - y) * m - Math.sin(Math.PI * k) * 3 * stage.u, grow: 1 + 0.75 * m, lean: Math.sin(k * Math.PI * 2) * 7 * (1 - k), tip: 14 * Math.sin(Math.PI * k) }
      },
      400,
    )
    await nap(400)
    sound.rise()
    const jolt = 1.5 * stage.u
    move(
      cardIn(element),
      frames((k) => ({ translate: `${(Math.random() - 0.5) * k * jolt}px ${(Math.random() - 0.5) * k * jolt}px`, scale: 1 + k * 0.12, filter: `brightness(${1 + k * 0.7})` }), 14),
      330,
      { fill: 'forwards' },
    )
    await nap(330)
    const at = middle(element)
    dress(cardIn(element), { visibility: 'hidden' })
    poof(at, wide)
    piece = piecesOf(card, at, wide * 1.5)
  } else sound.magic()

  await nap(90)
  const { lost } = from.players[seat]
  scene = { ...withPlayer(to, seat, () => ({ lost })), say: '' }
  set(scene)
  settle(element)
  to.players[1 - seat].lanes.forEach((held, i) => held && flip(laneOf(other, i), true))
  await nap(level() ? 330 : 0)
  await mend(piece, pileOf(side, 'lost'), find('.rival-portrait'))
  set({ ...to, say: '' })
  popTop(pileOf(side, 'lost'))
}

/** The cards a Joker showed turn back over. */
async function turnBack(from: WarotScene) {
  if (!level() || from.pending?.type !== 'look') return
  from.players.forEach(({ lanes }, seat) => {
    // Your own stay face up to you.
    if (from.pending!.type === 'look' && !from.pending!.seats.includes(seat) && seat !== from.you) lanes.forEach((held, i) => held && flip(laneOf('them', i), false))
  })
  await nap(130)
}

/** A 2 turns over and over, a different card each time, slower and slower. Theirs only ever shows its back. */
async function useTwo(from: WarotScene, to: WarotScene, set: Set, seat: number, lane: number) {
  const isYou = seat === to.you
  const element = laneOf(isYou ? 'you' : 'them', lane)
  const card = to.players[seat].lanes[lane]?.card ?? null
  let scene: WarotScene = { ...from, say: '' }
  set(scene)
  if (!level()) {
    sound.magic()
    return nap(isYou ? 0 : 300)
  }
  const wide = element.offsetWidth
  dress(element, { 'z-index': '30' })
  sound.swing(0.25)
  fly(element, (k) => ({ y: (isYou ? -3.4 : 3.4) * stage.u * soft(k), grow: 1 + 0.3 * soft(k), tip: 12 * Math.sin(Math.PI * k) }), 230)
  await nap(230)
  const at = middle(element)
  const TURNS = 7
  for (let i = 0; i < TURNS; i++) {
    const ms = 34 + i * i * 2.5
    sound.turn(i)
    move(cardIn(element), [{ scale: '1 1' }, { scale: '0 1' }], ms, { fill: 'forwards', easing: 'ease-in' })
    await nap(ms)
    if (isYou) {
      scene = withLane(scene, seat, lane, i < TURNS - 1 ? AFTER_TWO[Math.floor(Math.random() * AFTER_TWO.length)] : card)
      set(scene)
    }
    move(cardIn(element), [{ scale: '0 1' }, { scale: '1 1' }], ms, { fill: 'forwards', easing: 'ease-out' })
    burst(at, { n: 5, colors: SHOWN_COLORS, speed: 1.6 + i * 0.2, up: 0.7, life: 22, spread: wide })
    await nap(ms)
  }
  sound.magic()
  ring(at, YOURS, 44, 2)
  ring(at, WHITE, 28)
  burst(at, { n: 34, colors: SHOWN_COLORS, speed: 3, up: 1.2, mark: isYou && card && 'suit' in card ? card.suit : null, life: 38, spread: wide * 0.6 })
  move(cardIn(element), [{ filter: 'brightness(2.2)' }, { filter: 'none' }], 300)
  await nap(isYou ? 460 : 200)
  toBase(element)
  await nap(225)
  sound.land(0.8)
  ripple(element, YOURS, 0.6)
}

// ---------- The end of a round ----------

/** Whoever won keeps their cards on the table until the next round. If it is not you, your hand is destroyed. */
async function endRound(from: WarotScene, to: WarotScene, set: Set): Promise<WarotScene> {
  const { you, winner } = to
  let scene: WarotScene = {
    ...to,
    say: '',
    hand: winner === you ? from.hand : [],
    players: to.players.map((player, seat) => {
      const { lanes, cardsInHand, cardsInDeck } = from.players[seat]
      if (seat === winner) return { ...player, lanes, cardsInHand, cardsInDeck }
      return seat === you ? { ...player, lost: player.lost.slice(0, player.lost.length - from.hand.length) } : player
    }),
  }
  if (winner === you || from.hand.length === 0) {
    set(scene)
    return scene
  }
  const hand = inFan().map((element) => ({ element, id: element.dataset.card! }))
  const cards = hand.map(({ element, id }) => {
    const { card } = from.hand.find(({ key }) => key === id)!
    return { id, element, ink: inkOf(card), hasPieces: true }
  })
  const burn = burnHand(cards, () => pileOf('you', 'lost'), (id) => {
    const held = from.hand.find(({ key }) => key === id)
    if (held) scene = withPlayer(scene, you, ({ lost }) => ({ lost: [...lost, held.card] }))
    set(scene)
    popTop(pileOf('you', 'lost'))
  })
  set(scene)
  await burn()
  return { ...to, say: '', players: scene.players.map((player, seat) => (seat === you ? to.players[you] : player)) }
}
