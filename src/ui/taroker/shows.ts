import { isJoker } from '../../engine/cards'
import { keyOf, type TableCard } from '../../games/taroker/cards'
import { activeFrom } from '../../games/taroker/laying'
import { placesIn } from '../../games/taroker/settings'
import { tarotOf } from '../../games/taroker/state'
import { stepPoints } from '../../games/taroker/scoring'
import { inkOf } from '../feel/blasts'
import { faceOfCard } from '../feel/cards'
import { leanIn } from '../feel/emblem'
import { burnHand, kick, popTop, poseOf, throwTo, type Pose } from '../feel/moves'
import { burst, ring, SUIT_COLORS, WHITE } from '../feel/particles'
import { level, nap, settle, skippable } from '../feel/run'
import { sound } from '../feel/sound'
import { find, middle, stage } from '../feel/stage'
import type { Play } from '../table/useShow'
import { colorOf, isComputerAt } from '../table/people'
import { playAlone, showAnswer } from './effects/alone'
import { foldBanners } from './effects/banners'
import { altarMoved, arrive, leaveAltar, rise } from './effects/altar'
import { burnAtCircle, closeCircle, drawBack, openCircle, readyUp, showPicked } from './effects/circle'
import { drawUp, glowIn, holdsCard } from './effects/hand'
import { layOut } from './effects/layOut'
import { countTo, playOnHand, suitsOf } from './effects/onHand'
import { recount, turnHandsUp } from './effects/recount'
import { skyDoes } from './effects/skyDoes'
import { reveal } from './effects/reveal'
import { atOnce, fade, receive } from './effects/receiving'
import { playRitual, putBack, takePicks } from './effects/rituals'
import { afterEach, keptCards } from './effects/steps'
import { awake } from './effects/themed'
import { changeOthers, ringOfLight, strike, type Entry } from './effects/strike'
import { feast, strikes } from './effects/strikes'
import { pickTheirs, tossTheirs } from './effects/theirs'
import { faceOf, fanCard, inFan, markedFace, onTable, pile, portrait, tarotFace, without, withPlayer, type SetScene } from './effects/table'
import { yourself } from './sight'
import { handKey } from './spots'
import { newPlace } from './layouts/altarPlaces'
import { isAtAltar, stillChoosing, type TarokerScene } from './tableData'
import { FX, nameHand, quickShow, rollScore, scoreHandShow, type ShowCard } from './scoring'

