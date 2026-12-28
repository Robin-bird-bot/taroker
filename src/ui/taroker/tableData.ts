import type { PlayingCard } from '../../engine/cards'
import { keyOf, type TableCard } from '../../games/taroker/cards'
import type { HandScore } from '../../games/taroker/scoring'
import { changeInHand, stepPoints } from '../../games/taroker/scoring'
import { tarotOf, type HeldTarot, type TableHand as PlayedHand } from '../../games/taroker/state'
import { TAROTS } from '../../games/taroker/tarots'
import type { TarokerView } from '../../games/taroker/view'
import { constellation } from '../../games/taroker/constellations'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { EndingInfo } from '../table/Ending'
import type { FanCard } from '../table/Fan'
import { inOrder } from '../table/order'
import type { LogLine } from '../table/Panel'
import type { Screen } from '../table/screen'
import { COLORS } from './colors'
import { pickedCards, planFor, possibleHands, type Plan, type Selection } from './picks'
import { logLines, message, roundName, spoken, thisRound } from './said'
import { jokerName, rankWord, result, signed, skyCard, sourceName, tarotCard, tarotName, type SkyInfo } from './words'

/*
 * Everything a table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`,
 * then name it in the import at the top of `TarokerGame.tsx`.
 */

/** What is on the table right now. While something is played out it is a step behind the game. */
export type TarokerScene = TarokerView & {
  /** The first cards of the game are still in the pile. */
  isUndealt?: boolean
  /** This round's Constellation has not been revealed yet. */
  isSkyHidden?: boolean
  /** A hand that is in its column but not to be seen yet, because it is still being scored. */
  hidden?: string
  /** Said in place of what happened last. */
  note?: string
}

/** One line of a hand's score: "9 of Wands", "9 +3 The Star", 12. */
export interface ScoreLine {
  label: string
  /** What changed it, or what a Tarot does. */
  detail: string
  points: string
  /** Which card it is about, counting along the hand and then the Tarots beside it. */
  card: number | null
}

/** A card with a name nothing else on the table has. */
export interface NamedCard {
  id: string
  item: AnyCard
  /** For screen readers: "Queen of Cups". */
  name: string
}

export interface TableHand {
  id: string
  name: string
  /** Still being scored, so only its place is there. */
  isHidden: boolean
  score: number
  /** Above 0 when it has gained since it was played, below 0 when it has lost. */
  mood: number
  cards: NamedCard[]
  /** Shown at its right end: the Tarots on it, then the face cards The Devil burned. */
  extras: (NamedCard & { isBurned?: boolean })[]
  /** How it scored, in order. */
  lines: ScoreLine[]
  total: string
}

export interface TablePlayer {
  seat: number
  name: string
  /** Each player has their own colour, on their portrait and their hands. */
  color: string
  score: number
  /** The Constellations they won, one for each round. */
  won: SkyInfo[]
  hands: TableHand[]
  isYou: boolean
  isTurn: boolean
  /** Won the round or game that just ended. */
  isWinner: boolean
  /** Not taking part in this tiebreak. */
  isOut: boolean
}

export interface TableData {
  /** In turn order after you, with you last. */
  players: TablePlayer[]
  /** Set into the table's top line, before the Constellation's name: "Round 1". */
  round: string
  /** This round's Constellation. Null until it has been revealed. */
  sky: SkyInfo | null
  /** Who discarded how many cards. Empty when there is nothing to say. */
  message: string
  /** Set once the round or the game is over. */
  ending: EndingInfo | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  /** The hand on the table that was played last. */
  newest: string
  /** Your cards, in the order you keep them. */
  hand: FanCard[]
  /** How many cards you have left to draw. */
  drawCount: number
  /** Your discard pile, newest last. */
  discards: NamedCard[]
  /** Everything that has happened, newest last. */
  log: LogLine[]
  /** Every hand the picked cards can make, best first. The chosen one gets played. Never says what it scores. */
  choices: { id: string; name: string; isChosen: boolean }[]
  /** What to show when there are no choices, and a small line under either. `isDim` when it is only a hint. */
  prompt: { text: string; note: string; isDim: boolean }
  /** What the picked Tarot can be put on: hands by their id, players as "seat-1". Null when nothing is being aimed. */
  aiming: { tarot: string; targets: string[] } | null
  /** Tarots in your fan that can be dragged out over the table right now. */
  aimable: string[]
  /** Something a Tarot is asking you to pick. */
  choice: TableChoice | null
  handsLeft: { left: number; of: number }
  discardsLeft: { left: number; of: number }
  canPlay: boolean
  canDiscard: boolean
  /** Something is being shown, so nothing can be used until it is over. */
  isBusy: boolean
}

