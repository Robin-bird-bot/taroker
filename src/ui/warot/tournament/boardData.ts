import type { Pair } from '../../../games/warot/pairs'
import type { Doing, OwnedTarot } from '../../../games/warot/state'
import { roundId, type TournamentView } from '../../../games/warot/tournament'

/* What the board of a tournament shows, by seat. Pure functions: what a player sees goes in, plain data comes out. */

export interface BoardRow {
  wins: number
  losses: number
  cards: number
  tarots: OwnedTarot[]
  /** What they are doing while you wait. Null when nobody waits, and for whoever is out. */
  doing: Doing | null
  /** No cards left. */
  isOut: boolean
}
export interface BoardPair {
  seats: Pair
  isPlaying: boolean
  /** The round to look into, while you wait and it goes on. */
  watch: number | null
}
export interface BoardInfo {
  /** waiting: others are still playing. meeting: it is known who meets whom next. over: somebody has won. */
  stage: 'waiting' | 'meeting' | 'over'
  round: number
  rows: BoardRow[]
  /** Seats, from the first place to the last. */
  order: number[]
  /** Who meets whom, yours first with you on the left. While you wait, only those who are still playing. The seat behind the last row is the Reaper's. */
  pairs: BoardPair[]
  champion: number | null
  /** The rows are not on screen yet. */
  isComing?: true
}
/** What the board showed last, by seat. The numbers run on from there. */
export type LastSeen = Pick<BoardRow, 'wins' | 'losses' | 'cards'>[]

/** Whoever is out comes last. Then the most rounds won, then the fewest lost, then the most cards left. */
export const orderOf = (rows: BoardRow[]): number[] =>
  rows
    .map((_, seat) => seat)
    .sort((a, b) => Number(rows[a].isOut) - Number(rows[b].isOut) || rows[b].wins - rows[a].wins || rows[a].losses - rows[b].losses || rows[b].cards - rows[a].cards || a - b)

export function boardOf({ you, stage, round, rows: lines, pairs, champion }: TournamentView): BoardInfo {
  const now = stage === 'over' ? 'over' : stage === 'meeting' ? 'meeting' : 'waiting'
  const rows = lines.map(({ wins, losses, cards, tarots, doing }): BoardRow => {
    const isOut = round > 0 && cards === 0 && doing === 'ready'
    return { wins, losses, cards, tarots, doing: now === 'waiting' && !isOut ? doing : null, isOut }
  })
  const mineFirst = ([a, b]: Pair): Pair => (b === you ? [b, a] : [a, b])
  return {
    stage: now,
    round: Math.max(1, round),
    rows,
    order: orderOf(rows),
    pairs: pairs
      .map((seats, at): BoardPair => {
        const isPlaying = seats.some((seat) => rows[seat]?.doing === 'fighting')
        return { seats: mineFirst(seats), isPlaying, watch: isPlaying ? roundId(round, at) : null }
      })
      .filter(({ isPlaying }) => now === 'meeting' || (now === 'waiting' && isPlaying))
      .sort((a, b) => Number(b.seats[0] === you) - Number(a.seats[0] === you)),
    champion: now === 'over' ? champion : null,
  }
}

/** Whether what a room sends is a tournament, and not a game for two. */
export const isTournament = (view: object): view is TournamentView => 'stage' in view
/** Whether you have lost all your cards in a tournament that still goes on. */
export const isOutOf = (view: object) => isTournament(view) && boardOf(view).rows[view.you]?.isOut === true

/** The board as it was left, for the new numbers to run on from. Before the first round nobody has anything yet. */
export function boardBefore(now: BoardInfo, last: LastSeen | null): BoardInfo {
  const isFirst = last === null && now.round === 1 && now.stage !== 'over'
  const rows = now.rows.map((row, seat): BoardRow => {
    const { wins, losses, cards } = last?.[seat] ?? (isFirst ? { wins: 0, losses: 0, cards: 0 } : row)
    return { ...row, wins, losses, cards, doing: null, isOut: !isFirst && cards === 0 }
  })
  return { ...now, stage: 'waiting', rows, order: orderOf(rows), pairs: [], champion: null, isComing: true }
}
