import type { Game } from '../../data'
import { useSettings } from '../settings'
import { cardName, type AnyCard } from './catalogue'
import { useDeckImages, useTarotStyle } from './looks'

interface Props {
  item: AnyCard
  game: Game
  /** Leave out to follow the "Show card text" setting. */
  showText?: boolean
  /** Set when something around the card already says its name. */
  decorative?: boolean
}

/** Any card, in whichever look is chosen. As wide as `--card-w`; the height follows. */
export function Card({ item, game, showText, decorative = false }: Props) {
  const settings = useSettings()
  const { Face } = useTarotStyle()
  const images = useDeckImages()
  const name = cardName(item)

  if (item.kind === 'tarot') {
    const label = decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `${name}. ${item.tarot.short}` }
    return (
      <div className="card card-tall" {...label}>
        <Face tarot={item.tarot} game={game} showText={showText ?? settings.showCardText} owner={item.owner} />
      </div>
    )
  }

  const tall = item.kind === 'back' && item.of === 'tarots'
  const src = item.kind === 'playing' ? images.front(game, item.card) : tall ? images.tarotBack(game) : images.back(game, item.owner)
  return <img className={tall ? 'card card-tall' : 'card'} src={src} alt={decorative ? '' : name} draggable={false} />
}