/** Cards to pick from, over the darkened table. */
export interface TableChoice {
  tarot: string
  /** For screen readers. */
  label: string
  cards: NamedCard[]
  /** `one`: a click takes a card. `any`: a click crosses one out, and Done finishes. */
  pick: 'one' | 'any'
  /** The most in one row, if there is a limit. */
  perRow?: number
}

/** What can be opened over the table, besides a played hand. */
export type PanelName = 'menu' | 'sky' | 'test' | 'hands' | 'log' | 'draw' | 'discards'

export interface TableActions {
  /** Picks a card, or puts it back. */
  pick: (id: string) => void
  /** Chooses another of the hands the picked cards can make. */
  choose: (id: string) => void
  play: () => void
  discard: () => void
  /** Puts a Tarot on something it can go on. Left out, that is the picked one. */
  aim: (target: string, tarot?: string) => void
  /** A Tarot is being dragged out over the table, or no longer is. */
  hold: (tarot: string | null) => void
  /** Answers what a Tarot asked: the card taken, or every card crossed out. */
  answer: (cards: string[]) => void
  /** Keeps your cards in a new order. Not a move in the game. */
  arrange: (ids: string[]) => void
  /** On to the next round, the tiebreak or another game. */
  next: () => void
  openPanel: (panel: PanelName) => void
  /** Shows a played hand up close. */
  openHand: (id: string) => void
}

export interface TableProps {
  data: TableData
  actions: TableActions
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
  screen: Screen
}

/** Names a hand on the table: whose it is, and which of theirs. */
export const handKey = (seat: number, index: number) => `${seat}-${index}`

/** Names a player that can be aimed at. */
export const seatKey = (seat: number) => `seat-${seat}`

const face = (card: TableCard): NamedCard => {
  const item = asItem(card)
  return { id: keyOf(card), item, name: cardName(item) }
}
const tarotFace = (id: HeldTarot): Pick<NamedCard, 'item' | 'name'> => ({ item: { kind: 'tarot', id: tarotOf(id), tarot: tarotCard(id) }, name: tarotName(id) })

