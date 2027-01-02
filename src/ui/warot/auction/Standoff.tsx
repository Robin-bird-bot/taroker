import type { CSSProperties } from 'react'
import { Dyed } from '../../feel/dyes/Dyed'
import { Portrait } from '../../table/Portrait'
import type { Screen } from '../../table/screen'
import { WareCard } from '../pieces/Ware'
import type { LotInfo, SeatInfo, Showdown } from './auctionData'
import { Gem, Pouch } from './gems'
import type { AuctionPlaces } from './places'

/** A lot that somebody wanted: it is in the middle, everyone who bid on it stands beside it, and their pouches are opened one after another. */
export function Standoff({ showdown, lot, seats, places, screen, isTent }: { showdown: Showdown; lot: LotInfo; seats: SeatInfo[]; places: AuctionPlaces; screen: Screen; isTent: boolean }) {
  const { cloth } = places
  const isSideways = screen.shape === 'sideways'
  const wide = Math.min(screen.shape === 'computer' ? 17 : isSideways ? 15 : 16.4, (isSideways ? cloth.h - 4 : cloth.h - (screen.shape === 'computer' ? 19 : 25)) / 1.4)
  const down = isTent ? 0 : screen.shape === 'computer' ? 4.4 : isSideways ? 1 : 6.4
  return (
    <div
      className="auc-standoff"
      style={{
        left: `calc(${cloth.x + 0.6} * var(--u))`, top: `calc(${cloth.y + 0.6} * var(--u))`,
        width: `calc(${cloth.w - 1.2} * var(--u))`, height: `calc(${cloth.h - 1.2} * var(--u))`,
        paddingTop: `calc(${down} * var(--u))`, '--lot': wide,
      } as CSSProperties}
    >
      <div className="auc-prize">
        <WareCard ware={lot.ware} />
        {lot.least > 0 && <em className="auc-least">Min {lot.least}</em>}
      </div>
      <ul>
        {lot.bidders.map(({ seat, color, gems }) => {
          const { person, name } = seats[seat]
          const opened = showdown.opened[seat] ?? 0
          const sum = gems.slice(0, opened).reduce<number>((all, gem, i) => all + (gem === null ? 0 : (showdown.worths[seat]?.[i] ?? gem)), 0)
          const classes = ['auc-rival', opened > 0 && 'is-open', showdown.leads === seat && 'leads', showdown.beaten.includes(seat) && 'is-beaten', showdown.winner === seat && 'has-won', showdown.low.includes(seat) && 'is-low']
          return (
            <li key={seat} className={classes.filter(Boolean).join(' ')} data-rival={seat} style={{ '--own': color, '--count': gems.length } as CSSProperties}>
              <Portrait person={person} />
              <b><Dyed of={person}>{name}</Dyed></b>
              <strong>{sum}</strong>
              <span>{gems.map((gem, i) => <i key={i}>{i < opened && gem !== null ? <Gem gem={gem} /> : <Pouch color={color} />}</i>)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
