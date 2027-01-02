import { ownerOf } from '../../engine/people'
import type { PlayingCard } from '../../engine/cards'
import { itemText, packText, spellText, spoilText } from '../../games/warot/goods'
import type { LogEntry } from '../../games/warot/log'
import type { Ware } from '../../games/warot/state'
import type { WarotView } from '../../games/warot/view'
import type { LogLine } from './logData'
import { offerInfo, offerTitle, tarotName } from './info'
import { capital, isYours, theCard } from './words'

/* What the log says about spells, War items, the weather and the auction. Their names come from src/data/. */

const ITEMS = ['cast', 'felled', 'weather', 'item', 'banner', 'cracked', 'morphed', 'handed', 'paid', 'auction', 'spoil', 'lot', 'unpacked'] as const
export type ItemEntry = Extract<LogEntry, { type: (typeof ITEMS)[number] }>
export const isItemEntry = (entry: LogEntry): entry is ItemEntry => (ITEMS as readonly string[]).includes(entry.type)

const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? ''))
const several = (count: number, one: string, more = `${one}s`) => (count === 1 ? (/^[aeiou]/i.test(one) ? `an ${one}` : `a ${one}`) : `${count} ${more}`)
const KINDS = { tarot: 'a Tarot', perk: 'a perk', spell: 'a spell', pack: 'a pack', item: 'a War item', cards: 'cards' }

/** What a lot is called: "Arrow", "three Arrows" is left to the picture. */
export function wareName(ware: Ware): string {
  if ('spell' in ware) return spellText(ware.spell).name
  if ('item' in ware) return itemText(ware.item).name
  if ('pack' in ware) return `${packText(ware.pack).name} Pack`
  if ('cards' in ware) return listed(ware.cards.map(theCard))
  return 'each' in ware ? KINDS[ware.each] : offerTitle(offerInfo(ware))
}
/** What the weather did to a card, by its Battlefield. Any other just changed it. */
const STRUCK: Record<string, string> = { storm: 'Lightning struck', icy: 'Ice froze', void: 'The Void changed', windy: 'The wind swapped', holy: 'The holy light opened' }

export function itemLine(view: WarotView, entry: ItemEntry): LogLine {
  const line = (text: string, more: Partial<LogLine> = {}): LogLine => ({ kind: 'line', text: capital(text), ...more })
  const nameOf = (seat: number) => view.players[seat].name
  const whose = (seat: number) => (isYours(view, seat) ? 'your' : ownerOf(nameOf(seat)))
  const places = (list: { seat: number; lane: number }[]) => {
    const seats = [...new Set(list.map(({ seat }) => seat))]
    return listed(seats.map((seat) => {
      const lanes = [...new Set(list.filter((one) => one.seat === seat).map(({ lane }) => lane + 1))]
      return `${whose(seat)} ${lanes.length > 1 ? 'cards in lanes' : 'card in lane'} ${listed(lanes.map(String))}`
    }))
  }
  const seen = (cards: (PlayingCard | null)[]) => (cards.some((card) => card !== null) ? { cards } : {})
  switch (entry.type) {
    case 'cast': {
      const { seat, spell, at, hits, shrugged = [], changed = [], stays } = entry
      const on = hits.length > 0 ? hits : at
      const became = changed.filter(({ from, to }) => from && to).map(({ from, to }) => `${theCard(from).replace(/^the /, '')} became ${theCard(to)}`)
      const notes = [became.length > 0 && listed(became), shrugged.length > 0 && `${places(shrugged)} shrugged it off`, stays && 'It can be used once more'].filter(Boolean)
      return line(`${nameOf(seat)} used ${spellText(spell).name}${on.length > 0 ? ` on ${places(on)}` : ''}${notes.map((text) => `. ${capital(String(text))}`).join('')}`, seen(changed.map(({ to }) => to)))
    }
    case 'felled': {
      const by = entry.spell ? spellText(entry.spell).name : itemText(entry.item!).name
      return line(entry.lost.length > 0 ? `${by} killed ${listed(entry.lost.map(({ card, seat }) => `${whose(seat)} ${theCard(card).replace(/^(the|a) /, '')}`))}` : `${by} killed nothing`, {
        cards: entry.lost.map(({ card }) => card), mana: entry.mana.map(({ color }) => color),
      })
    }
    case 'weather': {
      const { item, struck, changed = [] } = entry
      if (item !== 'fiery') return line(`${STRUCK[item] ?? `${itemText(item).name} changed`} ${places(struck)}`, seen(changed.map(({ to }) => to)))
      const [burns, lit] = [struck.filter(({ attack }) => attack !== 0), struck.filter(({ attack }) => attack === 0)]
      return line(listed([burns.length > 0 && `${places(burns)} burned`, lit.length > 0 && `${places(lit)} caught fire`].filter((text) => typeof text === 'string')))
    }
    case 'item': {
      const { seat, item, side, rank, tarot, kept } = entry
      const on = side !== undefined ? ` on ${whose(side)} side` : rank ? ` for ${rank}` : tarot ? ` on ${tarotName(tarot)}` : ''
      return line(`${nameOf(seat)} played ${itemText(item).name}${on}${kept ? '. The other Battlefield counts, so it was kept' : ''}`)
    }
    case 'banner':
      return line(`${whose(entry.seat)} ${itemText(entry.item).name} came down`)
    case 'cracked':
      return line(`${nameOf(entry.seat)} broke the ice around ${whose(entry.seat)} card in lane ${entry.target + 1}`, { mana: ['red'] })
    case 'morphed':
      return line(entry.card ? `${nameOf(entry.seat)} put ${theCard(entry.card)} under the deck and drew ${listed(entry.cards.map(theCard))}` : `${nameOf(entry.seat)} put a card under the deck and drew ${several(entry.cards.length, 'card')}`, seen(entry.cards))
    case 'handed':
      return line(`${entry.to === entry.seat ? `The cards in ${whose(entry.seat)} hand went under ${isYours(view, entry.seat) ? 'your' : 'their'} deck` : `${nameOf(entry.to)} took the cards in ${whose(entry.seat)} hand`}`, seen(entry.cards))
    case 'paid': {
      const all = [...entry.won, ...entry.lost]
      return line(`${nameOf(entry.seat)} got ${all.length === 0 ? 'no gems' : several(all.length, 'gem')}${all.every((gem) => gem !== null) && all.length > 0 ? `, worth ${all.reduce<number>((sum, gem) => sum + (gem ?? 0), 0)}` : ''}`)
    }
    case 'auction':
      return line('The auction began', { isBig: true })
    case 'spoil':
      return line(`${nameOf(entry.seat)} played ${spoilText(entry.spoil).name}${entry.ware ? ` on ${wareName(entry.ware)}` : entry.kind ? ` for ${KINDS[entry.kind]}` : ''}`)
    case 'lot': {
      const name = wareName(entry.ware)
      return line(entry.how === 'won' ? `${nameOf(entry.winner!)} won ${name} for ${entry.total}` : entry.how === 'tied' ? `A tie for ${name}. It comes back in the next auction` : `Nobody got ${name}`)
    }
    case 'unpacked':
      return line(`${nameOf(entry.seat)} opened ${wareName({ pack: entry.pack, count: 1 })}${entry.kept ? ` and got ${listed(entry.kept.map((one) => ('card' in one ? theCard(one.card) : 'spell' in one ? spellText(one.spell).name : offerTitle(offerInfo(one)))))}` : ''}`,
        seen((entry.kept ?? []).flatMap((one) => ('card' in one ? [one.card] : []))))
  }
}
