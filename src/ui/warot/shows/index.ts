import type { PlayingCard } from '../../../engine/cards'
import { ABILITIES } from '../../../games/warot/abilities'
import { logFor, type LogEntry } from '../../../games/warot/log'
import type { From, PerkId } from '../../../games/warot/state'
import { costOf } from '../../../games/warot/tasks'
import { USES } from '../../../games/warot/uses'
import type { HeldCard, SeenCard } from '../../../games/warot/view'
import { inkOf, piecesOf, poof } from '../../feel/blasts'
import { leanIn } from '../../feel/emblem'
import { burnHand, drawIn, float, kick, mend, popTop, putDown, shake } from '../../feel/moves'
import { ring } from '../../feel/particles'
import { begin, dress, frames, level, move, nap, settle, soft } from '../../feel/run'
import { inSecret, secret, sound } from '../../feel/sound'
import { find, middle, stage } from '../../feel/stage'
import { musicOfAuction } from '../../feel/music'
import { COLORS, personAt } from '../../table/people'
import type { Play } from '../../table/useShow'
import type { Lane, Side, WarotScene } from '../tableData'
import { flip, fly } from './clash'
import { blast, controlled, cutDown, fight, goOff, isLocked, lashOut, meet, reap, sendJustice, shieldUp, throwBolt } from './fights'
import { whoBegins } from './coin'
import { loot } from './loot'
import { cast, crack, smoke, thaw } from './spells'
import { closeBooks } from '../spells/cast'
import { backToTwos, perk, spin, turnReal } from './perks'
import { arm, chariot, entrance, lantern, magician, marked, priestess, pullDown, raise, sacrifice, star, tide, tower, world } from './tarots'
import { smokeSwap, sniff, weather } from './battlefields'
import { avenge, bannersFall, handGoes, litRanks, morphed, planPulse, turnItems } from './warItems'
import { cardIn, handPose, inFan, isEnded, laneOf, light, sideColor, ownedTarot, pileOf, portraitOf, tableMiddle, tell, theirCards, theirHand, unmarked, type Telling } from './telling'

/*
 * What happened in Warot, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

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
  if (from.phase === 'arming') return to.phase === 'arming' ? undefined : afterArming(t, news)
  if (from.phase === 'placing') return placeOpening(t, news)

  const { pending } = to
  // Locked together already, and there is one more thing to ask.
  if (isLocked(from) && isLocked(to)) return { ...to, handSpot: from.handSpot }
  if (pending?.type === 'aim' && from.pending?.type !== 'aim') {
    if (pending.tarot === 'justice') return sendJustice(t, pending.seat)
    light(sideOf(pending.seat), pending.tarot)
    return
  }
  if (from.pending?.type === 'look' && from.pending.why !== 'fight') await turnDown(from)

  const turn = news.findIndex(({ type }) => type === 'turn' || type === 'roundEnd')
  const [now, next] = turn < 0 ? [news, []] : [news.slice(0, turn), news.slice(turn)]
  /** Two cards are up because of a fight. Once it is over they are not shown again. */
  const isFight = pending?.type === 'look' && pending.why === 'fight'
  const isWaiting = isFight || isLocked(to)
  let rest: WarotScene | void = undefined
  for (const entry of now) {
    if ((await perform(t, entry)) && isFight) rest = t.outcome()
    avenge(t, entry)
  }
  if (rest) t.show(rest)
  else if (news.length > 0) t.show(t.outcome({ pending: isWaiting ? null : pending }))
  if (news.length > 0) {
    for (const { seat, lane } of t.risen()) shieldUp(t, seat, lane)
    newCurses(t)
    thaw(t)
    await lantern(t)
  }
  if (await startOfTurn(t, next)) rest = t.outcome()
  if ((await spot(t)) && rest) rest = t.outcome()
  if (isLocked(to)) return lockUp(t)
  if (isEnded(to) && !isEnded(from)) return endRound(t)
  return rest
}

