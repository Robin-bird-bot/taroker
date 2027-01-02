import { PERKS } from '../../data'
import { isJoker, type PlayingCard, type Suit } from '../../engine/cards'
import { count, once, type Facts, type RoundFacts } from '../../engine/facts'
import type { Seat } from '../../engine/turns'
import { goodsOf } from './goods'
import type { LogEntry, Shown } from './log'
import { cardsLeft } from './rounds'
import { other, type WarotState } from './state'

/*
 * What a player did in a round of Warot. The names of what is counted:
 * - `beaten`: rival cards that died in a fight which one of their cards won. `killed:cups` and so on: rival cards that died in
 *   a fight with a card of this suit, also when both died. `kings`: Kings that were beaten. `ace`: Kings beaten by an Ace
 * - `kills`: every rival card that they killed: in a fight, or with a spell, a bomb or the Death Tarot. `royals`: the Kings and
 *   Queens among them
 * - `streak`: the most that were beaten by one and the same card
 * - `lost`: cards of their own that went to the discard pile. `left`: how many they had at the end
 * - `turns`: turns of the round, of both. `draws`: turns they used to draw. `jokers`: Jokers they used
 * - `spells` and `items`: how many they used. `hit:0` and so on: the lane they attacked first
 * - `bids`: lots they won in the auction before the round. `bid`: the most they paid for one
 * - `put:cups` and so on: perks of this suit they put on a Tarot before the round. `alive:cups` and so on: 1 if they still had a
 *   card of this suit in play at its end
 * And what was true: `first` or `second` to begin, `duel` in a game for two, `tournament4` in a tournament of four or more.
 */

/** How the lanes page lists the cards. */
export const LANE_RANKS = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'Joker'] as const
const rankOf = (card: PlayingCard) => LANE_RANKS.indexOf(isJoker(card) ? 'Joker' : card.rank)

const SUIT_OF = new Map(PERKS.map(({ id, suit }) => [id, suit]))
/** What somebody did before a round: the packs they opened, what they paid for each lot they won, and the suits of the perks they put on Tarots. */
export interface Bought {
  packs: string[]
  bids: number[]
  /** Not there in a game from before these were counted. */
  put?: Suit[]
}
export function boughtBy(log: readonly LogEntry[], seat: Seat): Bought {
  return {
    packs: log.flatMap((line) => (line.type === 'unpacked' && line.seat === seat ? [line.pack] : [])),
    bids: log.flatMap((line) => (line.type === 'lot' && line.winner === seat ? [line.total] : [])),
    put: log.flatMap((line) => (line.type === 'attached' && line.seat === seat ? [SUIT_OF.get(line.perk.id)!] : [])),
  }
}

/** Cards of theirs that went to the discard pile with this. One that came back to the hand or went under the deck is not lost. */
function lostIn(line: LogEntry, seat: Seat): number {
  const isGone = ({ seat: whose, back, under }: Shown) => whose === seat && !back && !under
  if ('lost' in line && Array.isArray(line.lost) && line.type !== 'paid') return (line.lost as Shown[]).filter(isGone).length
  if (!('seat' in line) || line.seat !== seat) return 0
  const isSpent =
    (line.type === 'ability' && line.ability === 'joker') || line.type === 'sacrifice' || line.type === 'swap' || line.type === 'bomb' || (line.type === 'perk' && line.perk?.id === 'devouring')
  return isSpent ? 1 : 0
}

/** The cards of the other one that somebody has killed with this. Not what the weather or their own spells did to them. */
function killedIn(line: LogEntry, seat: Seat, lines: readonly LogEntry[]): Shown[] {
  const isTheirs = () => {
    if (line.type === 'fight') return true
    if (line.type === 'reaped' || line.type === 'blast') return line.seat === seat
    if (line.type !== 'felled' || !line.spell) return false
    const cast = lines.slice(0, lines.indexOf(line)).findLast((each) => each.type === 'cast' && each.spell === line.spell)
    return cast?.type === 'cast' && cast.seat === seat
  }
  return 'lost' in line && Array.isArray(line.lost) && line.type !== 'paid' && isTheirs() ? (line.lost as Shown[]).filter((one) => one.seat !== seat) : []
}
const isRoyal = ({ card }: Shown) => card !== null && !isJoker(card) && (card.rank === 'K' || card.rank === 'Q')

