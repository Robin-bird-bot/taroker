import type { Game } from '../../data'
import { asset } from '../assets'
import { level, move } from '../feel/run'
import { sound } from '../feel/sound'
import { goBack } from '../router'
import { Night, PageBox, TINTS } from './Night'
import './shop.css'

/** A market stall that is still closed. The shop itself comes in its own phase. */
export function Shop({ game }: { game: Game }) {
  const back = () => goBack({ screen: 'game', game })
  const picture = (part: string) => <img className="px" src={asset(`art/menu/shop-${part}-${game}.png`)} alt="" draggable={false} />
  return (
    <Night title="Shop" game={game} onBack={back}>
      {() => (
        <PageBox name="Shop" color={TINTS[game]} className="shop" onBack={back}>
          <div className="stall">
            {picture('back')}
            {picture('front')}
            <button
              className="stall-sign"
              aria-label="Closed"
              onClick={({ currentTarget }) => {
                sound.drop()
                if (level()) move(currentTarget, ['0deg', '-9deg', '7deg', '-4deg', '0deg'].map((rotate) => ({ rotate })), 620, { easing: 'steps(9)' })
              }}
            >
              {picture('sign')}
            </button>
          </div>
        </PageBox>
      )}
    </Night>
  )
}
