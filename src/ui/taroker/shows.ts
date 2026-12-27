import { isJoker } from '../../engine/cards'
import { keyOf, type TableCard } from '../../games/taroker/cards'
import type { TarokerView } from '../../games/taroker/view'
import { inkOf } from '../feel/blasts'
import { burnHand, drawIn, kick, popTop, poseOf, throwTo } from '../feel/moves'
import { burst, ring, SUIT_COLORS, WHITE } from '../feel/particles'
import { level, move, nap, settle } from '../feel/run'
import { sound } from '../feel/sound'
import { find, middle, stage } from '../feel/stage'
import type { Play } from '../table/useShow'
import { COLORS } from './colors'
import { handKey, type TarokerScene } from './tableData'
import { quickShow, rollScore, scoreHandShow, type ShowCard } from './scoring'

/*
 * What happened in Taroker, played out on the table. Each show gets the view from before a move and the one after it,
 * so it never knows more than the player does. The rules have already finished: nothing here decides anything.
 */

type Set = (scene: TarokerScene) => void

const pile = (kind: 'draw' | 'discard') => find(`[data-pile="${kind}"]`)
const backOf = () => find('[data-pile="draw"] img')?.getAttribute('src') ?? ''
const fanCard = (id: string) => find(`.fan-area:not(.burn) [data-card="${id}"]`)
const inFan = () =>
  [...(stage.element?.querySelectorAll<HTMLElement>('.fan-area:not(.burn) .fan-card') ?? [])].sort((a, b) => Number(a.dataset.place) - Number(b.dataset.place))
/** The picture inside a card in the fan. */
const faceOf = (element: HTMLElement) => element.firstElementChild as HTMLElement
const onTable = (id: string) => {
  const hand = find(`[data-hand="${id}"]`)
  const cards = [...(hand?.querySelector('.hand-cards')?.children ?? [])] as HTMLElement[]
  const label = hand?.querySelector<HTMLElement>('.hand-name')
  return hand && label ? { cards, label, score: label.querySelector<HTMLElement>('b')! } : null
}

type Change = Partial<TarokerView['players'][number]>
/** The same scene with one player changed. */
const withPlayer = (scene: TarokerScene, seat: number, change: (player: TarokerView['players'][number]) => Change): TarokerScene => ({
  ...scene,
  players: scene.players.map((player, i) => (i === seat ? { ...player, ...change(player) } : player)),
})
const without = (hand: TableCard[], cards: TableCard[]) => {
  const gone = new Set(cards.map(keyOf))
  return hand.filter((card) => !gone.has(keyOf(card)))
}

export const playTaroker: Play<TarokerScene> = async (from, to, set) => {
  let scene = from
  if (from.isUndealt || from.round !== to.round || from.tiebreak !== to.tiebreak) await dealRound(to, set)
  else {
    for (const entry of to.log.slice(from.log.length)) {
      if (entry.type === 'play') scene = await playOut(scene, to, set, entry)
      else if (entry.type === 'discard') scene = await tossOut(scene, to, set, entry)
      else if (entry.type !== 'roundEnd') scene = to
    }
  }
  let rest: TarokerScene | void = undefined
  if (to.phase !== 'playing' && from.phase === 'playing') rest = await endRound(scene, to, set)
  settle(stage.element)
  return rest
}

type Entry<Type> = Extract<TarokerView['log'][number], { type: Type }>

/** A round is dealt: your cards leave the pile one after another. */
async function dealRound(to: TarokerScene, set: Set) {
  let scene: TarokerScene = withPlayer(to, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw + to.hand.length }))
  set(scene)
  await drawIn(inFan().map((element) => ({ element })), pile('draw'), backOf(), () => {
    scene = withPlayer(scene, to.you, ({ cardsToDraw }) => ({ cardsToDraw: cardsToDraw - 1 }))
    set(scene)
  })
}

/** New cards come up from the pile until your hand is as the rules left it. */
async function drawUp(scene: TarokerScene, to: TarokerScene, set: Set): Promise<TarokerScene> {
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

async function playOut(from: TarokerScene, to: TarokerScene, set: Set, { seat, hand }: Entry<'play'>): Promise<TarokerScene> {
  const isYou = seat === to.you
  const played = hand.cards.map(({ card }) => card)
  const id = handKey(seat, from.players[seat].played.length)
  // The cards as they were in your hand, before they leave it.
  const cards = isYou
    ? hand.cards.flatMap(({ card }): ShowCard[] => {
        const element = fanCard(keyOf(card))
        return element ? [{ element: faceOf(element).cloneNode(true) as HTMLElement, from: poseOf(element), color: isJoker(card) ? WHITE : SUIT_COLORS[card.suit] }] : []
      })
    : []
  let scene: TarokerScene = {
    ...withPlayer(from, seat, (player) => ({ played: [...player.played, hand], handsLeft: player.handsLeft - 1 })),
    hand: isYou ? without(from.hand, played) : from.hand,
    hidden: isYou && level() ? id : undefined,
    note: '',
  }
  set(scene)
  const place = onTable(id)
  if (isYou) {
    await scoreHandShow(hand, cards, () => place, async () => sound.magic())
    scene = { ...scene, hidden: undefined }
    set(scene)
  } else if (place) await quickShow(hand, place.cards, place.label)
  const { score } = from.players[seat]
  await rollScore(seat, score, score + hand.total, isYou)
  scene = withPlayer(scene, seat, () => ({ score: score + hand.total }))
  set(scene)
  return isYou ? drawUp(scene, to, set) : scene
}

/** Your cards spin over to the discard pile, one after another. Of another player's you only see how many. */
async function tossOut(from: TarokerScene, to: TarokerScene, set: Set, { seat, count }: Entry<'discard'>): Promise<TarokerScene> {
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
async function endRound(from: TarokerScene, to: TarokerScene, set: Set): Promise<TarokerScene> {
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
  const marker = hasWon ? [...player.querySelectorAll('.wins .on')].at(-1) : null
  if (!marker) return
  move(marker, [{ translate: `0 ${-7 * stage.u}px`, scale: 2.2, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1, offset: 0.7 }, { translate: `0 ${-0.6 * stage.u}px`, scale: 1.2, offset: 0.85 }, { translate: '0 0', scale: 1 }], 420, { easing: 'ease-in' })
}

