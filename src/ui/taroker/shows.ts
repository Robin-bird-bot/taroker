import { isJoker } from '../../engine/cards'
import { keyOf } from '../../games/taroker/cards'
import { tarotOf } from '../../games/taroker/state'
import { stepPoints } from '../../games/taroker/scoring'
import { inkOf } from '../feel/blasts'
import { burnHand, drawIn, kick, popTop, poseOf, throwTo } from '../feel/moves'
import { burst, ring, SUIT_COLORS, WHITE } from '../feel/particles'
import { begin, dress, drop, hold, level, move, nap, settle, skippable, undress } from '../feel/run'
import { sound } from '../feel/sound'
import { find, middle, stage } from '../feel/stage'
import type { Play } from '../table/useShow'
import { COLORS } from './colors'
import { playAlone, showAnswer } from './effects/alone'
import { countTo, playOnHand, suitsOf } from './effects/onHand'
import { reveal } from './effects/reveal'
import { changeOthers, ringOfLight, strike, type Entry } from './effects/strike'
import { faceOf, fanCard, inFan, onTable, pile, tarotFace, without, withPlayer, type SetScene } from './effects/table'
import { handKey } from './spots'
import { type TarokerScene } from './tableData'
import { FX, quickShow, rollScore, scoreHandShow, type ShowCard } from './scoring'

/*
 * What happened in Taroker, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

const backOf = () => find('[data-pile="draw"] img')?.getAttribute('src') ?? ''

export const playTaroker: Play<TarokerScene> = async (from, to, set) => {
  let scene = from
  if (from.isUndealt || from.round !== to.round || from.tiebreak !== to.tiebreak) await dealRound(to, set)
  else {
    for (const [i, entry] of to.log.entries()) {
      if (i < from.log.length) continue
      if (entry.type === 'play') scene = await playOut(scene, to, set, entry)
      else if (entry.type === 'discard') scene = await tossOut(scene, to, set, entry)
      else if (entry.type === 'tarot') scene = await playTarot(scene, to, set, entry, i)
      else if (entry.type === 'chose') {
        const answer = () => showAnswer(scene, to, set, entry)
        scene = await (entry.seat === to.you ? answer() : skippable(answer))
      }
    }
    // Cards can also come at the start of your turn, or from a Tarot.
    if (scene !== to && !to.pending) scene = await drawUp(scene, to, set)
  }
  let rest: TarokerScene | void = undefined
  if ((to.phase === 'roundEnd' || to.phase === 'gameOver') && from.phase === 'playing') rest = await endRound(scene, to, set)
  settle(stage.element)
  return rest
}

/** A Tarot that is not part of a hand: put on one, aimed at a player, or played by itself. A rival's can be skipped. */
async function playTarot(scene: TarokerScene, to: TarokerScene, set: SetScene, entry: Entry<'tarot'>, at: number) {
  const show = () => (entry.on ? strike(scene, to, set, entry, at) : playAlone(scene, to, set, entry))
  // While yours plays, a press must not also pick one of the cards it is about to lay out.
  return entry.seat === to.you ? show() : skippable(show)
}

/** A round begins: its Constellation appears, your cards leave the pile one after another, and new Tarots glow into your hand. */
async function dealRound(to: TarokerScene, set: SetScene) {
  const undealt: TarokerScene = {
    ...withPlayer(to, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw + to.hand.length })),
    hand: [],
    tarots: [],
    isSkyHidden: true,
    note: '',
  }
  set(undealt)
  let scene: TarokerScene = undealt
  await reveal(to.constellation, () => {
    scene = { ...undealt, isSkyHidden: false }
    set(scene)
  })
  scene = { ...scene, hand: to.hand }
  set(scene)
  await drawIn(inFan().map((element) => ({ element })), pile('draw'), backOf(), () => {
    scene = withPlayer(scene, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
    set(scene)
  })
  scene = { ...scene, tarots: to.tarots }
  set(scene)
  await glowIn(to.tarots)
}
/** Tarots take shape in your hand, one after another. */
async function glowIn(tarots: readonly string[]) {
  if (!level()) return
  const cards = tarots.flatMap((id) => fanCard(id) ?? [])
  if (cards.length === 0) return
  sound.glow()
  cards.forEach((card, i) => {
    const face = faceOf(card)
    move(face, [{ opacity: 0, translate: `0 ${-6 * stage.u}px`, filter: 'brightness(3)' }, { opacity: 1, translate: '0 0', filter: 'none' }], 300, { delay: i * 90, fill: 'backwards', easing: 'steps(8)' })
  })
  await nap(300 + cards.length * 90)
}

