import type { Game } from '../../data'
import { shelfOf, type Pack } from '../../profile/packs'
import { Tickets } from '../profile/Tickets'
import { packLook } from './packLooks'
import { PackPicture } from './PackPicture'

/** What is chosen on the shelves, and what happens when something is clicked or pointed at. */
export interface Shelf {
  picked: string | null
  onPick: (id: string) => void
  onPoint: (id: string | null) => void
}

/** A pack on the shelf, with its price. */
export function ShelfPack({ pack, day, tickets, isSold = false, shelf: { picked, onPick, onPoint } }: { pack: Pack; day: number; tickets: number; isSold?: boolean; shelf: Shelf }) {
  const { id, price } = pack
  const { name, wrapper } = packLook(pack, day)
  if (isSold) {
    return (
      <span className="shop-pack sold" role="img" aria-label={`${name}. Sold out.`} onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint(null)}>
        <PackPicture wrapper={wrapper} />
        <em>Sold Out</em>
        <Tickets count={price} />
      </span>
    )
  }
  return (
    <button
      className={`shop-pack ${picked === id ? 'on' : ''}`}
      data-pack={id}
      aria-label={name}
      aria-pressed={picked === id}
      onClick={() => onPick(id)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint(id)}
    >
      <PackPicture wrapper={wrapper} />
      <Tickets count={price} isDear={price > tickets} />
    </button>
  )
}

/** All packs of a game, in rows of four. */
export const Packs = ({ game, day, tickets, shelf }: { game: Game; day: number; tickets: number; shelf: Shelf }) => (
  <div className="shop-packs" onPointerLeave={(event) => event.pointerType === 'mouse' && shelf.onPoint(null)}>
    {shelfOf(game).map((pack) => (
      <ShelfPack key={pack.id} pack={pack} day={day} tickets={tickets} shelf={shelf} />
    ))}
  </div>
)