/** Your Hunter or Doomsayer has found a card of theirs: it turns over, for nobody but you. True if there was one. */
async function spot(t: Telling): Promise<boolean> {
  const spots = t.spot()
  if (spots.length === 0) return false
  await inSecret(async () => {
    sound.flick()
    for (const { seat, lane } of spots) flip(laneOf(t.sideOf(seat), lane), true)
    await nap(level() ? 330 : 0)
  })
  return true
}

/** Something is about to kill a card, but someone has to choose first: about a tie, or whether a Lamb dies instead. */
async function lockUp(t: Telling): Promise<WarotScene | void> {
  const { pending } = t.to
  if (pending?.type === 'tie') {
    payFor(t, pending.fight.seat, pending.fight.lane)
    await meet(t, pending.fight, pending.shown)
  } else if (pending?.type === 'choice' && pending.during) {
    const { by, from } = pending.during
    // With Mind Control the one card has hit the other already.
    if (from?.own) t.change({ pending })
    else if (by === 'fight' && from) {
      payFor(t, from.seat, from.lane)
      await meet(t, from, pending.shown)
    } else if (by === 'lash-out' && from) {
      t.pay(from.seat, ABILITIES['lash-out'].cost)
      await throwBolt(t, from, pending.shown)
    } else if (by === 'death') {
      t.pay(t.to.turn, USES.death!.cost)
      await cutDown(t, t.to.turn, pending.shown)
    }
  }
  const { handSpot } = t.scene()
  return handSpot && { ...t.to, handSpot }
}
/** Attacks that cost mana: from the discard pile with Justice, and from the hand with Ranged. */
function payFor(t: Telling, seat: number, lane: From) {
  if (lane === 'lost') t.pay(seat, USES.justice!.cost)
  if (lane === 'hand') t.pay(seat, costOf('ranged'))
}

/**
 * Something you did that the other player learns less about than you. While your sounds may not give anything away it is heard
 * like every perk they only know was used, or not at all if they do not even know that.
 */
async function asTold({ to }: Telling, entry: LogEntry, show: () => Promise<void>) {
  const told = to.watching ? entry : logFor(entry, 1 - to.you)
  const isHidden = told === null || (told.type === 'perk' && told.perk === null)
  if (!isHidden) return show()
  if (told && secret(false, true)) sound.glow()
  await inSecret(show)
}

/** Plays out one thing that happened. True if there was something to see. */
async function perform(t: Telling, entry: LogEntry): Promise<boolean> {
  const { sideOf, to } = t
  switch (entry.type) {
    case 'fight': {
      const [{ seat, lane }] = entry.sides
      if (entry.how === 'lash-out') {
        if (!isLocked(t.from)) t.pay(seat, ABILITIES['lash-out'].cost)
        await lashOut(t, entry)
      } else if (entry.how === 'controlled') await controlled(t, entry)
      else {
        if (!isLocked(t.from)) payFor(t, seat, lane)
        await fight(t, entry)
      }
      t.done(entry)
      return true
    }
    case 'reaped':
      if (!isLocked(t.from)) t.pay(entry.seat, USES.death!.cost)
      await reap(t, entry)
      t.done(entry)
      return true
    case 'cast':
      await cast(t, entry)
      return true
    case 'cracked':
      await crack(t, entry)
      return true
    case 'blast':
    case 'felled':
      await blast(t, entry)
      t.done(entry)
      return true
    case 'bomb':
      await goOff(t, entry)
      return true
    case 'weather':
      await weather(t, entry)
      return true
    case 'morphed':
      await morphed(t, entry)
      return true
    case 'perk':
      await asTold(t, entry, () => perk(t, entry))
      return true
    case 'turnedBack':
      await turnReal(t, entry)
      return true
    case 'ability':
      if (entry.ability === 'joker') await useJoker(t, entry.seat, entry.lane, entry.card)
      else await spin(t, entry.seat, entry.lane)
      return true
    case 'armed':
      t.show({ ...to, say: '' })
      await asTold(t, entry, () => arm(entry.lane))
      return true
    case 'swap':
      t.pay(entry.seat, ABILITIES.necromancer.cost)
      await raise(t, entry)
      if (t.isMine(entry.seat)) await entrance(t, [entry.lane])
      return true
    case 'sacrifice':
      await sacrifice(t, entry)
      return true
    case 'shuffled':
      if (entry.by === 'smokescreen') await smoke(t, entry)
      else if (entry.by) await smokeSwap(t, entry)
      else await chariot(t, entry.seat)
      return true
    case 'draw':
      await draw(t, entry.seat, entry.cards.length)
      return true
    case 'play': {
      const side = sideOf(entry.seat)
      const pose = t.isMine(entry.seat) ? handPose(t) : theirHand(side)
      t.show(t.outcome())
      if (!t.isMine(entry.seat)) leanIn(find(`.rival.${side} .portrait`), sideColor(side))
      await putDown(laneOf(side, entry.lane), pose, sideColor(side))
      if (t.isMine(entry.seat)) await entrance(t, [entry.lane])
      return true
    }
    default:
      return false
  }
}