/*
 * What happened in Taroker, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

export const playTaroker: Play<TarokerScene> = async (from, to, set) => {
  const { you } = to
  if (isRearranged(from, to)) return
  if (from.phase === 'themes' && (to.phase !== 'themes' || to.themes)) await foldBanners()
  if (to.phase === 'themes') return
  const isNewRound = from.isUndealt === true || from.round !== to.round || from.tiebreak !== to.tiebreak
  // At the altar the next click works at once.
  if (!isNewRound && isAtAltar(from) && isAtAltar(to)) return altarMoved(from, to, set)

  let at = isNewRound ? to.log.findLastIndex(({ type }) => type === 'round') + 1 : from.log.length
  /** What you laid on the altar yourself is in play already, before the others are told about it. */
  let known = from.altar.length + yourself(from).active.filter(({ waits }) => waits).length
  const after = afterEach(from, to, at)
  let scene = from
  let rest: TarokerScene | undefined = undefined

  /** The ritual circle is up, until everything the others chose has come out of it. */
  const isAtCircle = stillChoosing(from).length > 0
  if (isAtCircle) {
    scene = await skippable(() => lightUp(from, to, set))
    if (stillChoosing(to).length > 0) return
  }

  const isAnswered = from.pending?.type === 'pick' && from.pending.seat === you
  const picks = isAnswered && level() ? takePicks() : null
  if (isNewRound) scene = await dealRound(await betweenRounds(from, to, set), after.get(at - 1)!, set)
  else if (isAtAltar(from)) scene = await skippable(() => leaveAltar(from, set))
  if (stillChoosing(to).length > 0) {
    set(to)
    await skippable(openCircle)
    settle(stage.element)
    return
  }
  if (isAtCircle || isAtAltar(from)) {
    // What everyone picked is shown first, also to whoever was the last to choose. Then it starts to work.
    const shown = to.log.slice(at).findIndex((entry) => entry.type !== 'ritual' || (entry.did !== 'placed' && entry.did !== 'away'))
    const chosen = to.log.slice(at, shown < 0 ? undefined : at + shown) as Entry<'ritual'>[]
    const before = scene
    scene = await skippable(() => showChoices(before, set, chosen, isAtCircle))
    at += chosen.length
    known = 0
  }
  else if (from.pending?.type === 'pick') {
    scene = { ...from, pending: null, isAltarDown: true }
    set(scene)
  }

  for (; at < to.log.length; at++) {
    const entry = to.log[at]
    const now = after.get(at)!
    if (entry.type === 'play') scene = await playOut(scene, now, set, entry)
    else if (entry.type === 'discard') scene = await tossOut(scene, now, set, entry)
    else if (entry.type === 'tarot') scene = await playTarot(scene, now, set, entry, at)
    else if (entry.type === 'chose') {
      const last = to.log[at - 1]
      const isSaid = last?.type === 'tarot' && last.tarot === entry.tarot && last.seat === entry.seat
      const answer = () => showAnswer(scene, now, set, entry, picks?.cards, isSaid)
      scene = await (entry.seat === you ? answer() : skippable(answer))
    } else if (entry.type === 'burden') {
      // One Ritual can cure many at once. Those that come and go between two rounds are not here any more.
      const together = [entry]
      const isMore = (each: (typeof to.log)[number]) => each?.type === 'burden' && each.seat === entry.seat && each.did === entry.did && each.by === entry.by
      while (entry.did === 'cured' && isMore(to.log[at + 1])) together.push(to.log[++at] as Entry<'burden'>)
      const before = scene
      scene = await skippable(() => (entry.by ? atOnce : receive)(before, set, together))
    } else if (entry.type === 'sky') {
      // It often does the same to everyone at once.
      const together = [entry]
      const isSame = (each: (typeof to.log)[number]) => each?.type === 'sky' && each.did === entry.did && each.seat !== entry.seat
      while (isSame(to.log[at + 1])) together.push(to.log[++at] as Entry<'sky'>)
      const before = scene
      scene = await skippable(() => underSky(before, set, together))
    } else if (entry.type === 'roundEnd') {
      // What the Constellation takes or gives at the end of a round is shown before the winner is.
      const dues: Entry<'sky'>[] = []
      for (let next = to.log[at + 1]; next?.type === 'sky'; next = to.log[at + 1]) {
        dues.push(next)
        at++
      }
      scene = await endRound(await feast(scene, now, set), now, set, dues)
      if (now.phase === 'gameOver') rest = scene
    } else if (entry.type === 'ritual') {
      if (entry.seat === you && (entry.did === 'away' || (entry.did === 'placed' && known > 0))) {
        if (entry.did === 'placed') known--
        continue
      }
      const isLaid = (each: typeof entry | (typeof to.log)[number]) => each?.type === 'ritual' && each.did === 'placed' && each.seat === entry.seat
      if (isLaid(entry) && entry.seat !== you) {
        // Everything a rival plays arrives together.
        const laid = [entry]
        while (at + 1 < to.log.length && isLaid(to.log[at + 1])) laid.push(to.log[++at] as Entry<'ritual'>)
        const before = scene
        scene = await skippable(() => arrive(before, set, laid, after.get(at)!.log))
      } else {
        const show = () => playRitual(scene, now, set, entry, picks ?? { cards: [], skies: new Map() })
        // While something of yours plays, a press may already pick your next card.
        scene = await (entry.seat === you ? show() : skippable(show))
      }
    }
  }
  if (picks) await putBack(from, picks)

  // Cards can also come at the start of your turn, or from a Tarot. And a new Constellation or Ritual can change every hand.
  if (!rest && scene !== to && (!to.pending || to.pending.type === 'pick')) {
    scene = await awake(scene, to, set)
    scene = await recount(await strikes(await drawUp(scene, to, set), to, set), to, set)
  }
  if (to.pending?.type === 'pick' && to.pending.seat === you) {
    set(to)
    await layOut(to)
  } else if (isAtAltar(to)) {
    set(to)
    const { round, tiebreak, settings } = to
    const places = placesIn(to)
    const isMore = places > placesIn({ round: round - 1, settings })
    await skippable(() => rise(isNewRound && tiebreak === 0 && round > 1 && isMore ? newPlace(places) : null))
  }
  settle(stage.element)
  return rest
}

