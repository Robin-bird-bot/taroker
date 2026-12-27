import { cardId, type PlayingCard } from '../../engine/cards'
import { handsFrom, type HandId, type HandScore } from '../../games/taroker/hands'
import { DISCARDS_PER_ROUND, HANDS_PER_ROUND, type TarokerView } from '../../games/taroker/rules'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { FanCard } from '../table/Fan'
import { inOrder } from '../table/order'
import type { LogLine } from '../table/Panel'
import type { EndingInfo } from '../table/Ending'
import type { Screen } from '../table/screen'
import { jokerName, listed, plural, result, signed, sourceName, withArticle } from './words'

/*
 * Everything a table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`,
 * then name it in the import at the top of `TarokerGame.tsx`.
 */

/** What is on the table right now. While something is played out it is a step behind the game. */
export type TarokerScene = TarokerView & {
  /** The first cards of the game are still in the pile. */
  isUndealt?: boolean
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
  /** Which card it is about, counting along the hand. */
  card: number | null
}

export interface TableHand {
  id: string
  name: string
  /** Still being scored, so only its place is there. */
  isHidden: boolean
  score: number
  cards: { item: AnyCard; name: string }[]
  /** Cards played along with it, shown at its right end. Tarots go here, from phase 4. */
  extras: { item: AnyCard; name: string }[]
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
  wins: number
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
  /** Set into the table's top line: "Round 1". The Constellation's name joins it in phase 4. */
  round: string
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
  discards: { item: AnyCard; name: string }[]
  /** Everything that has happened, newest last. */
  log: LogLine[]
  /** Every hand the picked cards can make, best first. The chosen one gets played. Never says what it scores. */
  choices: { id: string; name: string; isChosen: boolean }[]
  /** What to show when there are no choices. */
  prompt: { text: string; note: string }
  handsLeft: { left: number; of: number }
  discardsLeft: { left: number; of: number }
  canPlay: boolean
  canDiscard: boolean
}

/** What can be opened over the table, besides a played hand. */
export type PanelName = 'menu' | 'hands' | 'log' | 'draw' | 'discards'

