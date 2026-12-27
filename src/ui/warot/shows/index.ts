import type { PlayingCard } from '../../../engine/cards'
import { ABILITIES } from '../../../games/warot/abilities'
import { AFTER_TWO } from '../../../games/warot/cards'
import type { LogEntry } from '../../../games/warot/log'
import { USES } from '../../../games/warot/uses'
import type { HeldCard, SeenCard } from '../../../games/warot/view'
import { inkOf, piecesOf, poof } from '../../feel/blasts'
import { burnHand, drawIn, float, kick, mend, popTop, poseOf, putDown, ripple, shake, type Pose } from '../../feel/moves'
import { burst, ring, WHITE } from '../../feel/particles'
import { begin, dress, frames, level, move, nap, settle, soft } from '../../feel/run'
import { sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import type { Play } from '../../table/useShow'
import type { Lane, Side, WarotScene } from '../tableData'
import { flip, fly, toBase } from './clash'
import { clash, fight, lashOut, newShields, reap, sendJustice } from './fights'
import { arm, chariot, entrance, lantern, magician, marked, priestess, pullDown, raise, sacrifice, star, tide, tower, world } from './tarots'
import { cardIn, inFan, laneOf, light, LINES, ownedTarot, pileOf, tableMiddle, tell, theirCards, theirHand, type Telling } from './telling'

/*
 * What happened in Warot, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

const SHOWN_COLORS = ['#b98aff', WHITE, '#f2b632']
const isEnded = ({ phase }: WarotScene) => phase === 'roundEnd' || phase === 'gameOver'
/** Cards that are locked together after a tie stay that way until someone has chosen. */
const isLocked = ({ pending }: WarotScene) => pending?.type === 'tie'

export const playWarot: Play<WarotScene> = async (from, to, set) => {
  const t = tell(from, to, set)
  try {
    const rest = await play(t)
    if (!isLocked(to)) settle(stage.element)
    return rest
  } finally {
    t.end()
  }
}

async function play(t: Telling): Promise<WarotScene | void> {
  const { from, to, sideOf } = t
  const news = to.log.slice(from.log.length)
  if (to.phase === 'between') return betweenRounds(t, news)
  if (news.some(({ type }) => type === 'round')) return dealRound(t, news)
  if (from.phase === 'placing') return placeOpening(t, news)

  const { pending } = to
  if (isLocked(to) && !isLocked(from) && pending?.type === 'tie') {
    if (from.pending?.type === 'aim') t.pay(pending.seat, USES.justice!.cost)
    await clash(t, pending.fight, pending.shown)
    return
  }
  if (pending?.type === 'aim' && from.pending?.type !== 'aim') {
    if (pending.tarot === 'justice') return sendJustice(t, pending.seat)
    light(sideOf(pending.seat), pending.tarot)
    return
  }
  if (from.pending?.type === 'look' && from.pending.joker) await turnDown(from)

  let rest: WarotScene | void = undefined
  for (const entry of news) {
    if (entry.type === 'turn' || entry.type === 'roundEnd') break
    if (await perform(t, entry)) rest = pending?.type === 'look' && !pending.joker ? t.outcome() : undefined
  }
  if (rest) t.show(rest)
  else if (news.length > 0) t.show(t.outcome({ pending }))
  if (news.length > 0) {
    newShields(t)
    newCurses(t)
    await lantern(t)
  }
  await startOfTurn(t, news)
  if (isEnded(to) && !isEnded(from)) return endRound(t)
  return rest
}

/** Plays out one thing that happened. True if there was something to see. */
async function perform(t: Telling, entry: LogEntry): Promise<boolean> {
  const { sideOf, to } = t
  switch (entry.type) {
    case 'fight': {
      const [{ seat }] = entry.sides
      if (entry.how === 'lash-out') {
        t.pay(seat, ABILITIES['lash-out'].cost)
        await lashOut(t, entry)
      } else {
        if (entry.how === 'justice' && t.from.pending?.type !== 'tie') t.pay(seat, USES.justice!.cost)
        await fight(t, entry)
      }
      return true
    }
    case 'reaped':
      t.pay(entry.seat, USES.death!.cost)
      await reap(t, entry)
      return true
    case 'ability':
      if (entry.ability === 'joker') await useJoker(t, entry.seat, entry.lane, entry.card)
      else await useTwo(t, entry.seat, entry.lane)
      return true
    case 'armed':
      t.show({ ...to, say: '' })
      await arm(entry.lane)
      return true
    case 'swap':
      t.pay(entry.seat, ABILITIES.necromancer.cost)
      await raise(t, entry)
      if (entry.seat === to.you) await entrance(t, [entry.lane])
      return true
    case 'sacrifice':
      await sacrifice(t, entry)
      return true
    case 'shuffled':
      await chariot(t, entry.seat)
      return true
    case 'draw':
      await draw(t, entry.seat, entry.cards.length)
      return true
    case 'play': {
      const pose = entry.seat === to.you ? handPose(t) : theirHand()
      t.show(t.outcome())
      await putDown(laneOf(sideOf(entry.seat), entry.lane), pose, LINES[sideOf(entry.seat)])
      if (entry.seat === to.you) await entrance(t, [entry.lane])
      return true
    }
    default:
      return false
  }
}

/** What happens as someone's turn begins. */
async function startOfTurn(t: Telling, news: LogEntry[]) {
  const turn = news.findIndex(({ type }) => type === 'turn')
  if (turn < 0) return
  for (const entry of news.slice(turn)) {
    if (entry.type !== 'mana') continue
    t.show(t.outcome())
    await priestess(t, entry.seat, entry.colors[0])
  }
}

// ---------- Between rounds ----------

async function betweenRounds(t: Telling, news: LogEntry[]) {
  const { to, sideOf } = t
  for (const entry of news) {
    const isCard = entry.type === 'tookBack' || (entry.type === 'judged' && entry.card !== null)
    if (!isCard) continue
    // The screen it was picked on is gone, so that the table can be seen. The card is on its way until the show is over.
    const seat = entry.type === 'tookBack' ? entry.seat : 1 - entry.seat
    const [was, is] = [t.scene().players[seat], to.players[seat]]
    const moving = entry.type === 'tookBack' ? { lost: is.lost } : { cardsInDeck: is.cardsInDeck }
    t.show({ ...to, step: null, say: '', players: t.scene().players.map((player, i) => (i === seat ? { ...was, ...moving } : player)) })
    if (entry.type === 'tookBack') await tide(sideOf(entry.seat), entry.card.card)
    else if (entry.type === 'judged') await pullDown(sideOf(entry.seat), entry.card)
    t.player(seat, () => is)
  }
  t.show(to)
  for (const entry of news) {
    if (entry.type !== 'took' || !('tarot' in entry.offer)) continue
    kick(ownedTarot(sideOf(entry.seat), entry.offer.tarot), 1.12, 300)
    sound.settle(entry.seat === to.you ? 3 : 1)
  }
}

// ---------- Dealing and drawing ----------

const backOf = () => find('[data-pile="you-deck"] img')?.getAttribute('src') ?? ''
/** A card in your hand before the Sun or the Moon has shown which one it picked. */
const unmarked = (held: HeldCard): HeldCard => (held.open || held.hidden ? { ...held, open: false, hidden: false, numbers: null } : held)

async function dealRound(t: Telling, news: LogEntry[]) {
  const { to, sideOf } = t
  t.emptyPurses()
  t.show(
    t.outcome({
      hand: to.hand.map(unmarked),
      players: to.players.map((player, seat) => ({ ...player, tower: null, mana: t.outcome().players[seat].mana, cardsInDeck: player.cardsInDeck + player.cardsInHand })),
    }),
  )
  const leave = (seat: number) => () => t.player(seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
  const theirs = theirCards()
  await Promise.all([
    drawIn(inFan().map((element) => ({ element })), pileOf('you', 'deck'), backOf(), leave(to.you)),
    theirs.length > 0 && drawIn(theirs.map((element) => ({ element, isBack: true })), pileOf('them', 'deck'), backOf(), leave(1 - to.you)),
  ])

  // The Tarots that do something as a round begins: the other player's first.
  for (const seat of [1 - to.you, to.you]) {
    const side = sideOf(seat)
    if (to.players[seat].tarots.some(({ id }) => id === 'world')) await world(side)
    const mine = news.filter((entry) => 'seat' in entry && entry.seat === seat)
    for (const entry of mine) if (entry.type === 'tower') await tower(t, seat, entry.lane)
    for (const entry of mine) if (entry.type === 'mana') await magician(t, seat)
    for (const entry of mine) if (entry.type === 'marked') await mark(t, side, entry.tarot)
  }
}

/** The Sun or the Moon marks a card. For the other player only the Tarot lights up. */
async function mark(t: Telling, side: Side, tarot: 'sun' | 'moon') {
  if (side === 'them') {
    light('them', tarot)
    return nap(260)
  }
  const isIt = (held: HeldCard) => (tarot === 'sun' ? held.open : held.hidden)
  const chosen = t.to.hand.find(isIt)
  await marked(tarot, chosen ? find(`[data-card="${CSS.escape(chosen.key)}"]`) : null, () =>
    t.change({ hand: t.scene().hand.map((held) => t.to.hand.find((now) => now.key === held.key && isIt(now)) ?? held) }),
  )
}

async function draw(t: Telling, seat: number, count: number) {
  const { from, to, sideOf } = t
  const side = sideOf(seat)
  if (count > 1) star(side)
  // The cards are in the hand, and have not left the pile yet.
  t.show(t.outcome())
  t.player(seat, () => ({ cardsInDeck: from.players[seat].cardsInDeck }))
  const leave = () => t.player(seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
  if (side === 'you') {
    const had = new Set(from.hand.map(({ key }) => key))
    const cards = inFan().filter((element) => !had.has(element.dataset.card!))
    return drawIn(cards.map((element) => ({ element })), pileOf('you', 'deck'), backOf(), leave)
  }
  const cards = theirCards().slice(from.players[seat].cardsInHand - to.players[seat].cardsInHand)
  if (cards.length > 0) return drawIn(cards.map((element) => ({ element, isBack: true })), pileOf('them', 'deck'), backOf(), leave)
  sound.draw(0)
  await nap(200)
}

// ---------- Putting cards down ----------

/** Opening cards land while you go on placing: nothing waits for them. */
async function placeOpening(t: Telling, news: LogEntry[]) {
  const { from, to } = t
  const both = [['you', to.you], ['them', 1 - to.you]] as const
  for (const [side, seat] of both) {
    const lane = to.players[seat].lanes.findIndex((held, i) => held && !from.players[seat].lanes[i])
    if (lane < 0) continue
    const pose = side === 'you' ? handPose(t) : theirHand()
    t.show(to.phase === 'playing' ? t.outcome() : to)
    begin(putDown(laneOf(side, lane), pose, LINES[side]))
  }
  if (to.phase !== 'playing') return
  // Both sides are ready: every card knocks on the table once, and the round begins.
  await nap(level() ? 430 : 100)
  const lanes = Array.from({ length: Math.max(...to.players.map((player) => player.lanes.length)) }, (_, lane) => lane)
  for (const lane of lanes) {
    for (const [side, seat] of both) {
      if (!level() || !to.players[seat].lanes[lane]) continue
      const far = (side === 'you' ? -1.6 : 1.6) * stage.u
      move(laneOf(side, lane), [{ translate: '0 0' }, { translate: `0 ${far}px`, offset: 0.45 }, { translate: '0 0' }], 260, { delay: lane * 70, easing: 'ease-in-out' })
    }
  }
  sound.swing(0.3)
  for (const lane of lanes) {
    await nap(lane ? 70 : 210)
    sound.thud(lane * 2, 0.8)
    shake(0.9)
  }
  ring(tableMiddle(), LINES.you, 90, 2)
  await nap(200)
  await entrance(t, lanes)
  await startOfTurn(t, news)
}

/** Where a card was in the fan, before it left. */
function handPose({ from, to }: Telling): Pose | null {
  const now = new Set(to.hand.map(({ key }) => key))
  const gone = from.hand.find(({ key }) => !now.has(key))
  const element = gone && find(`[data-card="${CSS.escape(gone.key)}"]`)
  return element ? poseOf(element) : null
}

// ---------- Cards that are used ----------

/** The Joker rises to the middle of the table, shakes, and goes off. The other player's cards turn up. */
async function useJoker(t: Telling, seat: number, lane: Lane, card: PlayingCard) {
  const { from, to } = t
  const side = t.sideOf(seat)
  const other: Side = side === 'you' ? 'them' : 'you'
  t.change({ say: '', actions: [] })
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
  t.show(t.outcome({ pending: to.pending }))
  t.player(seat, () => ({ lost: from.players[seat].lost }))
  settle(element)
  const turned = to.pending?.type === 'look' ? to.pending.shown : []
  for (const up of turned) if (typeof up.lane === 'number' && !(up.seat !== to.you && from.players[up.seat].lanes[up.lane]?.card)) flip(laneOf(other, up.lane), true)
  await nap(level() ? 330 : 0)
  await mend(piece, pileOf(side, 'lost'), find('.rival-portrait'))
  t.show(t.outcome({ pending: to.pending }))
  popTop(pileOf(side, 'lost'))
}

/** The cards a Joker showed turn back over. Your own stay face up to you, and so does one that is open. */
async function turnDown({ pending, players, you }: WarotScene) {
  if (!level() || pending?.type !== 'look') return
  for (const { seat, lane } of pending.shown) if (seat !== you && typeof lane === 'number' && !players[seat].lanes[lane]?.card) flip(laneOf('them', lane), false)
  await nap(130)
}

/** A 2 turns over and over, a different card each time, slower and slower. Theirs only ever shows its back. */
async function useTwo(t: Telling, seat: number, lane: Lane) {
  const { from, to } = t
  const isYou = seat === to.you
  const element = laneOf(isYou ? 'you' : 'them', lane)
  const card = to.players[seat].lanes[lane]?.card ?? null
  t.change({ say: '', actions: [] })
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
  /** On the way it is only a card, without films or numbers. */
  const plain = (face: PlayingCard): SeenCard => ({ ...from.players[seat].lanes[lane]!, card: face, numbers: null, perk: null })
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
  ring(at, LINES.you, 44, 2)
  ring(at, WHITE, 28)
  burst(at, { n: 34, colors: SHOWN_COLORS, speed: 3, up: 1.2, mark: isYou && card && 'suit' in card ? card.suit : null, life: 38, spread: wide * 0.6 })
  move(cardIn(element), [{ filter: 'brightness(2.2)' }, { filter: 'none' }], 300)
  await nap(isYou ? 460 : 200)
  toBase(element)
  await nap(225)
  sound.land(0.8)
  ripple(element, LINES.you, 0.6)
}

/** A card that killed one with a Curse is weaker from now on. */
function newCurses({ from, to, sideOf }: Telling) {
  const isCursed = (held: SeenCard | null) => held?.numbers?.changes.some((change) => change.from.by === 'perk' && change.from.perk.id === 'curse') ?? false
  to.players.forEach(({ lanes }, seat) =>
    lanes.forEach((held, lane) => {
      if (!isCursed(held) || isCursed(from.players[seat].lanes[lane])) return
      const element = laneOf(sideOf(seat), lane)
      sound.sag()
      ring(middle(element), '#e8422c', 34, 2)
      float(middle(element), 'Cursed', 'bad')
    }),
  )
}

// ---------- The end of a round ----------

/** Whoever won keeps their cards on the table until the next round. If it is not you, your hand is destroyed. */
async function endRound(t: Telling): Promise<WarotScene> {
  const { from, to } = t
  const { you, winner } = to
  const scene: WarotScene = {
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
    t.show(scene)
    return scene
  }
  const hand = inFan().map((element) => ({ element, id: element.dataset.card! }))
  const cards = hand.map(({ element, id }) => ({ id, element, ink: inkOf(from.hand.find(({ key }) => key === id)!.card), hasPieces: true }))
  const burn = burnHand(cards, () => pileOf('you', 'lost'), (id) => {
    const held = from.hand.find(({ key }) => key === id)
    if (held) t.bury(you, held.card)
    popTop(pileOf('you', 'lost'))
  })
  t.show(scene)
  await burn()
  return { ...to, say: '', players: t.scene().players.map((player, seat) => (seat === you ? to.players[you] : player)) }
}