/** You only put your hand in another order. The table shows that already. */
export function isRearranged(from: TarokerScene, to: TarokerScene): boolean {
  const [before, after] = [from, to].map(({ hand }) => hand.map(keyOf))
  return from.log.length === to.log.length && before.join() !== after.join() && [...before].sort().join() === [...after].sort().join()
}

/**
 * The ending has closed. Burdens fade, Bounty of Healing pays for those that are gone, and then the ones that were on
 * their way arrive. After that the next round is dealt.
 */
async function betweenRounds(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const since = to.log.slice(from.log.length, to.log.findLastIndex(({ type }) => type === 'round'))
  const notes = since.flatMap((entry) => (entry.type === 'burden' ? [entry] : []))
  if (notes.length === 0) return from
  const isNew = ({ did }: Entry<'burden'>) => did === 'got' || did === 'blocked'
  let scene: TarokerScene = { ...from, phase: 'playing', winners: [], pending: null, note: '' }
  set(scene)
  return skippable(async () => {
    scene = await fade(scene, set, notes.filter((note) => !isNew(note)))
    for (const entry of since) {
      if (entry.type !== 'ritual') continue
      // Your new Tarots come right after those you had.
      const now = { ...to, tarots: to.tarots.slice(0, scene.tarots.length + (entry.seat === to.you ? (entry.tarots ?? 0) : 0)) }
      scene = await playRitual(scene, now, set, entry, { cards: [], skies: new Map() })
    }
    return receive(scene, set, notes.filter(isNew))
  })
}

/** Whoever got ready since then lights up at the circle. */
async function lightUp(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const still = stillChoosing(to)
  let scene: TarokerScene = { ...from, isAtCircle: true }
  for (const seat of stillChoosing(from).filter((each) => !still.includes(each))) {
    scene = withPlayer(scene, seat, () => ({ isChoosing: false }))
    set(scene)
    await readyUp(seat)
  }
  return scene
}
/** What everyone picked, one player after another. Then the circle closes. If you were the last to choose, it opens for this. */
async function showChoices(from: TarokerScene, set: SetScene, chosen: Entry<'ritual'>[], isOpen: boolean): Promise<TarokerScene> {
  let scene: TarokerScene = { ...from, isAtCircle: true }
  if (!isOpen) {
    set(scene)
    await openCircle()
  }
  drawBack()
  for (const picker of new Set(chosen.map(({ seat }) => seat))) {
    const theirs = chosen.filter(({ seat }) => seat === picker)
    scene = { ...scene, picker }
    set(scene)
    // What you threw away was gone before you got here.
    for (const { ritual, did } of theirs) if (did === 'away' && picker !== from.you) scene = await burnAtCircle(scene, set, picker, ritual)
    const picked = theirs.filter(({ did }) => did === 'placed')
    if (picked.length === 0) continue
    const after = picker === from.you ? scene : withPlayer(scene, picker, ({ active }) => ({ active: [...active, ...picked.map(({ ritual, with: attached, wrapped }) => activeFrom({ id: ritual, with: attached, wrapped }))] }))
    await showPicked(scene, after, set, picker, picked.map(({ ritual }) => ritual))
    scene = after
  }
  scene = { ...scene, picker: undefined }
  set(scene)
  await closeCircle()
  scene = { ...scene, isAtCircle: false }
  set(scene)
  return scene
}

