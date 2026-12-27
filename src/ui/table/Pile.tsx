import type { Game } from '../../data'
import { Card } from '../cards/Card'
import type { AnyCard } from '../cards/catalogue'
import './pile.css'

interface Props {
  game: Game
  /** How many cards are in it. It gets shorter and taller with them. */
  count: number
  /** The card on top, and the one below it, which shows when the top one lifts. */
  top: AnyCard
  under?: AnyCard
  /** Cards were thrown onto it, so it is not squared up. */
  messy?: boolean
}

/** A few layers stand for a whole deck. */
const MOST_LAYERS = 13
/** How high one layer is, as a share of a card's width. The same number is in pile.css. */
const LAYER = 0.03
const layersIn = (count: number) => (count < 2 ? 0 : Math.min(MOST_LAYERS, Math.ceil(count / 4)))
const leaning = (i: number) => (((i * 47) % 13) - 6) * 0.4

/** A stack of cards seen straight on and tilted back. As wide as `--pw`, in u. */
export function Pile({ game, count, top, under, messy = false }: Props) {
  const layers = layersIn(count)
  const height = (layer: number) => ({ '--z': (layer * LAYER).toFixed(2) }) as React.CSSProperties
  return (
    <span className="pile-box">
      <span className="pile-3d">
        {count === 0 && <i className="pile-empty" />}
        {Array.from({ length: layers }, (_, i) => (
          <i key={i} className="pile-layer" style={{ ...height(i), rotate: messy ? `${leaning(i)}deg` : undefined }}>
            {i === layers - 1 && <Card item={under ?? top} game={game} showText={false} decorative />}
          </i>
        ))}
        {count > 0 && (
          <>
            <i className="pile-shade" style={height(layers)} />
            <i className="pile-top" style={height(layers)}>
              <Card item={top} game={game} showText={false} decorative />
            </i>
          </>
        )}
        {/* Effects measure these to find where the pile's top is on screen. */}
        <i className="pile-corners" style={height(layers + 1)}>
          <b className="pile-corner" />
          <b className="pile-corner" />
          <b className="pile-corner" />
          <b className="pile-corner" />
        </i>
      </span>
    </span>
  )
}