/** `order` is how you keep your hand. While the table is `busy` showing something, nothing on it can be used. */
export function tableData(view: TarokerScene, selection: Selection, order: string[], busy: boolean): TableData {
  const count = view.players.length
  const playing = view.phase === 'playing'
  const isOver = view.phase === 'roundEnd' || view.phase === 'gameOver'
  const players = view.players.map((_, i): TablePlayer => {
    const seat = (view.you + 1 + i) % count
    const { name, score, constellations, played } = view.players[seat]
    return {
      seat, name, score,
      won: constellations.map(skyCard),
      color: COLORS[seat],
      hands: played.map((hand, index) => tableHand(view, seat, index, hand)),
      isYou: seat === view.you,
      isTurn: !isOver && view.turn === seat,
      isWinner: isOver && (view.champion === null ? view.winners.includes(seat) : view.champion === seat),
      isOut: !view.inRound.includes(seat),
    }
  })
  const you = view.players[view.you]
  const yourTurn = playing && view.turn === view.you && !view.pending
  const ready = yourTurn && !busy
  const plan = planFor(view, selection)
  const cards = pickedCards(view, selection)
  const { all, playing: playingHand } = possibleHands(view, selection)
  const isTarotOnly = plan.alone !== null || plan.aimed !== null
  const noTarots = constellation(view.constellation).noTarots === true && !view.isSkyHidden
  const isPicked = (id: string) => selection.picked.includes(id)

  return {
    players,
    round: roundName(view),
    sky: view.isSkyHidden ? null : skyCard(view.constellation),
    message: view.note ?? message(view),
    ending: ending(view),
    spoken: spoken(view),
    newest: newestHand(view),
    hand: inOrder(order, [
      ...view.hand.map((card): FanCard => ({ ...face(card), picked: isPicked(keyOf(card)), chip: view.isSkyHidden ? 0 : changeInHand(card, view.constellation) })),
      ...view.tarots.map((id): FanCard => ({ ...tarotFace(id), id, picked: isPicked(id), special: true, isMuted: noTarots })),
    ]),
    drawCount: you.cardsToDraw,
    discards: view.discards.map(face),
    log: logLines(view),
    choices: !playing || isTarotOnly ? [] : all.map((hand) => ({ id: hand.hand, name: hand.name, isChosen: hand === playingHand })),
    prompt: prompt(view, plan, cards.length, busy),
    aiming: ready && plan.aimed ? { tarot: plan.aimed.tarot, targets: [...plan.aimed.hands.map(({ seat, hand }) => handKey(seat, hand)), ...plan.aimed.players.map(seatKey)] } : null,
    aimable: ready && !noTarots ? view.tarots.filter((id) => TAROTS[tarotOf(id)].play !== 'alone') : [],
    choice: choice(view),
    handsLeft: { left: you.handsLeft, of: view.handsPerRound },
    discardsLeft: { left: you.discardsLeft, of: view.discardsPerRound },
    canPlay: ready && !plan.problem && (plan.alone !== null || (!plan.aimed && all.length > 0)),
    // With nothing left to hold, discarding nothing is the only way on.
    canDiscard: ready && !isTarotOnly && plan.along.length === 0 && (view.hand.length === 0 || (cards.length > 0 && you.discardsLeft > 0)),
    isBusy: busy,
  }
}

/** What a Tarot is asking you. Nobody sees what another player is choosing from. */
function choice(view: TarokerView): TableChoice | null {
  const { pending } = view
  if (pending?.seat !== view.you || pending.type === 'pick') return null
  const { tarot } = pending
  if (pending.type === 'rank') {
    // One card stands for all of its rank, highest first.
    const cards = pending.ranks.map((rank) => ({ ...face(view.hand.find((card) => 'rank' in card && card.rank === rank)!), name: rankWord(rank, 2) }))
    return { tarot, label: `${tarotName(tarot)}: pick a rank`, cards: cards.reverse(), pick: 'one' }
  }
  const what = pending.pick === 'keep-one' ? 'pick a card to keep' : 'cross out cards to discard'
  return {
    tarot,
    label: `${tarotName(tarot)}: ${what}`,
    cards: pending.cards.map(face),
    pick: pending.pick === 'keep-one' ? 'one' : 'any',
    ...(tarot === 'high-priestess' && { perRow: 3 }),
  }
}

/** The hand played or changed last. While one is being scored, that is the one. */
function newestHand(view: TarokerScene): string {
  if (view.hidden) return view.hidden
  const at = view.log.length - 1
  for (const [seat, { played }] of view.players.entries()) {
    const index = played.findIndex(({ tarots }) => tarots.some((tarot) => tarot.at === at))
    if (index >= 0) return handKey(seat, index)
  }
  const last = thisRound(view).findLast((entry) => entry.type === 'play')
  return last ? handKey(last.seat, view.players[last.seat].played.length - 1) : ''
}

function ending(view: TarokerView): EndingInfo | null {
  const { phase, winners, champion, you } = view
  if (phase === 'playing' || phase === 'rituals') return null
  const isGame = phase === 'gameOver'
  if (isGame) return { won: champion === you, isGame, note: champion === you ? '' : result(view) }
  const isShared = winners.length > 1
  const note = [
    (isShared || !winners.includes(you)) && result(view),
    view.tiebreakNext ? 'One more hand each to decide the game' : isShared && 'Every tied player wins the round',
  ]
  // A tiebreak that ends in another tie has no winner yet.
  return { won: view.tiebreak > 0 ? null : winners.includes(you), isGame, note: note.filter(Boolean).join('. ') }
}