/** A Tarot that is not part of a hand: put on one, aimed at a player, or played by itself. A rival's can be skipped. */
async function playTarot(scene: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'tarot'>, at: number) {
  const show = () => (entry.on ? strike(scene, to, set, entry, at) : playAlone(scene, to, set, entry))
  // While yours plays, a press must not also pick one of the cards it is about to lay out.
  return entry.seat === to.you ? show() : skippable(show)
}

/** A round begins: its Constellation appears, your cards leave the pile one after another, and new Tarots glow into your hand. */
async function dealRound(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const kept = keptCards(from, to)
  let scene: TarokerScene = {
    ...withPlayer(to, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw + to.hand.length - kept.length })),
    hand: kept,
    tarots: [],
    isSkyHidden: true,
    isAltarDown: true,
    isBetweenTurns: true,
    note: '',
  }
  set(scene)
  await reveal(to.constellation, () => {
    scene = { ...scene, isSkyHidden: false }
    set(scene)
  }, to.roll)
  scene = await drawUp(scene, to, set)
  scene = { ...scene, tarots: to.tarots }
  set(scene)
  await glowIn(to.tarots)
  return { ...scene, isBetweenTurns: false }
}

async function playOut(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, hand, spare = 0, unseen = {} }: Entry<'play'>): Promise<TarokerScene> {
  const isYou = seat === to.you
  const played = hand.cards.map(({ card }) => card)
  const index = from.players[seat].played.length
  const id = handKey(seat, index)
  // Yours that went with it, in the order they work. Strength may already have thrown some of them off.
  const kept = hand.tarots.map(({ tarot }) => tarot)
  const spent = isYou ? from.tarots.filter((tarot) => !to.tarots.includes(tarot)) : kept
  const names = kept.map((tarot) => spent.find((held) => tarotOf(held) === tarot) ?? tarot)
  const along = [...spent.filter((held) => !names.includes(held)), ...names]
  // The cards as they were in your hand, before they leave it.
  const cards: ShowCard[] = isYou
    ? [
        // All of them, also one that a big hand has scrolled out of sight: the points go by their places.
        ...hand.cards.map(({ card }) => {
          const element = fanCard(unseen[keyOf(card)] ?? keyOf(card))
          return { element: markedFace(card, from.players[seat]), from: element && poseOf(element), color: isJoker(card) ? WHITE : SUIT_COLORS[card.suit] }
        }),
        ...along.map((tarot) => {
          const element = fanCard(tarot)
          return { element: tarotFace(tarot, false), from: element && poseOf(element), color: FX, tarot: tarotOf(tarot) }
        }),
      ]
    : []
  // Played unseen, and not a part of what it turned out to be.
  const over = isYou && spare > 0 ? to.discards.slice(from.discards.length, from.discards.length + spare) : []
  const lost = over.map((card) => {
    const element = fanCard(unseen[keyOf(card)] ?? keyOf(card))
    return { card, face: element && faceOfCard(card), pose: element && poseOf(element) }
  })
  // Another player's Tarots work where the hand lies, so at first it counts without them.
  const byTarot = hand.steps.filter((step) => step.type === 'effect' && step.by.kind === 'tarot')
  const isShown = !isYou && level() > 0 && byTarot.length > 0
  // Another player picks them out of their hand first. A Plagued Fool in place of a card was never one of those.
  const count = (hand.cards.length > 0 ? played.filter(({ stand }) => !stand).length : hand.size) + spare
  const layTheirs = isYou ? null : await skippable(() => pickTheirs(seat, count, isComputerAt(seat)))
  const total = isShown ? hand.total - byTarot.reduce((sum, step) => sum + stepPoints(step), 0) : hand.total
  let scene: TarokerScene = {
    ...withPlayer(from, seat, (player) => ({ cardsInHand: isYou ? player.cardsInHand : Math.max(0, player.cardsInHand - count), played: [...player.played, { ...hand, total }], handsLeft: Math.max(player.handsLeft - 1, Math.min(player.handsLeft, to.players[seat].handsLeft)) })),
    hand: isYou ? without(from.hand, [...played, ...over], unseen) : from.hand,
    tarots: from.tarots.filter((tarot) => to.tarots.includes(tarot)),
    log: to.log,
    hidden: isYou && level() ? id : undefined,
    note: '',
  }
  set(scene)
  leanIn(portrait(seat), colorOf(seat))
  const place = onTable(id)
  if (isYou) {
    if (lost.length > 0) scene = await toDiscards(scene, set, lost)
    await scoreHandShow(hand, cards, () => place && { cards: place.all, score: place.score })
    scene = { ...scene, hidden: undefined }
    set(scene)
  } else if (place) {
    await skippable(async () => {
      if (await layTheirs?.(id, hand.faceDown === true && hand.cards.length === 0)) await nameHand(hand, place.label)
      else await quickShow(hand, place.all, place.label)
      if (!isShown) return
      let now = total
      for (const step of byTarot) {
        if (step.type !== 'effect' || step.by.kind !== 'tarot') continue
        const { id: tarot } = step.by
        const next = now + stepPoints(step)
        const card = place.tarots[kept.indexOf(tarot)] ?? null
        if (card) kick(card, 1.28, 300)
        sound.glow()
        await nap(170)
        await playOnHand(tarot, {
          cards: place.cards, suits: suitsOf(hand), changes: step.cards, hand: step.hand, tarot: card, others: [], burned: [],
          count: (ms) => countTo(place.score, now, next, ms),
        })
        now = next
        await nap(200)
      }
    })
    scene = withPlayer(scene, seat, (player) => ({ played: player.played.map((each, i) => (i === index ? hand : each)) }))
    set(scene)
  }
  // The World also reaches the hands that were there before it.
  if (level()) {
    if (kept.includes('world')) await ringOfLight()
    scene = await changeOthers(scene, to, set, seat, index)
  }
  const { score } = to.players[seat]
  await rollScore(seat, from.players[seat].score, score, isYou)
  scene = withPlayer(scene, seat, () => ({ score }))
  set(scene)
  return scene
}

