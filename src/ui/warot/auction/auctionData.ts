import { nameOf, type Person } from '../../../engine/people'
import { GEM_WORTHS } from '../../../games/warot/goods'
import type { SpoilAim } from '../../../games/warot/auction'
import type { OwnKind, Ware } from '../../../games/warot/state'
import { kindOf } from '../../../games/warot/wares'
import type { SeenAuction, SeenLot, WarotView } from '../../../games/warot/view'
import { COLORS } from '../../table/people'
import { wareName } from '../itemLines'
import { wareText } from '../wareText'
import { capital } from '../words'

/* An auction as the screen needs it. The screen knows no rules: what you may do comes from the view. */

/** How the results of a lot stand while they are being shown: how many gems of everybody are turned over, and who leads. */
export interface Showdown {
  lot: string
  opened: Record<number, number>
  /** What each of their gems is worth in this auction. */
  worths: Record<number, number[]>
  leads: number | null
  beaten: number[]
  /** They did not reach the minimum. */
  low: number[]
  winner: number | null
}
/** What is on the table. The fields here besides `auction` are made up on the way from one view to the next. */
export interface AuctionScene extends WarotView {
  auction: SeenAuction
  /** Nothing lies there yet: the cloth comes first. */
  isComing?: true
  /** While the results are shown: those that have been settled. */
  settled?: string[]
  showdown?: Showdown | null
  /** A spoil that somebody holds up for everybody to see. */
  played?: { seat: number; spoil: string } | null
}
export const hasAuction = (view: WarotView): view is AuctionScene => view.auction !== null
/** You still have something to do there. */
export const isAtAuction = ({ step, auction }: AuctionScene) => auction.stage !== 'over' || (step !== null && ['auction', 'settled', 'pack'].includes(step.type))

export interface LotInfo {
  key: string
  ware: Ware
  /** What you see in it is from your own deck, and the others see something else. */
  isOwn: boolean
  name: string
  text: string
  /** The least you have to lay on it, and whether that is not what is printed on it. */
  least: number
  isChanged: boolean
  /** Only one player may bid on it, and it is not you. */
  isShut: boolean
  /** The colour of whoever sealed it. */
  sealed: string | null
  isTied: boolean
  /** Everyone who has bid on it, in the order of the table. */
  bidders: BidderInfo[]
  /** Who got it, once that is shown. Null if nobody did. */
  isGone: boolean
  winner: number | null
}
export interface BidderInfo {
  seat: number
  color: string
  /** Null is a pouch: you do not know what is in it. */
  gems: (number | null)[]
  sum: number | null
  isLow: boolean
}
export interface SeatInfo {
  seat: number
  person: Person
  name: string
  color: string
  isYou: boolean
  isTurn: boolean
  isOut: boolean
  /** Before the bell. Null once it has rung. */
  isReady: boolean | null
  gems: number
  spoils: number
}
export interface GemInfo {
  gem: number
  worth: number
  count: number
}
export interface AuctionInfo {
  stage: SeenAuction['stage']
  lots: LotInfo[]
  seats: SeatInfo[]
  /** Your gems, the smallest first and the false ones at the end. Null if you only watch. */
  purse: GemInfo[] | null
  isYourTurn: boolean
  isReady: boolean
  /** You have passed, or there is nothing left you could bid. */
  isOut: boolean
  /** How many gems you have laid in this turn, and how many you may. */
  laid: number
  most: number
  spoils: { id: string; canPlay: boolean; aims: SpoilAim[] }[]
}

const sumOf = (gems: (number | null)[], worths: (number | null)[]) => (gems.includes(null) ? null : worths.reduce<number>((sum, worth) => sum + (worth ?? 0), 0))

export function biddersOn({ bids }: SeenLot, order: number[]): { seat: number; gems: (number | null)[]; worths: (number | null)[] }[] {
  return order.flatMap((seat) => {
    const own = bids.filter(({ by }) => by === seat)
    return own.length > 0 ? [{ seat, gems: own.map(({ gem }) => gem), worths: own.map(({ worth }) => worth) }] : []
  })
}

export function auctionInfo(scene: AuctionScene, people: Person[]): AuctionInfo {
  const { auction, you, watching, players, goods, settled } = scene
  const { stage, turn, bidders, worth, laid, most, fakes } = auction
  const color = (seat: number) => COLORS[people[seat].color]
  const seats = players.map((_, seat) => seat)
  const isOver = stage === 'over'
  const lots = auction.lots.map((lot): LotInfo => {
    const { key, least, minimum, sealed, tied, end, isOwn = false } = lot
    const isShown = isOver && (settled?.includes(key) ?? true)
    const how = isShown && end ? end : null
    const isGone = how !== null && how.how !== 'tied'
    // What somebody else has won is theirs, and not what you saw.
    const ware: Ware = isOwn && how && how.winner !== null && how.winner !== you ? { each: kindOf(lot.ware) as OwnKind } : lot.ware
    return {
      key, ware, isOwn, least, name: capital(wareName(ware)), text: wareText(ware),
      isChanged: least !== minimum,
      isShut: sealed !== null && sealed !== you,
      sealed: sealed === null ? null : color(sealed),
      isTied: isOver ? how?.how === 'tied' : tied,
      bidders: biddersOn(lot, seats).map(({ seat, gems, worths }) => ({ seat, color: color(seat), gems, sum: sumOf(gems, worths), isLow: isGone && how.winner === null })),
      isGone,
      winner: how?.winner ?? null,
    }
  })
  const count = (gem: number) => goods.gems.filter((one) => one === gem).length
  return {
    stage, lots, laid, most,
    seats: seats.map((seat) => ({
      seat, person: people[seat], color: color(seat),
      isYou: seat === you && !watching,
      name: seat === you && !watching ? 'You' : nameOf(people[seat]),
      isTurn: stage === 'bidding' && turn === seat,
      isOut: stage === 'bidding' && bidders[seat].out,
      isReady: stage === 'viewing' ? bidders[seat].ready : null,
      gems: players[seat].pouches,
      spoils: players[seat].spoils,
    })),
    purse: watching ? null : [...GEM_WORTHS.map((gem) => ({ gem, worth: worth ?? gem, count: count(gem) })), ...(scene.settings.fake > 0 ? [{ gem: 0, worth: 0, count: fakes }] : [])],
    isYourTurn: !watching && stage === 'bidding' && turn === you,
    isReady: !watching && stage === 'viewing' && bidders[you].ready,
    isOut: !watching && stage === 'bidding' && bidders[you].out,
    spoils: watching ? [] : auction.spoils.map(({ id, reason, aims }) => ({ id, aims, canPlay: reason === null })),
  }
}