/** What happens as someone's turn begins: mana, and then their Time Bombs. True if one of those killed something. */
async function startOfTurn(t: Telling, news: LogEntry[]): Promise<boolean> {
  let hasKilled = false
  for (const entry of news) {
    if (entry.type === 'turn') scent(t, entry.seat)
    else if (entry.type === 'mana') {
      t.show(t.outcome())
      await priestess(t, entry.seat, entry.colors[0])
    } else if (entry.type === 'bomb' || entry.type === 'blast') {
      t.show(t.outcome())
      await perform(t, entry)
      hasKilled ||= entry.type === 'blast'
    }
  }
  if (hasKilled) t.show(t.outcome())
  return hasKilled
}

/** Aroma marks the rival card with the most defense as its owner's turn begins. */
function scent({ from, to, sideOf }: Telling, seat: number) {
  const them = 1 - seat
  const lane = to.players[them].lanes.findIndex((held) => held?.scented)
  if (lane < 0) return
  planPulse(sideOf(seat), 'aroma')
  sniff(find(`[data-plan="${sideOf(seat)}-aroma"]`), laneOf(sideOf(them), lane), !from.players[them].lanes[lane]?.scented)
}

// ---------- Between rounds ----------

const colorAt = (seat: number) => COLORS[personAt(seat).color]

