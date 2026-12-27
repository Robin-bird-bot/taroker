import { GAMES } from '../../data'
import { Card } from '../cards/Card'
import { catalogue } from '../cards/catalogue'

/** Every card at the four sizes from the phase brief. Open #/check while running `npm run dev`. */
export const CHECK_WIDTHS = [60, 90, 230, 480]

export default function CardCheck() {
  return (
    <div className="check">
      {GAMES.flatMap((game) =>
        CHECK_WIDTHS.map((width) => (
          <section key={game + width} data-game={game} data-width={width} style={{ '--card-w': `${width}px` } as object}>
            {catalogue(game, 'tarots').map((item) => (
              <Card key={item.id} item={item} game={game} showText />
            ))}
          </section>
        )),
      )}
    </div>
  )
}