/** Your cards spin over to the discard pile, one after another. Of another player's you only see how many. */
async function tossOut(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, count, unseen = {} }: Entry<'discard'>): Promise<TarokerScene> {
  const spend = (scene: TarokerScene) => withPlayer(scene, seat, (player) => ({ discardsLeft: Math.max(0, player.discardsLeft - 1) }))
  if (seat !== to.you) {
    const isSeen = await skippable(() => tossTheirs(seat, count, isComputerAt(seat)))
    const scene = { ...withPlayer(spend(from), seat, () => ({ cardsInHand: to.players[seat].cardsInHand })), note: undefined, log: to.log }
    set(scene)
    for (let i = 0; i < Math.min(count, 5) && !isSeen; i++) {
      sound.settle(i)
      await nap(70)
    }
    await nap(isSeen ? 260 : 150)
    return scene
  }
  const thrown = to.discards.slice(from.discards.length, from.discards.length + count)
  const flights = thrown.map((card) => {
    const element = fanCard(unseen[keyOf(card)] ?? keyOf(card))
    return { card, face: element && (faceOf(element).cloneNode(true) as HTMLElement), pose: element && poseOf(element) }
  })
  const scene: TarokerScene = { ...spend(from), hand: without(from.hand, thrown, unseen), note: '' }
  set(scene)
  return toDiscards(scene, set, flights)
}
/** The Constellation did something. What you lose or get back by it moves at once, new cards come with the next ones you draw. */
async function underSky(from: TarokerScene, set: SetScene, entries: Entry<'sky'>[]): Promise<TarokerScene> {
  let scene = entries.reduce((next, { seat, plays = 0 }) => (plays ? withPlayer(next, seat, ({ handsLeft }) => ({ handsLeft: handsLeft + plays })) : next), from)
  const yours = entries.find(({ seat }) => seat === from.you)
  const { did, own = {} } = yours ?? {}
  const cards = did === 'threw' || did === 'took' ? (own.cards ?? []) : []
  const flights = cards.filter((card) => holdsCard(scene.hand, card)).map((card) => {
    const element = fanCard(keyOf(card))
    return { card, face: element && faceOfCard(card), pose: element && poseOf(element) }
  })
  const back = did === 'back' ? (own.tarots ?? []).filter((held) => !scene.tarots.includes(held)) : []
  const lost = did === 'took' ? (own.tarots ?? []) : []
  scene = { ...scene, hand: without(scene.hand, flights.map(({ card }) => card)), tarots: [...scene.tarots.filter((held) => !lost.includes(held)), ...back] }
  set(scene)
  const [, thrown] = await Promise.all([skyDoes(entries, from.you), flights.length > 0 ? toDiscards(scene, set, flights) : scene, back.length > 0 && glowIn(back)])
  return thrown
}

