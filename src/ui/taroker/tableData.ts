import { cardId } from '../../engine/cards'
import { scoreHand, sortCards, type HandScore } from '../../games/taroker/hands'
import type { TarokerView } from '../../games/taroker/rules'
import { asItem, cardName, type AnyCard } from '../cards/catalogue'
import { jokerNotes, plural, sum, withArticle } from './words'

/*
 * Everything a table layout needs, worked out in advance. A layout only draws `data` and calls `actions`.
 * To change the layout, write a new component in `layouts/` that takes `TableProps`,
 * then name it in the import at the top of `TarokerGame.tsx`.
 */

export interface TablePlayer {
  seat: number
  name: string
  score: number
  wins: number
  handsLeft: number
  discardsLeft: number
  cardsInHand: number
  isYou: boolean
  isDealer: boolean
  isTurn: boolean
  /** Not taking part in this tiebreak. */
  isOut: boolean
}

export interface TableCard {
  id: string
  item: AnyCard
  /** For screen readers: "Queen of Cups". */
  name: string
  picked: boolean
}

export interface TableData {
  /** In turn order after you, with you last. */
  players: TablePlayer[]
  you: TablePlayer
  /** What to say while nobody has played a hand yet: "Round 1. Ash deals and goes first". */
  opening: string
  /** The last hand anyone played: "Rook played a Flush", "39 + 5", 44. The sum is empty when there is no bonus. */
  last: { id: number; text: string; sum: string; hand: HandScore } | null
  /** Who discarded, and whose turn it is. */
  news: string
  /** Your cards, sorted. */
  hand: TableCard[]
  /** What you have picked, or whose turn it is when nothing is picked. The total is null when it is not a hand. */
  selection: { title: string; detail: string; total: number | null; jokers: string[] }
  canPlay: boolean
  canDiscard: boolean
  sortedBy: 'rank' | 'suit'
}

export interface TableActions {
  /** Picks a card, or puts it back. */
  pick: (id: string) => void
  play: () => void
  discard: () => void
  /** Switches between rank and suit. */
  sort: () => void
  openMenu: () => void
  /** Shows the hands a player has played this round. */
  openPlayer: (seat: number) => void
}

export interface TableProps {
  data: TableData
  actions: TableActions
  /** Something is on top of the table, so nothing on it can be used. */
  covered: boolean
}

export function tableData(view: TarokerView, picked: string[], sortedBy: 'rank' | 'suit'): TableData {
  const count = view.players.length
  const players = view.players.map((_, i): TablePlayer => {
    const seat = (view.you + 1 + i) % count
    const { name, score, wins, handsLeft, discardsLeft, cardsInHand } = view.players[seat]
    return {
      seat, name, score, wins, handsLeft, discardsLeft, cardsInHand,
      isYou: seat === view.you,
      isDealer: seat === view.dealer,
      isTurn: view.phase === 'playing' && view.turn === seat,
      isOut: !view.inRound.includes(seat),
    }
  })
  const you = players[count - 1]
  const cards = sortCards(view.hand, sortedBy)
  const chosen = cards.filter((card) => picked.includes(cardId(card)))
  const score = scoreHand(chosen)

  return {
    players,
    you,
    opening: opening(view, you.isDealer),
    last: lastHand(view),
    news: news(view, you.isTurn),
    hand: cards.map((card) => {
      const item = asItem(card)
      return { id: item.id, item, name: cardName(item), picked: picked.includes(item.id) }
    }),
    selection: selection(view, you, chosen.length, score),
    canPlay: you.isTurn && score !== null,
    canDiscard: you.isTurn && chosen.length > 0 && you.discardsLeft > 0,
    sortedBy,
  }
}

function opening(view: TarokerView, youDeal: boolean): string {
  if (view.tiebreak > 0) return 'Tiebreak: one hand each, no discards'
  return `Round ${view.round}. ${youDeal ? 'You deal and go' : `${view.players[view.dealer].name} deals and goes`} first`
}

function lastHand(view: TarokerView): TableData['last'] {
  // Between rounds, the hands on show are the ones just played.
  const from = view.phase === 'playing' ? view.log.findLastIndex((entry) => entry.type === 'roundEnd') + 1 : 0
  const id = view.log.findLastIndex((entry, i) => i >= from && entry.type === 'play')
  const entry = view.log[id]
  if (entry?.type !== 'play') return null
  const { hand } = entry
  return { id, text: `${view.players[entry.seat].name} played ${withArticle(hand)}`, sum: hand.bonus ? sum(hand) : '', hand }
}

function news(view: TarokerView, yourTurn: boolean): string {
  if (view.phase !== 'playing') return ''
  const last = view.log.at(-1)
  const said = last?.type === 'discard' ? `${view.players[last.seat].name} discarded ${plural(last.count, 'card')}. ` : ''
  return said + (yourTurn ? 'Your turn' : `${view.players[view.turn].name} is thinking`)
}

function selection(view: TarokerView, you: TablePlayer, picked: number, score: HandScore | null): TableData['selection'] {
  const say = (title: string, detail = '') => ({ title, detail, total: null, jokers: [] })
  if (score) {
    return { title: score.name, detail: score.bonus ? sum(score) : 'No bonus', total: score.total, jokers: jokerNotes(score) }
  }
  if (picked > 0) {
    return say('Not a hand', you.discardsLeft > 0 ? `You can still discard ${picked === 1 ? 'it' : 'these'}` : '')
  }
  if (view.phase !== 'playing') return say(view.tiebreak > 0 ? 'Tiebreak over' : 'Round over')
  if (!you.isTurn) return say(`${view.players[view.turn].name}'s turn`)
  return say('Your turn', you.discardsLeft > 0 ? 'Pick cards to play or discard' : 'Pick cards to play')
}
