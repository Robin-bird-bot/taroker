import { GAME_INFO, type Game } from '../data'
import { isJoker } from '../engine/cards'
import { cardName, nameLettering, suitName, type AnyCard } from './cards/catalogue'
import { useDeckImages } from './cards/looks'
import { PerkSlot } from './cards/PerkSlot'
import { Lettering } from './Lettering'

/** The words that go beside a picture: name, full text, and perk slots in Warot. */
export function CardDetails({ item, game }: { item: AnyCard; game: Game }) {
  const images = useDeckImages()
  const suit = item.kind === 'playing' ? (isJoker(item.card) ? 'joker' : item.card.suit) : null
  const isAce = item.kind === 'playing' && !isJoker(item.card) && item.card.rank === 'A'

  return (
    <div className="details">
      <Lettering as="h2" parts={nameLettering(item, game)} label={cardName(item)} />
      {item.kind === 'tarot' && <p>{item.tarot.full}</p>}
      {item.kind === 'back' && (
        <p>
          The back of {GAME_INFO[game].name}'s {item.of === 'tarots' ? 'tarot' : 'playing'} cards.
        </p>
      )}
      {suit && <i className="suit" style={{ maskImage: `url("${images.icon(suit)}")` }} />}
      {isAce && <p>{GAME_INFO[game].aceNote}</p>}
      {item.kind === 'tarot' && item.tarot.perkSlots.length > 0 && (
        <div className="perks">
          <h3>Perk slots</h3>
          <ul>
            {item.tarot.perkSlots.map((slot, i) => (
              <li key={i}>
                <PerkSlot slot={slot} line={item.tarot.colors.line} />
                {slot === 'any' ? 'Any suit' : suitName(slot)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