async function toDiscards(scene: TarokerScene, set: SetScene, flights: { card: TableCard; face: HTMLElement | null; pose: Pose | null }[]): Promise<TarokerScene> {
  await Promise.all(
    flights.map(async ({ card, face, pose }, i) => {
      await nap(i * 95)
      if (face && pose) await throwTo(face, pose, pile('discard'))
      scene = { ...scene, discards: [...scene.discards, card] }
      set(scene)
      sound.settle(i)
      kick(pile('discard'), 1.07, 120)
    }),
  )
  await nap(140)
  return scene
}

/** The winners' portraits burst in their colours. Their star comes with the ending. Losing the game burns your hand. */
async function endRound(from: TarokerScene, to: TarokerScene, set: SetScene, dues: Entry<'sky'>[]): Promise<TarokerScene> {
  // Time to take in the last hand.
  await nap(600)
  from = { ...from, isBetweenTurns: true }
  set(from)
  from = await turnHandsUp(from, to, set)
  if (dues.length > 0) {
    const before = from
    from = await skippable(() => underSky(before, set, dues))
    await nap(500)
  }
  const lost = to.phase === 'gameOver' && !to.champions.includes(to.you)
  const hand = lost
    ? inFan().map((element) => {
        const card = to.hand.find((held) => keyOf(held) === element.dataset.card)
        return { id: element.dataset.card!, element, ink: card ? inkOf(card) : WHITE, hasPieces: card !== undefined }
      })
    : []
  let scene: TarokerScene = lost ? { ...to, hand: [] } : to
  const burn = hand.length > 0 ? burnHand(hand, () => pile('discard'), (id) => {
    const card = to.hand.find((held) => keyOf(held) === id)
    if (card) scene = { ...scene, discards: [...scene.discards, card] }
    set(scene)
    popTop(pile('discard'))
  }) : null
  set(scene)
  for (const seat of to.phase === 'gameOver' ? to.champions : to.winners) celebrate(seat)
  await burn?.()
  return scene
}

function celebrate(seat: number) {
  const player = find(`[data-seat="${seat}"]`)
  const portrait = player?.querySelector('.portrait')
  if (!player || !portrait || !level()) return
  const at = middle(portrait)
  ring(at, colorOf(seat), 60, 3)
  burst(at, { n: 46, colors: [colorOf(seat), WHITE], speed: 3.4, up: 1, life: 44, size: 3, spread: portrait.clientWidth })
  kick(portrait, 1.14, 260)
}
