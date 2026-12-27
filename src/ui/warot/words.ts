import type { LogEntry } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/rules'
import { fight } from '../../games/warot/cards'
import type { PlayingCard } from '../../engine/cards'
import { playingCardName } from '../cards/catalogue'
import type { LogLine } from '../table/Panel'

/** By seat: you gold, Ash orange, as in Taroker. */
export const COLORS = ['#f2b632', '#e8843c']

const LANE = ['left', 'middle', 'right']
const inLane = (lane: number) => `in the ${LANE[lane]} lane`
/** "a Joker", "the 3 of Cups". */
const named = (card: PlayingCard) => (/Joker/.test(playingCardName(card)) ? 'a Joker' : `the ${playingCardName(card)}`)

/** What using a card is called in the log. It never says what a card became. */
const USED: Record<string, (lane: number) => string> = {
  joker: () => 'used a Joker',
  two: (lane) => `used a 2 ${inLane(lane)}`,
}

function says(view: WarotView, entry: Exclude<LogEntry, { type: 'round' }>): LogLine {
  const who = (seat: number) => ({ name: view.players[seat].name, color: COLORS[seat] })
  switch (entry.type) {
    case 'draw':
      return { who: who(entry.seat), text: 'drew a card' }
    case 'play':
      return { who: who(entry.seat), text: `put a card ${inLane(entry.lane)}` }
    case 'attack': {
      const { seat, tie, lost } = entry
      if (tie) {
        const what = tie === 'stay' ? 'both stayed' : `both died: ${lost.map(({ card }) => playingCardName(card)).join(' and ')}`
        return { who: who(seat), text: `attacked. A tie, ${what}` }
      }
      const loser = view.players[lost[0].seat].name
      return { who: who(seat), text: `attacked. ${loser} lost ${named(lost[0].card)}` }
    }
    case 'ability':
      return { who: who(entry.seat), text: USED[entry.ability]?.(entry.lane) ?? `used a card ${inLane(entry.lane)}` }
    case 'roundEnd':
      return entry.winner === null ? { text: 'Nobody won the round' } : { who: who(entry.winner), text: 'won the round' }
  }
}

/** The log. Only cards that were lost are named, never one that is face down. */
export function logLines(view: WarotView): LogLine[] {
  const lines = view.log.flatMap((entry): LogLine[] =>
    entry.type === 'round'
      ? [
          { text: `Round ${entry.round}`, isHeading: true },
          { who: { name: view.players[entry.first].name, color: COLORS[entry.first] }, text: entry.first === view.you ? 'go first' : 'goes first' },
        ]
      : [says(view, entry)],
  )
  if (view.phase !== 'gameOver') return lines
  return [
    ...lines,
    view.champion === null ? { text: 'The game is a draw' } : { who: { name: view.players[view.champion].name, color: COLORS[view.champion] }, text: 'won the game' },
  ]
}

/** What just happened between two cards: "Jack of Wands beats 3 of Swords". */
export function fightText(view: WarotView): string {
  const { pending } = view
  if (pending?.type === 'tie') return 'A tie'
  if (pending?.type !== 'look' || pending.why !== 'fight') return ''
  const [attacker, defender] = pending.shown
  // You have seen them already, and the other player has not.
  if (!attacker || !defender) return ''
  const winner = fight(attacker.card, defender.card)
  if (winner === 'tie') return attacker.lost ? 'A tie, both died' : 'A tie, both stayed'
  const [won, lost] = winner === 'attacker' ? [attacker, defender] : [defender, attacker]
  return `${playingCardName(won.card)} beats ${playingCardName(lost.card)}`
}

/** Why the round or the game is over. */
export function endReason({ winner, champion, phase, players, you }: WarotView): string {
  const has = (seat: number, what: string) => `${players[seat].name} ${seat === you ? 'have' : 'has'} ${what}`
  if (phase === 'gameOver') return champion === null ? 'Both sides are out of cards' : has(1 - champion, 'no cards left')
  return winner === null ? 'Both sides lost their last card' : has(1 - winner, 'no cards in play')
}
