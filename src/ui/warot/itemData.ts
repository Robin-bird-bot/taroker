import { ownerOf, type Person } from '../../engine/people'
import type { Rank } from '../../engine/cards'
import { itemText } from '../../games/warot/goods'
import type { ItemChoice } from '../../games/warot/state'
import type { WarotAction } from '../../games/warot/rules'
import type { WarotView } from '../../games/warot/view'
import { asItem, rankName, type AnyCard } from '../cards/catalogue'
import { colorOf, personAt } from '../table/people'
import { tarotInfo, tarotName, type TarotInfo } from './info'

/* What the table needs to know about War items. Names, texts and numbers come from src/data/warot-war-items.json. */

/** A plan or an orb at work, a banner, or the Battlefield. `title` and `text` are what a click on it tells. */
export interface ItemInfo {
  id: string
  title: string
  text: string
  /** More to know: "2 rounds left". */
  more: string | null
}
export interface PlanInfo extends ItemInfo {
  /** A small sign on it: for which rank it is, or how many cards it can still do something for. */
  note: string | null
  /** A click on it uses it now. */
  canUse: boolean
}
export interface BannerInfo extends ItemInfo {
  rounds: number
}
/** `part`: the whole table, the other player's half, or yours. */
export interface GroundInfo extends ItemInfo {
  part: 'all' | 'top' | 'low'
}

/** "Kings", "10s". */
export const ranksName = (rank: Rank) => `${rankName(rank)}s`
/** What was picked for an item, behind its name. */
const picked = ({ rank, tarot }: Pick<ItemChoice, 'rank' | 'tarot'>) => (rank ? `: ${ranksName(rank)}` : tarot ? `: ${tarotName(tarot)}` : '')

/** Plans you use yourself, and the move that does it. */
const USED: Record<string, WarotAction['type']> = { morphing: 'morph' }

export function plansOf(view: WarotView, seat: number, busy: boolean): PlanInfo[] {
  const isYours = seat === view.you && !view.watching
  return view.players[seat].plans.map(({ id, count = 0, ...choice }) => {
    const { name, text, cards } = itemText(id)
    const left = id === 'necrosis' && cards !== undefined ? cards - count : null
    const reason = isYours && USED[id] && view.turn === view.you && view.phase === 'playing' ? view.morph?.reason : undefined
    return {
      id, text,
      title: `${name}${picked(choice)}`,
      note: choice.rank ?? (left === null ? null : `${left}`),
      more: left !== null ? `${left} ${left === 1 ? 'card' : 'cards'} left` : reason ? reason.replace(/\.$/, '') : null,
      canUse: isYours && !busy && view.actions.some(({ type }) => type === USED[id]),
    }
  })
}
export const bannersOf = (view: WarotView, seat: number): BannerInfo[] =>
  view.players[seat].banners.map(({ id, rounds }) => ({ id, rounds, title: itemText(id).name, text: itemText(id).text, more: rounds > 1 ? `${rounds} rounds left` : 'Last round' }))

export function groundOn({ players, you }: WarotView): GroundInfo | null {
  const [mine, theirs] = [players[you].ground, players[1 - you].ground]
  const id = mine ?? theirs
  if (!id) return null
  const { name, text, textOnTable } = itemText(id)
  return { id, title: name, text: textOnTable ?? text, more: null, part: mine && theirs ? 'all' : mine ? 'low' : 'top' }
}

/** A War item while it is turned over, and who played it. */
export interface TurnedInfo {
  id: string
  rank: AnyCard | null
  tarot: TarotInfo | null
  person: Person
  color: string
}
export function turnedInfo({ players }: WarotView, { seat, item, rank, tarot }: { seat: number } & ItemChoice): TurnedInfo {
  const target = players[1 - seat].tarots.find(({ id }) => id === tarot)
  return { id: item, rank: rank ? asItem({ rank, suit: 'cups' }) : null, tarot: target ? tarotInfo(target) : null, person: personAt(seat), color: colorOf(seat) }
}

// ---------- Choosing ----------

/** One of your War items, and what there is to pick for it. */
export interface ArmCard {
  id: string
  name: string
  text: string
  /** How many of it you have. */
  count: number
  isField: boolean
  /** Null if it cannot be used now. */
  asks: 'side' | 'rank' | 'tarot' | 'nothing' | null
  ranks: Rank[]
  tarots: TarotInfo[]
}
export interface ArmingInfo {
  most: number
  cards: ArmCard[]
  /** Your side of the table, and theirs, as the rules and as people call them. */
  sides: { side: number; label: string }[]
}
export function armingOf(view: WarotView): ArmingInfo | null {
  const { arming, you, players, goods } = view
  if (!arming) return null
  const ids = [...new Set(goods.items)]
  return {
    most: arming.most,
    sides: [{ side: 1 - you, label: `${ownerOf(players[1 - you].name)} side` }, { side: you, label: 'Your side' }],
    cards: ids.map((id) => {
      const choices = arming.choices.filter(({ item }) => item === id)
      const { name, text, kind } = itemText(id)
      const [first] = choices
      return {
        id, name, text,
        count: goods.items.filter((item) => item === id).length,
        isField: kind === 'battlefield',
        asks: !first ? null : first.side !== undefined ? 'side' : first.rank ? 'rank' : first.tarot ? 'tarot' : 'nothing',
        ranks: choices.flatMap(({ rank }) => rank ?? []),
        tarots: choices.flatMap(({ tarot }) => players[1 - you].tarots.filter((one) => one.id === tarot).map(tarotInfo)),
      }
    }),
  }
}
/** Picks one more, or puts it back. There is one Battlefield at a time, and only so many in all: then the first makes way. */
export function toggled(picked: string[], { id, isField }: ArmCard, { most, cards }: ArmingInfo): string[] {
  if (picked.includes(id)) return picked.filter((one) => one !== id)
  const others = isField ? picked.filter((one) => !cards.find((card) => card.id === one)!.isField) : picked
  return [...others, id].slice(-most)
}
