import { PixelPicture } from '../table/PixelPicture'
import { COPIES, kindIn, type CardKey } from '../../profile/cards'
import { DAY_PACK, packOf, singlesOf } from '../../profile/packs'
import { copiesOf, type Profile } from '../../profile/profile'
import type { Game } from '../../data'
import { cardName } from '../profile/deckCards'
import { Tickets } from '../profile/Tickets'
import { useTimeToMidnight } from '../profile/day'
import { Face } from './faces'
import { ShelfPack, type Shelf } from './Packs'
import './daily.css'

/* The first page of the shop: four cards of the day, and in Taroker the pack of its Burden. Both come from the date. */

export function Daily({ game, day, profile, shelf }: { game: Game; day: number; profile: Profile; shelf: Shelf }) {
  const left = useTimeToMidnight()
  const packs = DAY_PACK.perDay - profile.dayPacks
  const pack = packOf(DAY_PACK.pack)!
  const point = (id: CardKey) => (event: React.PointerEvent) => event.pointerType === 'mouse' && shelf.onPoint(id)
  return (
    <div className="shop-daily" onPointerLeave={(event) => event.pointerType === 'mouse' && shelf.onPoint(null)}>
      <h3>
        Today <small>New in {left}</small>
      </h3>
      <div className="day-cards">
        {singlesOf(game, day).map(({ card, price }) => {
          const isFull = copiesOf(profile, card) >= COPIES
          return (
            <button
              key={card}
              className={`day-card of-${kindIn(card)} ${isFull ? 'full' : ''} ${shelf.picked === card ? 'on' : ''}`}
              aria-pressed={shelf.picked === card}
              onClick={() => shelf.onPick(card)}
              onPointerEnter={point(card)}
            >
              <span className="day-picture">
                <Face game={game} of={{ card }} />
              </span>
              <b>{cardName(card)}</b>
              {isFull ? (
                <span className="day-full">
                  <PixelPicture name="check" />
                  {COPIES} of {COPIES}
                </span>
              ) : (
                <Tickets count={price} isDear={price > profile.tickets} />
              )}
            </button>
          )
        })}
      </div>
      {pack.games.includes(game) && (
        <>
          <h3>
            Alternates <small>{packs > 0 ? `${packs} left today` : `New in ${left}`}</small>
          </h3>
          <div className="day-pack">
            <ShelfPack pack={pack} day={day} tickets={profile.tickets} isSold={packs <= 0} shelf={shelf} />
          </div>
        </>
      )}
    </div>
  )
}
