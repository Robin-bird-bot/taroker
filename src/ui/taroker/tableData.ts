import { cardId } from '../../engine/cards'
import { handsFrom, sortCards, type HandId, type HandScore } from '../../games/taroker/hands'
import { DISCARDS_PER_ROUND, HANDS_PER_ROUND, type TarokerView } from '../../games/taroker/rules'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import type { FanCard } from '../table/Fan'
import type { Screen } from '../table/screen'
import { changeText, headline, jokerName, plural, withArticle, type Heading } from './words'

/*
 * Everything a table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`,
 * then name it in the import at the top of `TarokerGame.tsx`.
 */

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
  /** Whose turn it is, or who won once the round is over. */
  isMarked: boolean
  /** Not taking part in this tiebreak. */
  isOut: boolean
}

export interface TableData {
  /** In turn order after you, with you last. */
  players: TablePlayer[]
  /** Who starts, or who discarded how many cards. Empty when there is nothing to say. */
  message: string
  /** Who won, once the round is over. */
  heading: Heading | null
  /** The last thing that happened, for screen readers. */
  spoken: string
  /** The hand on the table that was played last. */
  newest: string
  /** Your cards, sorted. */
  hand: FanCard[]
  /** Every hand the picked cards can make, best first. The chosen one gets played. Never says what it scores. */
  choices: { id: string; name: string; isChosen: boolean }[]
  /** What to show when there are no choices. */
  prompt: { text: string; note: string }
  handsLeft: { left: number; of: number }
  discardsLeft: { left: number; of: number }
  canPlay: boolean
  canDiscard: boolean
  sortedBy: 'rank' | 'suit'
  /** Once the round is over: what the button for going on says, and whether it starts a new game. */
  end: { next: string; isGameOver: boolean } | null
}

export interface TableActions {
  /** Picks a card, or puts it back. */
  pick: (id: string) => void
  /** Chooses another of the hands the picked cards can make. */
  choose: (id: string) => void
  play: () => void
  discard: () => void
  /** Switches between rank and suit. */
  sort: () => void
  /** On to the next round, the tiebreak or another game. */
  next: () => void
  /** Leaves a finished game. */
  leave: () => void
  openMenu: () => void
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
  sortedBy: 'rank' | 'suit'
}

/** By seat: you gold, Ash orange, Vesper teal, Rook pink. */
const COLORS = ['#f2b632', '#e8843c', '#43bfa6', '#e0689f']

/** The hands the picked cards can make, best first, and the one that will be played. */
export function possibleHands(view: TarokerView, { picked, chosen }: Selection): { all: HandScore[]; playing: HandScore | undefined } {
  const all = handsFrom(view.hand.filter((card) => picked.includes(cardId(card))))
  return { all, playing: all.find(({ hand }) => hand === chosen) ?? all[0] }
}