function tableHand(view: TarokerScene, seat: number, index: number, hand: PlayedHand): TableHand {
  const id = handKey(seat, index)
  const asPlayed = thisRound(view).filter((entry) => entry.type === 'play' && entry.seat === seat)[index]
  return {
    id,
    isHidden: view.hidden === id,
    name: hand.name,
    score: hand.total,
    mood: asPlayed?.type === 'play' ? hand.total - asPlayed.hand.total : 0,
    cards: hand.cards.map(({ card, as }) => ({ ...face(card), ...(as && { name: jokerName(as) }) })),
    extras: [
      ...hand.tarots.map(({ tarot, at }) => ({ ...tarotFace(tarot), id: `${tarot}-${at}` })),
      ...hand.tarots.flatMap(({ cards }) => cards.map((card) => ({ ...face(card), name: `${cardName(asItem(card as PlayingCard))}, burned`, isBurned: true }))),
    ],
    lines: scoreLines(hand),
    total: `${hand.total}`,
  }
}

/**
 * A hand's score, line by line: each card with what changed it, each Tarot with its text and what it did to the
 * whole hand, then the Constellation and the bonus.
 */
export function scoreLines(hand: HandScore & Partial<Pick<PlayedHand, 'tarots'>>): ScoreLine[] {
  const effects = hand.steps.flatMap((step) => (step.type === 'effect' ? [step] : []))
  const bases = hand.steps.flatMap((step) => (step.type === 'card' ? [step.points] : []))
  const whole = effects.filter((effect) => effect.hand)
  const tarots = (hand.tarots ?? []).map(({ tarot }, i): ScoreLine => {
    // Two players can put the same Tarot on one hand. Each takes its own step.
    const step = whole.findIndex(({ by }) => by.id === tarot)
    const change = step < 0 ? 0 : stepPoints(whole.splice(step, 1)[0])
    return { label: tarotName(tarot), detail: tarotCard(tarot).short, points: change ? signed(change) : '', card: hand.cards.length + i }
  })
  return [
    ...hand.cards.map(({ card, as }, i) => {
      const changes = effects.filter(({ cards }) => cards[i])
      return {
        label: as ? jokerName(as) : cardName(asItem(card)),
        detail: changes.length > 0 ? [bases[i], ...changes.map(({ by, cards }) => `${signed(cards[i])} ${sourceName(by)}`)].join(' ') : '',
        points: `${changes.reduce((sum, { cards }) => sum + cards[i], bases[i])}`,
        card: i,
      }
    }),
    ...tarots,
    ...whole.map((effect) => ({ label: sourceName(effect.by), detail: '', points: signed(effect.hand), card: null })),
    ...hand.steps.flatMap((step) => (step.type === 'bonus' ? [{ label: `${hand.name} bonus`, detail: '', points: signed(step.points), card: null }] : [])),
  ]
}

function prompt(view: TarokerView, plan: Plan, cards: number, busy: boolean): TableData['prompt'] {
  const yourTurn = view.turn === view.you
  const say = (text: string, note = '', isDim = true) => ({ text, note, isDim })
  if (view.phase !== 'playing') return say('')
  const tarot = plan.alone ?? plan.aimed?.tarot
  if (tarot) return say(tarotName(tarot), yourTurn && !busy ? (plan.problem ?? '') : '', false)
  const along = plan.along.length > 0 ? `with ${plan.along.map(tarotName).join(', ')}` : ''
  const note = plan.problem && yourTurn && !busy && cards > 0 ? plan.problem : along
  if (cards > 0 || along) return say('Not a hand', note)
  if (yourTurn && (busy || view.pending)) return say('')
  if (yourTurn && view.hand.length === 0) return say('No cards left', 'Discard to pass')
  return say(yourTurn ? 'Pick cards' : `${view.players[view.turn].name}'s turn`)
}
