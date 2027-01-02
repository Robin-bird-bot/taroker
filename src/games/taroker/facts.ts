import { count, once, type Facts, type RoundFacts } from '../../engine/facts'
import type { Seat } from '../../engine/turns'
import { hasAltar } from './settings'
import { ritualOf, tarotOf, type Active, type RitualId, type TarokerState } from './state'
import { turnOrder } from './tasks'
import { themeOf } from './themes'
import { fullScore, tableHands } from './view'

/*
 * What a player did in a round of Taroker. The names of what is counted:
 * - `points`: their score of the round. `hand`: that of their best hand
 * - `hand:flush` and so on: hands of this kind they played, as they were called then
 * - `tarots` and `rituals`: how many of them they played. `theme:fiery` and so on: Tarots of this Burden
 * - `burden:fiery` and so on: 1 if they still had this Burden at the end of the round
 * - `discards`: discard turns they took. `inTurn`: the most hands they played in one turn
 * And what was true: `first` or `last` in the order of turns, `burden` when they had one.
 */

const allOf = ({ id, with: other }: Pick<Active, 'id' | 'with'>): RitualId[] => [id, ...(other ? allOf(other) : [])]

/** The round that has just ended, for one of those who played in it. Null when none has, or they were not in it. */
export function roundFacts(state: TarokerState, seat: Seat): RoundFacts | null {
  const { log, players, round, tiebreak, inRound, winners } = state
  if ((state.phase !== 'roundEnd' && state.phase !== 'gameOver') || !inRound.includes(seat)) return null
  const player = players[seat]
  const lines = log.slice(log.findLastIndex(({ type }) => type === 'round'))
  const did: Facts['did'] = {}
  const turns = new Map<number, number>()
  const tarots: string[] = []
  const placed: RitualId[] = []
  const back: RitualId[] = []
  for (const line of lines) {
    if (!('seat' in line) || line.seat !== seat) continue
    if (line.type === 'play') {
      count(did, `hand:${line.hand.hand}`)
      tarots.push(...line.hand.tarots.filter(({ by }) => by === seat).map(({ tarot }) => tarot))
      if (line.turn !== undefined) turns.set(line.turn, (turns.get(line.turn) ?? 0) + 1)
    } else if (line.type === 'tarot') tarots.push(tarotOf(line.tarot))
    else if (line.type === 'discard') count(did, 'discards')
    else if (line.type === 'ritual' && line.did === 'placed') {
      placed.push(line.ritual, ...(line.with === undefined ? [] : [line.with]), ...(line.via === undefined ? [] : [line.via]))
    } else if (line.type === 'ritual' && line.did === 'back') {
      back.push(line.ritual, ...(line.with === undefined ? [] : [line.with]))
    }
  }
  // A Ritual that went back to the hand because it had nothing to do has not been used.
  for (const id of back) if (placed.includes(id)) placed.splice(placed.lastIndexOf(id), 1)
  const used = [...placed, ...player.active.flatMap(allOf)]
  count(did, 'rituals', placed.length)
  count(did, 'tarots', tarots.length)
  for (const tarot of tarots) {
    const theme = themeOf(tarot as Parameters<typeof themeOf>[0])
    if (theme) count(did, `theme:${theme}`)
  }
  for (const { id } of player.burdens) count(did, `burden:${id}`)
  count(did, 'inTurn', Math.max(0, ...turns.values()))

  const hands = tableHands(player, state)
  const top = hands.toSorted((a, b) => b.total - a.total)[0]
  count(did, 'points', fullScore(player, hands))
  count(did, 'hand', top?.total ?? 0)
  const order = turnOrder(state)
  const on = top && (top.tarots.find(({ by }) => by === seat) ?? top.tarots[0])
  return {
    key: `${round}.${tiebreak}`,
    against: inRound.filter((each) => each !== seat),
    won: tiebreak > 0 ? null : winners.includes(seat),
    used: { tarot: once(tarots), ritual: once(used.map(ritualOf)).map(String), hand: once(Object.keys(did).flatMap((name) => (name.startsWith('hand:') ? [name.slice(5)] : []))) },
    did,
    was: [...(order[0] === seat ? ['first'] : []), ...(order.at(-1) === seat ? ['last'] : []), ...(player.burdens.length > 0 ? ['burden'] : []), used.length > 0 ? 'ritual' : 'noRitual', ...(hasAltar(state.settings) ? [] : ['ritualsOff'])],
    ...(top && { best: { hand: top.hand, ...(on && { tarot: on.tarot }) } }),
  }
}