/** `showEnd` is false for a moment after the last hand, so it can be seen before the round is called. */
export function tableData(view: TarokerView, selection: Selection, showEnd: boolean): TableData {
  const count = view.players.length
  const playing = view.phase === 'playing'
  const ended = !playing && showEnd
  const players = view.players.map((_, i): TablePlayer => {
    const seat = (view.you + 1 + i) % count
    const { name, score, wins, played } = view.players[seat]
    return {
      seat, name, score, wins,
      color: COLORS[seat],
      hands: played.map((hand, index) => tableHand(`${seat}-${index}`, hand)),
      isYou: seat === view.you,
      isMarked: playing ? view.turn === seat : ended && (view.champion === null ? view.winners.includes(seat) : view.champion === seat),
      isOut: !view.inRound.includes(seat),
    }
  })
  const you = view.players[view.you]
  const yourTurn = playing && view.turn === view.you
  const { all, playing: playingHand } = possibleHands(view, selection)
  const last = view.log.findLast((entry) => entry.type === 'play')
  const extra = view.tiebreak > 0

  return {
    players,
    message: message(view),
    heading: ended ? headline(view) : null,
    spoken: spoken(view),
    newest: last ? `${last.seat}-${view.players[last.seat].played.length - 1}` : '',
    hand: sortCards(view.hand, selection.sortedBy).map((card) => {
      const item = asItem(card)
      return { id: item.id, item, name: cardName(item), picked: selection.picked.includes(item.id) }
    }),
    choices: ended ? [] : all.map((hand) => ({ id: hand.hand, name: hand.name, isChosen: hand === playingHand })),
    prompt: prompt(view, selection.picked.length, yourTurn, ended),
    handsLeft: { left: you.handsLeft, of: extra ? 1 : HANDS_PER_ROUND },
    discardsLeft: { left: you.discardsLeft, of: extra ? 0 : DISCARDS_PER_ROUND },
    canPlay: yourTurn && all.length > 0,
    canDiscard: yourTurn && selection.picked.length > 0 && you.discardsLeft > 0,
    sortedBy: selection.sortedBy,
    end: ended
      ? { next: view.phase === 'gameOver' ? 'Play again' : view.tiebreakNext ? 'Tiebreak' : 'Next round', isGameOver: view.phase === 'gameOver' }
      : null,
  }
}

function tableHand(id: string, hand: HandScore): TableHand {
  return {
    id,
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

/** A hand's score, line by line and in order: each card, whatever changed the whole hand, then the bonus. */
export function scoreLines(hand: HandScore): ScoreLine[] {
  return [
    ...hand.cards.map(({ card, points, as, changed }, i) => ({
      label: as ? jokerName(as) : cardName(asItem(card)),
      detail: changed ? [changed.from, ...changed.changes.map(changeText)].join(' ') : '',
      points: `${points}`,
      card: i,
    })),
    ...(hand.changes ?? []).map((change) => ({ label: 'Whole hand', detail: changeText(change), points: '', card: null })),
    ...(hand.bonus ? [{ label: `${hand.name} bonus`, detail: '', points: `+${hand.bonus}`, card: null }] : []),
  ]
}

/** Everything that has happened since this round began. */
const thisRound = (view: TarokerView) => view.log.slice(view.log.findLastIndex((entry) => entry.type === 'roundEnd') + 1)

function message(view: TarokerView): string {
  if (view.phase !== 'playing') return ''
  const last = thisRound(view).at(-1)
  if (last?.type === 'discard') return `${view.players[last.seat].name} discarded ${plural(last.count, 'card')}`
  if (last) return ''
  if (view.tiebreak > 0) return 'Tiebreak: one hand each, no discards'
  return `Round ${view.round}. ${view.dealer === view.you ? 'You go' : `${view.players[view.dealer].name} goes`} first`
}

function spoken(view: TarokerView): string {
  const last = thisRound(view).at(-1)
  const said = last?.type === 'play' ? `${view.players[last.seat].name} played ${withArticle(last.hand)} for ${last.hand.total}` : message(view)
  if (view.phase !== 'playing') return headline(view).label
  return `${said}. ${view.turn === view.you ? 'Your turn' : `${view.players[view.turn].name} is thinking`}`
}

function prompt(view: TarokerView, picked: number, yourTurn: boolean, ended: boolean): TableData['prompt'] {
  const say = (text: string, note = '') => ({ text, note })
  if (ended) {
    if (view.phase === 'gameOver') return say('Game over', view.tiebreak > 0 ? 'Decided by a tiebreak' : '')
    if (view.tiebreakNext) return say(view.tiebreak > 0 ? 'Still tied' : 'Round over', 'One more hand each to decide the game')
    return say('Round over', view.winners.length > 1 ? 'Every tied player wins the round' : '')
  }
  if (view.phase !== 'playing') return say('Round over')
  if (picked > 0) return say('Not a hand')
  return say(yourTurn ? 'Pick cards' : `${view.players[view.turn].name}'s turn`)
}
