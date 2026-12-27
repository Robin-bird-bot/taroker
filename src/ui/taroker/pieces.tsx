import type { HandScore, ScoredCard } from '../../games/taroker/hands'
import { WINS_NEEDED } from '../../games/taroker/rules'
import { Card } from '../cards/Card'
import { asItem, rankName } from '../cards/catalogue'
import { useDeckImages } from '../cards/looks'

/* Small drawings shared by every table layout and by the panels. */

/** One diamond per round needed, filled in for each round won. */
export function Wins({ count }: { count: number }) {
  return (
    <span className="wins" role="img" aria-label={`${count} rounds won`}>
      {Array.from({ length: WINS_NEEDED }, (_, i) => (
        <i key={i} className={i < count ? 'on' : ''} />
      ))}
    </span>
  )
}

/** A small label over a Joker saying what it stands for. */
function JokerTag({ as, short }: { as: NonNullable<ScoredCard['as']>; short: boolean }) {
  const images = useDeckImages()
  if (as.rank) return <b className="tag">{short ? as.rank : `= ${rankName(as.rank)}`}</b>
  if (!as.suit) return <b className="tag">{short ? '10' : '= 10'}</b>
  return (
    <b className="tag">
      {short ? '' : '= '}
      <i style={{ maskImage: `url("${images.icon(as.suit)}")` }} />
    </b>
  )
}

interface Props {
  hand: HandScore
  /** Overlap the cards and shorten the Joker label. */
  small?: boolean
  /** Write what each card scored under it. */
  points?: boolean
}

/** The cards of one played hand, in scoring order. */
export function PlayedCards({ hand, small = false, points = false }: Props) {
  return (
    <div className={`played ${small ? 'small' : ''}`}>
      {hand.cards.map((scored) => {
        const item = asItem(scored.card)
        return (
          <div key={item.id} className="played-card">
            <Card item={item} game="taroker" />
            {scored.as && <JokerTag as={scored.as} short={small} />}
            {points && <span className="points">{scored.points}</span>}
          </div>
        )
      })}
    </div>
  )
}