/** New cards come up from the pile until your hand is as the rules left it. */
async function drawUp(scene: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  const had = new Set(scene.hand.map(keyOf))
  if (to.hand.every((card) => had.has(keyOf(card)))) return scene
  let next: TarokerScene = { ...scene, hand: to.hand }
  set(next)
  const fresh = inFan().filter((element) => !had.has(element.dataset.card!))
  await drawIn(fresh.map((element) => ({ element })), pile('draw'), backOf(), () => {
    next = withPlayer(next, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
    set(next)
  })
  return next
}

async function playOut(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, hand }: Entry<'play'>): Promise<TarokerScene> {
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
        ...hand.cards.flatMap(({ card }) => {
          const element = fanCard(keyOf(card))
          return element ? [{ element: faceOf(element).cloneNode(true) as HTMLElement, from: poseOf(element), color: isJoker(card) ? WHITE : SUIT_COLORS[card.suit] }] : []
        }),
        ...along.map((tarot) => {
          const element = fanCard(tarot)
          return { element: tarotFace(tarot, false), from: element && poseOf(element), color: FX, tarot: tarotOf(tarot) }
        }),
      ]
    : []
  // Another player's Tarots work where the hand lies, so at first it counts without them.
  const byTarot = hand.steps.filter((step) => step.type === 'effect' && step.by.kind === 'tarot')
  const isShown = !isYou && level() > 0 && byTarot.length > 0
  const total = isShown ? hand.total - byTarot.reduce((sum, step) => sum + stepPoints(step), 0) : hand.total
  let scene: TarokerScene = {
    ...withPlayer(from, seat, (player) => ({ played: [...player.played, { ...hand, total }], handsLeft: player.handsLeft - 1 })),
    hand: isYou ? without(from.hand, played) : from.hand,
    tarots: to.tarots,
    hidden: isYou && level() ? id : undefined,
    note: '',
  }
  set(scene)
  const place = onTable(id)
  if (isYou) {
    await scoreHandShow(hand, cards, () => place && { cards: place.all, score: place.score })
    scene = { ...scene, hidden: undefined }
    set(scene)
  } else if (place) {
    await skippable(async () => {
      await quickShow(hand, place.all, place.label)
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
  return isYou ? drawUp(scene, to, set) : scene
}

/** Your cards spin over to the discard pile, one after another. Of another player's you only see how many. */
async function tossOut(from: TarokerScene, to: TarokerScene, set: SetScene, { seat, count }: Entry<'discard'>): Promise<TarokerScene> {
  const spend = (scene: TarokerScene) => withPlayer(scene, seat, (player) => ({ discardsLeft: player.discardsLeft - 1 }))
  if (seat !== to.you) {
    const scene = { ...spend(from), note: undefined, log: to.log }
    set(scene)
    for (let i = 0; i < Math.min(count, 5); i++) {
      sound.settle(i)
      await nap(70)
    }
    await nap(150)
    return scene
  }
  const thrown = to.discards.slice(from.discards.length)
  const flights = thrown.map((card) => {
    const element = fanCard(keyOf(card))
    return { card, face: element && (faceOf(element).cloneNode(true) as HTMLElement), pose: element && poseOf(element) }
  })
  let scene: TarokerScene = { ...spend(from), hand: without(from.hand, thrown), note: '' }
  set(scene)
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
  return drawUp(scene, to, set)
}

/** The winners' portraits burst in their colours and a marker drops in beside them. Losing the game burns your hand. */
async function endRound(from: TarokerScene, to: TarokerScene, set: SetScene): Promise<TarokerScene> {
  // Time to take in the last hand.
  await nap(600)
  const lost = to.phase === 'gameOver' && to.champion !== to.you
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
  for (const seat of to.champion === null ? to.winners : [to.champion]) celebrate(seat, to.players[seat].wins > from.players[seat].wins)
  await burn?.()
  return scene
}

function celebrate(seat: number, hasWon: boolean) {
  const player = find(`[data-seat="${seat}"]`)
  const portrait = player?.querySelector('.portrait')
  if (!player || !portrait || !level()) return
  const at = middle(portrait)
  ring(at, COLORS[seat], 60, 3)
  burst(at, { n: 46, colors: [COLORS[seat], WHITE], speed: 3.4, up: 1, life: 44, size: 3, spread: portrait.clientWidth })
  kick(portrait, 1.14, 260)
  const marker = hasWon ? [...player.querySelectorAll<HTMLElement>('.wins .on')].at(-1) : null
  if (marker) begin(takeSky(marker))
}
/** The Constellation is theirs now: it flies from the top of the table to its place beside their portrait. */
async function takeSky(marker: HTMLElement) {
  const start = find('.legend')
  const picture = marker.querySelector('img')
  if (!start || !picture) return
  const { u } = stage
  const [x, y] = middle(marker)
  const [fromX, fromY] = middle(start)
  const wide = marker.offsetWidth
  const flying = hold(document.createElement('div'))
  flying.className = 'sky-fly'
  flying.style.cssText = `left:${x - wide / 2}px;top:${y - marker.offsetHeight / 2}px;width:${wide}px`
  flying.append(picture.cloneNode(true))
  dress(marker, { visibility: 'hidden' })
  const big = (11 * u) / wide
  move(
    flying,
    [
      { transform: `translate(${fromX - x}px,${fromY - y + 6 * u}px) scale(${big * 0.3})`, opacity: 0 },
      { transform: `translate(${fromX - x}px,${fromY - y + 11 * u}px) scale(${big})`, opacity: 1, offset: 0.3 },
      { transform: `translate(${fromX - x}px,${fromY - y + 11 * u}px) scale(${big})`, opacity: 1, offset: 0.5 },
      { transform: 'none', opacity: 1 },
    ],
    900,
    { easing: 'ease-in-out' },
  )
  await nap(900)
  undress(marker)
  drop(flying)
  sound.land(0.5)
  kick(marker, 1.6, 260)
}