async function betweenRounds(t: Telling, news: LogEntry[]) {
  const { from, to, sideOf } = t
  if (news.some(({ type }) => type === 'paid')) musicOfAuction('ready')
  for (const entry of news) {
    if (entry.type !== 'paid' || entry.seat !== to.you || to.watching) continue
    t.show({ ...to, step: null, say: '' })
    const known = (gems: (number | null)[]) => gems.filter((gem) => gem !== null)
    await loot({ won: known(entry.won), lost: known(entry.lost) }, from.goods.gems.length, colorAt(to.you))
  }
  for (const entry of news) {
    const isCard = entry.type === 'tookBack' || (entry.type === 'judged' && entry.card !== null)
    // You are still choosing something yourself, and it stays on the screen. There it says what happened.
    if (!isCard || (entry.seat !== to.you && to.step)) continue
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

const backOf = (side: Side) => find(`[data-pile="${side}-deck"] img`)?.getAttribute('src') ?? ''

async function dealRound(t: Telling, news: LogEntry[]) {
  const { from, to } = t
  // After a draw you agreed on, both of you still hold cards. Only the others come from the deck.
  const kept = new Set(from.hand.map(({ key }) => key))
  t.emptyPurses()
  const undealt = to.players.map((player, seat) => ({ ...player, tower: null, mana: t.outcome().players[seat].mana, cardsInDeck: player.cardsInDeck + player.cardsInHand - from.players[seat].cardsInHand }))
  const begins = news.find((entry) => entry.type === 'round')
  if (to.round === 1) closeBooks()
  if (begins) {
    // While they still stand there.
    bannersFall(t)
    t.show(t.outcome({ hand: to.hand.filter(({ key }) => kept.has(key)).map((held) => unmarked(held)), players: undealt.map((player, seat) => ({ ...player, cardsInHand: from.players[seat].cardsInHand })) }))
    await whoBegins(t, begins.first, begins.coin === true)
  }
  t.show(t.outcome({ hand: to.hand.map((held) => unmarked(held)), players: undealt }))
  const leave = (seat: number) => () => t.player(seat, ({ cardsInDeck }) => ({ cardsInDeck: cardsInDeck - 1 }))
  /** Cards that nobody here may see, on their way into a hand. */
  const unseen = (side: Side, seat: number) => {
    const cards = theirCards(side).slice(from.players[seat].cardsInHand)
    return cards.length > 0 && drawIn(cards.map((element) => ({ element, isBack: true })), pileOf(side, 'deck'), backOf(side), leave(seat))
  }
  await Promise.all([
    to.watching ? unseen('you', to.you) : drawIn(inFan().flatMap((element) => (kept.has(element.dataset.card!) ? [] : [{ element }])), pileOf('you', 'deck'), backOf('you'), leave(to.you)),
    unseen('them', 1 - to.you),
  ])
  // With War items the Tarots wait until those have been turned over.
  if (to.phase !== 'arming') await roundStarts(t, news)
}
/** Both have chosen their War items. They are turned over and take hold, and then it is the Tarots' turn. */
async function afterArming(t: Telling, news: LogEntry[]) {
  const { to } = t
  await turnItems(t, news)
  t.show(t.outcome({ hand: to.hand.map((held) => unmarked(held, litRanks(t))), players: t.outcome().players.map((player) => ({ ...player, tower: null })) }))
  await roundStarts(t, news)
}
/** The Tarots that do something as a round begins: the other player's first. */
async function roundStarts(t: Telling, news: LogEntry[]) {
  const { to, sideOf } = t
  for (const seat of [1 - to.you, to.you]) {
    const side = sideOf(seat)
    const { tarots, asleep } = to.players[seat]
    if (asleep !== 'world' && tarots.some(({ id }) => id === 'world')) await world(side)
    const mine = news.filter((entry) => 'seat' in entry && entry.seat === seat)
    for (const entry of mine) if (entry.type === 'tower') await tower(t, seat, entry.lane)
    for (const entry of mine) if (entry.type === 'mana') await magician(t, seat)
    for (const entry of mine) if (entry.type === 'marked') await mark(t, side, entry.tarot, entry.card)
  }
}

/** The Sun or the Moon marks a card. For the other player only the Tarot lights up. */
async function mark(t: Telling, side: Side, tarot: 'sun' | 'moon', card: PlayingCard | null) {
  if (side === 'them' || t.to.watching) {
    light(side, tarot)
    return nap(260)
  }
  const isIt = (held: HeldCard) => (tarot === 'sun' ? held.open : held.hidden) && JSON.stringify(held.card) === JSON.stringify(card)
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
  if (t.isMine(seat)) {
    const had = new Set(from.hand.map(({ key }) => key))
    const cards = inFan().filter((element) => !had.has(element.dataset.card!))
    return drawIn(cards.map((element) => ({ element })), pileOf('you', 'deck'), backOf('you'), leave)
  }
  const cards = theirCards(side).slice(from.players[seat].cardsInHand - to.players[seat].cardsInHand)
  if (cards.length > 0) return drawIn(cards.map((element) => ({ element, isBack: true })), pileOf(side, 'deck'), backOf(side), leave)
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
    const pose = t.isMine(seat) ? handPose(t) : theirHand(side)
    t.show(to.phase === 'playing' ? t.outcome() : to)
    begin(putDown(laneOf(side, lane), pose, sideColor(side)))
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
  ring(tableMiddle(), sideColor('you'), 90, 2)
  await nap(200)
  if (!to.watching) await entrance(t, lanes)
  const turn = news.findIndex(({ type }) => type === 'turn')
  for (const entry of turn < 0 ? news : news.slice(0, turn)) if (['perk', 'weather', 'felled'].includes(entry.type)) await perform(t, entry)
  t.show(t.outcome())
  if (turn >= 0) await startOfTurn(t, news.slice(turn))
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
  for (const up of turned) if (typeof up.lane === 'number' && !(!t.isMine(up.seat) && from.players[up.seat].lanes[up.lane]?.card)) flip(laneOf(other, up.lane), true)
  await nap(level() ? 330 : 0)
  await mend(piece, pileOf(side, 'lost'), portraitOf(side))
  t.show(t.outcome({ pending: to.pending }))
  popTop(pileOf(side, 'lost'))
}

/** The cards a Joker showed turn back over. Your own stay face up to you, and so does one that is open. */
async function turnDown({ pending, players, you, watching }: WarotScene) {
  // They were only up for whoever used it.
  if (watching || !level() || pending?.type !== 'look') return
  for (const { seat, lane } of pending.shown) if (seat !== you && typeof lane === 'number' && !players[seat].lanes[lane]?.card) flip(laneOf('them', lane), false)
  await nap(130)
}

/** Perks that make whoever killed the card weaker from now on. */
const CURSES: Partial<Record<PerkId, string>> = { curse: 'Cursed', poisoner: 'Poisoned' }
function newCurses({ from, to, sideOf }: Telling) {
  const curseOn = (held: SeenCard | null) => held?.numbers?.changes.flatMap((change) => (change.from.by === 'perk' ? (CURSES[change.from.perk.id] ?? []) : []))[0]
  to.players.forEach(({ lanes }, seat) =>
    lanes.forEach((held, lane) => {
      const curse = curseOn(held)
      if (!curse || curseOn(from.players[seat].lanes[lane])) return
      const element = laneOf(sideOf(seat), lane)
      sound.sag()
      ring(middle(element), '#e8422c', 34, 2)
      float(middle(element), curse, 'bad')
    }),
  )
}

// ---------- The end of a round ----------

/** Whoever won keeps their cards on the table until the next round. If it is not you, your hand is destroyed, unless you both agreed on a draw. */
async function endRound(t: Telling): Promise<WarotScene> {
  const { from, to } = t
  const { you, winner } = to
  if (to.hand.length > 0) {
    const kept: WarotScene = { ...to, say: '' }
    t.show(kept)
    return kept
  }
  // What a plan saves of a hand flies away before anything else does.
  const handed = t.news.filter((entry) => entry.type === 'handed')
  const isSaved = handed.some(({ seat }) => t.isMine(seat))
  const flights = handed.map((entry) => handGoes(t, entry))
  const scene: WarotScene = {
    ...to,
    say: '',
    hand: winner === you ? from.hand : [],
    players: to.players.map((player, seat) => {
      const { lanes, cardsInHand, cardsInDeck } = from.players[seat]
      if (seat === winner) return { ...player, lanes, cardsInHand, cardsInDeck }
      return seat === you && !isSaved ? { ...player, lost: player.lost.slice(0, player.lost.length - from.hand.length) } : player
    }),
  }
  if (winner === you || from.hand.length === 0 || isSaved) {
    t.show(scene)
    await Promise.all(flights.map((go) => go()))
    if (winner === you && !to.watching) await backToTwos(t, you)
    return t.scene()
  }
  const hand = inFan().map((element) => ({ element, id: element.dataset.card! }))
  const cards = hand.map(({ element, id }) => ({ id, element, ink: inkOf(from.hand.find(({ key }) => key === id)!.card), hasPieces: true }))
  const burn = burnHand(cards, () => pileOf('you', 'lost'), (id) => {
    const held = from.hand.find(({ key }) => key === id)
    if (held) t.bury(you, held.card)
    popTop(pileOf('you', 'lost'))
  })
  t.show(scene)
  await Promise.all([burn(), ...flights.map((go) => go())])
  return { ...to, say: '', players: t.scene().players.map((player, seat) => (seat === you ? to.players[you] : player)) }
}
