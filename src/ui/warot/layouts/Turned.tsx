import type { CSSProperties } from 'react'
import { Card } from '../../cards/Card'
import { Portrait } from '../../table/Portrait'
import { TarotCard } from '../pieces/TarotCard'
import { ItemCard } from '../pieces/Ware'
import type { TurnedInfo } from '../itemData'

/** A War item that has just been turned over, held up for both to see: what was picked for it, and who played it. `shows/warItems.ts` moves it. */
export const Turned = ({ turned: { id, rank, tarot, person, color } }: { turned: TurnedInfo }) => (
  <div className="turned" style={{ '--own': color } as CSSProperties}>
    <div className="turned-item">
      <ItemCard item={id} />
    </div>
    {(rank || tarot) && <div className="turned-pick">{tarot ? <TarotCard tarot={tarot} /> : <Card item={rank!} game="warot" />}</div>}
    <Portrait person={person} />
  </div>
)
