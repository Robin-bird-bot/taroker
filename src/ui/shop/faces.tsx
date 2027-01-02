import type { CSSProperties } from 'react'
import { TAROTS, THEMED_TAROTS, type Game } from '../../data'
import { COLOR_NAMES } from '../../engine/people'
import { idIn, kindIn, type CardKey, type Kind } from '../../profile/cards'
import type { Drawn } from '../../profile/packs'
import { Card } from '../cards/Card'
import { useDeckImages } from '../cards/looks'
import { OwnedBy } from '../cards/worn'
import { toneOf } from '../feel/texture'
import { CardPicture } from '../profile/deckCards'
import { GOLDEN } from '../profile/gold'
import { PixelPicture } from '../table/PixelPicture'
import { art } from '../warot/pieces/art'
import { ItemCard, TomeCard } from '../warot/pieces/Ware'

/* A card out of a pack, as large as the box it is in, from the front and from behind. */

const TAROT = { tarot: new Map([...TAROTS.taroker, ...THEMED_TAROTS].map((tarot) => [tarot.id, tarot])), wtarot: new Map(TAROTS.warot.map((tarot) => [tarot.id, tarot])) }

/** How tall one is, compared with its width. */
export const TALL: Record<Kind, number> = { tarot: 1.66, wtarot: 1.66, card: 1.42, spell: 1.42, item: 1.42, perk: 1.05, ritual: 1.05 }

export function Face({ game, of: { card, golden } }: { game: Game; of: Drawn }) {
  const [kind, id] = [kindIn(card), idIn(card)]
  if (kind === 'tarot' || kind === 'wtarot') {
    return (
      <OwnedBy of={golden ? { [card]: GOLDEN } : {}}>
        <Card item={{ kind: 'tarot', id, tarot: TAROT[kind].get(id)! }} game={game} showText decorative />
      </OwnedBy>
    )
  }
  if (kind === 'spell') return <TomeCard spell={id} />
  if (kind === 'item') return <ItemCard item={id} />
  return <CardPicture game={game} of={card} />
}

const SIGNS = { tarot: 'gaze', wtarot: 'gaze', ritual: 'moon', perk: 'crown', item: 'swords' } as const
/** From behind: playing cards and spell books have a back of their own, and everything else one in the colour of the pack. */
export function Back({ game, of, color }: { game: Game; of: CardKey; color: string }) {
  const images = useDeckImages()
  const kind = kindIn(of)
  if (kind === 'card') return <img className="face-back px" src={images.back(game, game === 'warot' ? COLOR_NAMES.indexOf('Red') : undefined)} alt="" draggable={false} />
  if (kind === 'spell') return <img className="face-back px" src={art('tomes/back')} alt="" draggable={false} />
  return (
    <span className={`face-back drawn of-${kind}`} style={{ '--tone': color, '--dark': toneOf(color, '#0a0410', 0.74) } as CSSProperties}>
      <PixelPicture name={SIGNS[kind]} />
    </span>
  )
}