export interface TableActions {
  /** Picks a card, or puts it back. */
  pick: (id: string) => void
  /** Chooses another of the hands the picked cards can make. */
  choose: (id: string) => void
  play: () => void
  discard: () => void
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

/** What you have done at the table that is not a move yet. */
export interface Selection {
  picked: string[]
  /** The hand you chose, if it is not simply the best one. */
  chosen: HandId | null
}

/** By seat: you gold, Ash orange, Vesper teal, Rook pink. */
export const COLORS = ['#f2b632', '#e8843c', '#43bfa6', '#e0689f']

/** Names a hand on the table: whose it is, and which of theirs. */
export const handKey = (seat: number, index: number) => `${seat}-${index}`

/** The hands the picked cards can make, best first, and the one that will be played. */
export function possibleHands(view: TarokerView, { picked, chosen }: Selection): { all: HandScore[]; playing: HandScore | undefined } {
  const all = handsFrom(view.hand.filter((card) => picked.includes(cardId(card))))
  return { all, playing: all.find(({ hand }) => hand === chosen) ?? all[0] }
}

const face = (card: PlayingCard) => {
  const item = asItem(card)
  return { item, name: cardName(item) }
}

/** `order` is how you keep your hand. While the table is `busy` showing something, nothing on it can be used. */
export function tableData(view: TarokerScene, selection: Selection, order: string[], busy: boolean): TableData {
  const count = view.players.length
  const playing = view.phase === 'playing'
  const players = view.players.map((_, i): TablePlayer => {
    const seat = (view.you + 1 + i) % count
    const { name, score, wins, played } = view.players[seat]
    return {
      seat, name, score, wins,
      color: COLORS[seat],
      hands: played.map((hand, index) => tableHand(handKey(seat, index), hand, view.hidden === handKey(seat, index))),
      isYou: seat === view.you,
      isTurn: playing && view.turn === seat,
      isWinner: !playing && (view.champion === null ? view.winners.includes(seat) : view.champion === seat),
      isOut: !view.inRound.includes(seat),
    }
  })
  const you = view.players[view.you]
  const yourTurn = playing && view.turn === view.you
  const { all, playing: playingHand } = possibleHands(view, selection)
  const newest = newestHand(view)
  const extra = view.tiebreak > 0

  return {
    players,
    round: roundName(view),
    message: view.note ?? message(view),
    ending: ending(view),
    spoken: spoken(view),
    newest,
    hand: inOrder(order, view.hand.map(face).map(({ item, name }) => ({ id: item.id, item, name, picked: selection.picked.includes(item.id) }))),
    drawCount: view.cardsToDraw,
    discards: view.discards.map(face),
    log: logLines(view),
    choices: !playing ? [] : all.map((hand) => ({ id: hand.hand, name: hand.name, isChosen: hand === playingHand })),
    prompt: prompt(view, selection.picked.length, yourTurn, busy),
    handsLeft: { left: you.handsLeft, of: extra ? 1 : HANDS_PER_ROUND },
    discardsLeft: { left: you.discardsLeft, of: extra ? 0 : DISCARDS_PER_ROUND },
    canPlay: !busy && yourTurn && all.length > 0,
    canDiscard: !busy && yourTurn && selection.picked.length > 0 && you.discardsLeft > 0,
  }
}

/** The hand played last. While one is being scored, that is the one. */
function newestHand(view: TarokerScene): string {
  if (view.hidden) return view.hidden
  const last = thisRound(view).findLast((entry) => entry.type === 'play')
  return last ? handKey(last.seat, view.players[last.seat].played.length - 1) : ''
}

function ending(view: TarokerView): EndingInfo | null {
  const { phase, winners, champion, you } = view
  if (phase === 'playing') return null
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

function tableHand(id: string, hand: HandScore, isHidden: boolean): TableHand {
  return {
    id,
    isHidden,
    name: hand.name,
    score: hand.total,
    cards: hand.cards.map(({ card, as }) => {
      const item = asItem(card)
      return { item, name: as ? jokerName(as) : cardName(item) }
    }),
    extras: [],
    lines: scoreLines(hand),
    total: `${hand.total}`,
  }
}

/** A hand's score, line by line and in order: each card with what changed it, what changed the whole hand, the bonus. */
export function scoreLines(hand: HandScore): ScoreLine[] {
  const effects = hand.steps.flatMap((step) => (step.type === 'effect' ? [step] : []))
  const bases = hand.steps.flatMap((step) => (step.type === 'card' ? [step.points] : []))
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
    ...effects.filter((effect) => effect.hand).map((effect) => ({ label: sourceName(effect.by), detail: '', points: signed(effect.hand), card: null })),
    ...hand.steps.flatMap((step) => (step.type === 'bonus' ? [{ label: `${hand.name} bonus`, detail: '', points: signed(step.points), card: null }] : [])),
  ]
}

/** Everything that has happened since this round began. */
const thisRound = (view: TarokerView) => view.log.slice(view.log.findLastIndex((entry) => entry.type === 'roundEnd') + 1)

const roundName = (view: TarokerView) => (view.tiebreak > 0 ? 'Tiebreak' : `Round ${view.round}`)

function message(view: TarokerView): string {
  if (view.phase !== 'playing') return ''
  const last = thisRound(view).at(-1)
  if (last?.type === 'discard') return `${view.players[last.seat].name} discarded ${plural(last.count, 'card')}`
  return !last && view.tiebreak > 0 ? 'One hand each, no discards' : ''
}

/** What the log says. Discards are face down, so it only ever says how many. */
function logLines(view: TarokerView): LogLine[] {
  const who = (seat: number) => ({ name: view.players[seat].name, color: COLORS[seat] })
  const lines: LogLine[] = []
  let round = 0
  let isNew = true
  let isTiebreak = false
  const start = (next: number) => {
    // A tiebreak belongs to the round that ended in a tie, so its number does not go up.
    isTiebreak = next === round
    lines.push({ text: isTiebreak ? 'Tiebreak' : `Round ${next}`, isHeading: true })
    round = next
    isNew = false
  }
  for (const entry of view.log) {
    if (entry.type === 'roundEnd') {
      const what = isTiebreak ? 'the tiebreak' : 'the round'
      const names = entry.winners.map((seat) => view.players[seat].name)
      if (names.length === 1) lines.push({ who: who(entry.winners[0]), text: `won ${what}` })
      else lines.push({ text: `${listed(names)} tied ${what}` })
      isNew = true
      continue
    }
    if (isNew) start(entry.round)
    lines.push({
      who: who(entry.seat),
      text: entry.type === 'play' ? `played ${withArticle(entry.hand)}: ${entry.hand.total}` : `discarded ${plural(entry.count, 'card')}`,
    })
  }
  if (isNew && view.phase === 'playing') start(view.round)
  if (view.champion !== null) lines.push({ who: who(view.champion), text: 'won the game' })
  return lines
}

function spoken(view: TarokerView): string {
  const last = thisRound(view).at(-1)
  const first = `${roundName(view)}. ${view.dealer === view.you ? 'You go' : `${view.players[view.dealer].name} goes`} first`
  const said = last?.type === 'play' ? `${view.players[last.seat].name} played ${withArticle(last.hand)} for ${last.hand.total}` : last ? message(view) : first
  if (view.phase !== 'playing') return result(view)
  return `${said}. ${view.turn === view.you ? 'Your turn' : `${view.players[view.turn].name} is thinking`}`
}

function prompt(view: TarokerView, picked: number, yourTurn: boolean, busy: boolean): TableData['prompt'] {
  const say = (text: string, note = '') => ({ text, note })
  if (view.phase !== 'playing') return say('')
  if (picked > 0) return say('Not a hand')
  if (yourTurn && busy) return say('')
  return say(yourTurn ? 'Pick cards' : `${view.players[view.turn].name}'s turn`)
}
