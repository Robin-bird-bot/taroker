import type { Game } from '../../data'
import { goBack } from '../router'
import { PixelPicture, type PictureName } from '../table/PixelPicture'
import { Night, PageBox, TINTS } from './Night'
import '../profile/stats.css'

/** A page that has its place already, but nothing on it yet. */
export function Soon({ game, name, picture, note }: { game: Game; name: string; picture: PictureName; note: string }) {
  const back = () => goBack({ screen: 'game', game })
  return (
    <Night title={name} game={game} onBack={back}>
      {() => (
        <PageBox name={name} color={TINTS[game]} className="settings" onBack={back}>
          <div className="stats-none">
            <PixelPicture name={picture} />
            <b>{note}</b>
          </div>
        </PageBox>
      )}
    </Night>
  )
}
