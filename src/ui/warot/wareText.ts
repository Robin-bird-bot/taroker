import type { PackText } from '../../data'
import { itemText, packText, spellText } from '../../games/warot/goods'
import type { Ware } from '../../games/warot/state'
import { offerInfo, offerText } from './info'

/* What something you can bid on does, in words. Every word about spells, War items and packs comes from src/data/. */

const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const one = (text: string) => text.replace(/\b(card|spell|perk|Tarot)s\b/, '$1')

/** What is in a pack: so many cards, or so many to see and how many of them you keep. */
export function packLine({ pack, count, see }: { pack: string; count: number; see?: number }): string {
  const { of, from, gives } = packText(pack)
  // Notes such as "as in the free pick" are for the rules, not for the pack.
  const what = gives.replace(/, (?:by|as) .*$/, '')
  const keeps = count === 1 ? 'one' : NUMBERS[count] ?? `${count}`
  if (see) {
    const end = of !== 'card' ? `Keep ${keeps}.` : `${keeps[0].toUpperCase()}${keeps.slice(1)} ${from === 'discard' ? (count === 1 ? 'returns' : 'return') : count === 1 ? 'joins' : 'join'} ${from === 'discard' ? 'to ' : ''}your deck.`
    return `See ${see} ${what}. ${end}`
  }
  const all = `${count} ${count === 1 ? one(what) : what}`
  return of === 'card' ? `${all} ${count === 1 ? 'joins' : 'join'} your deck.` : of === 'spell' ? `${all} for your spell deck.` : `${all}.`
}

/** How much a pack of this kind can have in it. */
export function packSpan({ howMany, see, keep }: PackText): string {
  const span = ([least, most]: readonly number[]) => (least === most ? `${least}` : `${least} to ${most}`)
  return see && keep ? `See ${span(see)} and keep ${span(keep)}.` : `Holds ${span(howMany!)}.`
}

export function wareText(ware: Ware): string {
  if ('spell' in ware) return spellText(ware.spell).text
  if ('item' in ware) return itemText(ware.item).text
  if ('pack' in ware) return packLine(ware)
  if ('cards' in ware) return ware.cards.length === 1 ? 'It joins your deck.' : 'They join your deck.'
  if ('each' in ware) return 'Everybody sees a card of their own deck in it.'
  return offerText(offerInfo(ware))
}
