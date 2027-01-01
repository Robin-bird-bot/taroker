import { isJoker, type PlayingCard } from '../../engine/cards'
import type { FightEntry, Shown, Side } from '../../games/warot/log'
import type { Spared } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import { playingCardName } from '../cards/catalogue'

const LANE_NAMES = ['left', 'middle', 'right']
/** "left lane". With four lanes there is no middle, so they are numbered. */
export const laneName = (lane: number, count: number) => (count === 3 ? `${LANE_NAMES[lane]} lane` : `lane ${lane + 1}`)

/** "a Joker", "the 3 of Cups". */
export const theCard = (card: PlayingCard | null) => (card === null ? 'a Hidden card' : isJoker(card) ? 'a Joker' : `the ${playingCardName(card)}`)
export const capital = (text: string) => text && text[0].toUpperCase() + text.slice(1)

/** The last thing that turned cards up: a fight, Death, or a Time Bomb. */
export const lastShown = (view: WarotView) => view.log.findLast((entry) => entry.type === 'fight' || entry.type === 'reaped' || entry.type === 'blast')

/**
 * What just happened between two cards: "Jack of Wands beats 3 of Swords". The log has already forgotten a card
 * that lived, but while the two are `shown` its name is there to read.
 */
export function fightText({ winner, sides, shield, tie, how }: FightEntry, { shown = [], spared }: { shown?: Shown[]; spared?: Spared } = {}): string {
  if (shield?.ice) return 'The ice broke'
  if (shield) return shield.broke ? 'The shield broke' : 'The shield held'
  if (spared === 'missed') return 'The attack missed'
  if (spared === 'tie') return 'A tie, both stayed'
  if (tie || winner === 'tie') return tie === 'die' ? 'A tie, both died' : 'A tie, both stayed'
  const name = ({ seat, lane, card, again }: Side) => {
    const face = card ?? shown.find((up) => up.seat === seat && up.lane === lane)?.card
    return face ? playingCardName(face) : again && shown.length === 0 ? 'a face-down card' : 'a Hidden card'
  }
  const [attacker, defender] = how === 'lash-out' ? ['Lash Out', name(sides[1])] : sides.map(name)
  if (winner === null) return capital(spared === 'cautious' ? `${attacker} cannot kill ${defender}` : 'Both cards stayed')
  return capital(winner === 'attacker' ? `${attacker} beats ${defender}` : `${defender} beats ${attacker}`)
}

/** Whether this is your own seat. Whoever only watches has none. */
export const isYours = ({ you, watching }: WarotView, seat: number) => seat === you && !watching

/** Why a round ended that nobody lost. */
export const DRAWS = { asked: 'A draw. You both keep your hands', quiet: 'Nobody could win it' }

/** Why the round or the game is over. */
export function endReason(view: WarotView): string {
  const { winner, champion, phase, players, log } = view
  const has = (seat: number, what: string) => `${players[seat].name} ${isYours(view, seat) ? 'have' : 'has'} ${what}`
  if (phase === 'gameOver') return champion === null ? 'Both sides are out of cards' : has(1 - champion, 'no cards left')
  const last = log.findLast((entry) => entry.type === 'roundEnd')
  if (last?.draw) return DRAWS[last.draw]
  return winner === null ? 'Both sides lost their last card' : has(1 - winner, 'no cards in play')
}
