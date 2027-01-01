import { asItem, cardName } from '../../cards/catalogue'
import { useDeckImages } from '../../cards/looks'
import type { PackText } from '../../../data'
import type { PlayingCard } from '../../../engine/cards'
import { itemText, packText, spellText, spoilText } from '../../../games/warot/goods'
import type { Ware } from '../../../games/warot/state'
import { offerInfo } from '../info'
import { wareName } from '../itemLines'
import { packLine } from '../wareText'
import { art } from './art'
import { PerkCard } from './Perk'
import { TarotCard } from './TarotCard'
import '../../feel/wares.css'

/* Everything that can be bid on, as pictures of 100 x 140 pixels. As wide as what they are in. */

/** A spell book. `copies`: how many of it there are. */
export const TomeCard = ({ spell, copies }: { spell: string; copies?: number }) => (
  <span className="ware-card" role="img" aria-label={`${spellText(spell).name}. ${spellText(spell).text}${copies ? ` ${copies} of it.` : ''}`}>
    <img className="px" src={art(`tomes/${spell}`)} alt="" draggable={false} />
    {copies && <b className="ware-copies">×{copies}</b>}
  </span>
)
export const ItemCard = ({ item }: { item: string }) => (
  <span className="ware-card item-card" role="img" aria-label={`${itemText(item).name}. ${itemText(item).text}`}>
    <img className="px" src={art(`items/${item}`)} alt="" draggable={false} />
    <span>{itemText(item).text}</span>
  </span>
)
export const SpoilCard = ({ spoil }: { spoil: string }) => (
  <span className="ware-card spoil-card" role="img" aria-label={`${spoilText(spoil).name}. ${spoilText(spoil).text}`}>
    <img className="px" src={art(`spoils/${spoil}`)} alt="" draggable={false} />
    <span>{spoilText(spoil).text}</span>
  </span>
)

/** The smallest pack of a kind, to show what it looks like. */
export const packOf = ({ id, howMany, see, keep }: PackText) => ({ pack: id, count: (howMany ?? keep!)[0], see: see?.[0] })
/** The two pictures of a pack: the pack, and how much is in it, which is printed along its bottom. */
export const packPictures = ({ pack, count, see = 0 }: { pack: string; count: number; see?: number }) => [art(`packs/${pack}`), art(`packs/names/${pack}-${count}-${see}`)]
export function PackCard(ware: { pack: string; count: number; see?: number }) {
  const [front, name] = packPictures(ware)
  return (
    <span className="ware-card" role="img" aria-label={`${packText(ware.pack).name} Pack. ${packLine(ware)}`}>
      <img className="px" src={front} alt="" draggable={false} />
      <img className="px pack-name" src={name} alt="" draggable={false} />
    </span>
  )
}

/** One card, or two of them that lie over each other. */
function Loose({ cards }: { cards: PlayingCard[] }) {
  const images = useDeckImages()
  return (
    <span className={`ware-card loose-cards of-${cards.length}`}>
      {cards.map((card, i) => (
        <img key={i} src={images.front('warot', card)} alt={cardName(asItem(card))} draggable={false} />
      ))}
    </span>
  )
}

/** `showText`: also what a Tarot does. Everything else always says so. */
export function WareCard({ ware, showText }: { ware: Ware; showText?: boolean }) {
  if ('spell' in ware) return <TomeCard spell={ware.spell} copies={ware.copies} />
  if ('item' in ware) return <ItemCard item={ware.item} />
  if ('pack' in ware) return <PackCard {...ware} />
  if ('cards' in ware) return <Loose cards={ware.cards} />
  const { perk, tarot } = offerInfo(ware)
  return perk ? <PerkCard perk={perk} /> : <div className="ware-tarot" aria-label={wareName(ware)}><TarotCard tarot={tarot} showText={showText} /></div>
}