/** The round that has just ended, for one of the two. Null when none has. `bought`: from before it, if that has a log of its own, as in a tournament. */
export function roundFacts(state: WarotState, seat: Seat, bought?: Bought): RoundFacts | null {
  const { log, players, winner, round } = state
  const end = log.findLastIndex(({ type }) => type === 'roundEnd')
  if ((state.phase !== 'roundEnd' && state.phase !== 'gameOver') || end < 0) return null
  const from = log.findLastIndex(({ type }, at) => type === 'roundEnd' && at < end) + 1
  const all = log.slice(from, end)
  const lines = all.slice(all.findIndex(({ type }) => type === 'round'))
  const them = other(seat)
  const did: Facts['did'] = {}
  const was: string[] = state.inTournament ? [] : ['duel']
  const lanes: NonNullable<Facts['lanes']> = []
  const spells: string[] = []
  const items: string[] = []
  const wins = new Map<string, number>()
  let hasHit = false
  let nth = 0
  for (const line of lines) {
    count(did, 'lost', lostIn(line, seat))
    const killed = killedIn(line, seat, lines)
    count(did, 'kills', killed.length)
    count(did, 'royals', killed.filter(isRoyal).length)
    if (line.type === 'round') was.push(line.first === seat ? 'first' : 'second')
    if (line.type === 'turn') count(did, 'turns')
    if (line.type === 'fight' && line.how !== 'controlled') {
      const at = line.sides[0].seat === seat ? 0 : 1
      const [mine, theirs] = [line.sides[at], line.sides[1 - at]]
      if (at === 0 && !hasHit && typeof theirs.lane === 'number' && ['attack', 'ranged', 'justice'].includes(line.how)) {
        hasHit = true
        if (theirs.lane < 3) count(did, `hit:${theirs.lane}`)
      }
      const dead = line.lost.filter((one) => one.seat === them)
      if (dead.length > 0 && mine.card && !isJoker(mine.card)) count(did, `killed:${mine.card.suit}`, dead.length)
      if (dead.length > 0 && line.winner === (at === 0 ? 'attacker' : 'defender')) {
        count(did, 'beaten', dead.length)
        if (mine.key) wins.set(mine.key, (wins.get(mine.key) ?? 0) + dead.length)
        const isKing = theirs.card && !isJoker(theirs.card) && theirs.card.rank === 'K' && dead.some(({ lane }) => lane === theirs.lane)
        if (isKing) count(did, 'kings')
        if (isKing && mine.card && !isJoker(mine.card) && mine.card.rank === 'A') count(did, 'ace')
      }
    }
    if (!('seat' in line) || line.seat !== seat) continue
    if (line.type === 'draw') count(did, 'draws')
    if (line.type === 'ability' && line.ability === 'joker') count(did, 'jokers')
    if (line.type === 'cast') spells.push(line.spell)
    if (line.type === 'item' && !line.kept) items.push(line.item)
    if (line.type === 'play' && line.card) {
      if (line.lane < 3) lanes.push([rankOf(line.card), Math.min(nth, 3), line.lane])
      nth++
    }
  }
  const { packs, bids, put = [] } = bought ?? boughtBy(all, seat)
  count(did, 'streak', Math.max(0, ...wins.values()))
  count(did, 'spells', spells.length)
  count(did, 'items', items.length)
  count(did, 'bids', bids.length)
  count(did, 'bid', Math.max(0, ...bids))
  for (const suit of put) count(did, `put:${suit}`)
  const ending = log[end]
  for (const suit of (ending.type === 'roundEnd' && ending.stood?.[seat]) || []) count(did, `alive:${suit}`)
  count(did, 'left', cardsLeft(players[seat]))
  const { tarots, slept } = players[seat]
  return {
    key: String(round),
    against: [them],
    won: winner === seat,
    used: {
      tarot: once(tarots.filter(({ id }) => id !== slept).map(({ id }) => id)),
      perk: once(tarots.flatMap(({ perks }) => perks.flatMap((perk) => (perk ? [perk.id] : [])))),
      spell: once(spells),
      item: once([...items, ...goodsOf(players[seat]).banners.map(({ id }) => id)]),
      pack: once(packs),
    },
    did,
    was,
    lanes,
  }
}
