import { useEffect, useState, type ReactNode } from 'react'
import { Card } from '../../cards/Card'
import { asItem, cardName } from '../../cards/catalogue'
import { useDeckImages } from '../../cards/looks'
import type { PackText } from '../../../data'
import type { PlayingCard } from '../../../engine/cards'
import { itemText, packText, spellText, spoilText } from '../../../games/warot/goods'
import type { Ware, WareKind } from '../../../games/warot/state'
import { offerInfo } from '../info'
import { wareName } from '../itemLines'
import { coverPicture } from '../spells/pictures'
import { packLine } from '../wareText'
import { LivePicture } from '../../feel/LivePicture'
import { fieldFilm } from '../fields/films'
import { art } from './art'
import { PerkCard } from './Perk'
import { TarotCard } from './TarotCard'
import '../../feel/wares.css'

/* Everything that can be bid on, as pictures of 100 x 140 pixels. As wide as what they are in. */

/** The cover of a tome. Its words are put on it here, so they are always those in the data. Until then it has none. */
export function useCover(spell: string): string {
  const [cover, setCover] = useState<{ of: string; picture: string } | null>(null)
  useEffect(() => {
    let isGone = false
    coverPicture(spell).then((picture) => !isGone && setCover({ of: spell, picture }), () => {})
    return () => void (isGone = true)
  }, [spell])
  return cover?.of === spell ? cover.picture : art(`spells/c-${spell}`)
}
/** A spell book. `copies`: how many of it there are. */
export function TomeCard({ spell, copies }: { spell: string; copies?: number }) {
  const cover = useCover(spell)
  return (
    <span className="ware-card" role="img" aria-label={`${spellText(spell).name}. ${spellText(spell).text}${copies ? ` ${copies} of it.` : ''}`}>
      <img className="px" src={cover} alt="" draggable={false} />
      {copies && <b className="ware-copies">×{copies}</b>}
    </span>
  )
}
/** A War item. The picture of a Battlefield is its weather, which never stands still. */
export function ItemCard({ item }: { item: string }) {
  const { name, text, kind } = itemText(item)
  const isField = kind === 'battlefield'
  return (
    <span className={`ware-card ${isField ? 'field-card' : 'item-card'}`} role="img" aria-label={`${name}. ${text}`}>
      {isField ? <LivePicture kind={fieldFilm(item)} /> : <img className="px" src={art(`items/${item}`)} alt="" draggable={false} />}
      {isField && <b>{name}</b>}
      <span>{text}</span>
    </span>
  )
}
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

/** What each kind of lot is called, and what it looks like from behind. */
export const KINDS: Record<WareKind, { name: string; picture: ReactNode }> = {
  perk: { name: 'Perk', picture: <img className="px" src={art('perk-back')} alt="" draggable={false} /> },
  tarot: { name: 'Tarot', picture: <div className="ware-tarot"><Card item={{ kind: 'back', id: 'back', of: 'tarots' }} game="warot" decorative /></div> },
  pack: { name: 'Pack', picture: <PackCard pack="recruits" count={3} /> },
  spell: { name: 'Spell', picture: <img className="px" src={art('tomes/back')} alt="" draggable={false} /> },
  item: { name: 'War Item', picture: <img className="px" src={art('items/back')} alt="" draggable={false} /> },
  cards: { name: 'Cards', picture: <div className="ware-card"><Card item={{ kind: 'back', id: 'back', of: 'playing' }} game="warot" decorative /></div> },
}
/** `showText`: also what a Tarot does. Everything else always says so. */
export function WareCard({ ware, showText }: { ware: Ware; showText?: boolean }) {
  if ('spell' in ware) return <TomeCard spell={ware.spell} copies={ware.copies} />
  if ('item' in ware) return <ItemCard item={ware.item} />
  if ('pack' in ware) return <PackCard {...ware} />
  if ('cards' in ware) return <Loose cards={ware.cards} />
  if ('each' in ware) return <div className={ware.each === 'tarot' ? 'ware-tarot' : 'ware-card'} role="img" aria-label={wareName(ware)}>{KINDS[ware.each].picture}</div>
  const { perk, tarot } = offerInfo(ware)
  return perk ? <PerkCard perk={perk} /> : <div className="ware-tarot" aria-label={wareName(ware)}><TarotCard tarot={tarot} showText={showText} /></div>
}
